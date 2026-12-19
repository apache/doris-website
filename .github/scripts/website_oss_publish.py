#!/usr/bin/env python3
"""Prepare a public OSS copy and verify CDN content before ASF publication."""
import argparse
import hashlib
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

BASE_URL = 'https://assets-cdn.selectdb.com/site'
IMMUTABLE_CACHE = 'public,max-age=31536000,immutable'
IMMUTABLE_ASSET = re.compile(r'assets/(?:js/(?:[^/]+/)*[^/]+\.[a-f0-9]{8,32}\.js'
                             r'|css/[^/]+\.[a-f0-9]{8,32}\.css|shared/[a-f0-9]{32}\.[^/]+)')
INDEX_HASH = re.compile(r'search-index(?:-[a-z0-9.-]+)?-([a-f0-9]{16})\.json')
SEARCH_MANIFEST = re.compile(r'search-manifest-[a-f0-9]{16}\.json')
PRIVATE = {'.git', '.publish', '.htaccess', '.asf.yaml', '.actioninfo', '.dummy',
           '.ci-validation.json', '.ossutilconfig', 'auth.json', 'credentials.json'}


def public_path(parts):
    return not any(part in PRIVATE or part.startswith('.env') for part in parts)


def digests(file):
    sha = hashlib.sha256()
    md5 = hashlib.md5()
    with file.open('rb') as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b''):
            sha.update(block)
            md5.update(block)
    return sha.hexdigest(), md5.hexdigest()


def digest(file):
    return digests(file)[0]


class EntryAssets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.files = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'script':
            url = attrs.get('src', '')
        elif tag == 'link' and attrs.get('rel') == 'stylesheet':
            url = attrs.get('href', '')
        else:
            return
        base, source = urlsplit(BASE_URL), urlsplit(url)
        if source.netloc != base.netloc:
            return
        if source.scheme != 'https' or not source.path.startswith('/site/'):
            raise ValueError('Entry asset has an invalid CDN prefix')
        self.files.add(source.path.removeprefix('/site/'))


def prepare(source, destination, run_id, attempt, source_sha, locales=('en',)):
    source, destination = Path(source), Path(destination)
    if source.is_symlink() or not source.is_dir():
        raise ValueError('Expected a real build directory')
    if (source / '.ci-validation.json').exists() or not (source / '.publish/redirects.json').is_file():
        raise ValueError('Only a complete optimized publication artifact may be uploaded')
    if not (source / 'index.html').is_file():
        raise ValueError('Missing website entry page')
    if not locales or 'en' not in locales or any(not re.fullmatch(r'[a-z]{2}(?:-[A-Za-z]+)?', locale) for locale in locales):
        raise ValueError('Invalid publication locales')
    if not re.fullmatch(r'[0-9a-f]{40}', source_sha):
        raise ValueError('Invalid source SHA')
    if not all(re.fullmatch(r'[1-9][0-9]*', value) for value in [run_id, attempt]):
        raise ValueError('Invalid publishing run identity')
    if destination.exists():
        raise ValueError('Public staging directory must be new')
    destination.mkdir(parents=True)
    count = 0
    for directory, subdirs, files in os.walk(source, followlinks=False):
        relative = Path(directory).relative_to(source)
        for name in [*subdirs, *files]:
            if (Path(directory) / name).is_symlink():
                raise ValueError('Publication artifacts must not contain symlinks')
        subdirs[:] = [name for name in subdirs if public_path((*relative.parts, name))]
        for name in files:
            parts = (*relative.parts, name)
            if not public_path(parts):
                continue
            target = destination.joinpath(*parts)
            target.parent.mkdir(parents=True, exist_ok=True)
            try:
                os.link(Path(directory) / name, target)
            except OSError:
                shutil.copy2(Path(directory) / name, target)
            count += 1
    checks = set()
    entries = [source / ('index.html' if locale == 'en' else f'{locale}/index.html') for locale in locales]
    for entry in entries:
        if not entry.is_file():
            raise ValueError('Missing publication locale entry: ' + entry.relative_to(source).as_posix())
        parser = EntryAssets()
        parser.feed(entry.read_text())
        if not parser.files:
            raise ValueError('Website entry is missing its CDN assets')
        checks.update(parser.files)
    # Check a data file from each index directory and all lookup manifests.
    indexes = {}
    for file in sorted(destination.rglob('search-index*.json')):
        key = file.relative_to(destination).as_posix()
        indexes.setdefault(file.parent.relative_to(destination).as_posix(), key)
    checks.update(indexes.values())
    for file in destination.rglob('search-manifest-*.json'):
        if SEARCH_MANIFEST.fullmatch(file.name):
            checks.add(file.relative_to(destination).as_posix())
    probe = f'rebuild-probes/publish-{run_id}-{attempt}-{source_sha[:12]}.txt'
    (destination / probe).parent.mkdir(parents=True, exist_ok=True)
    (destination / probe).write_text(f'{source_sha}\n{run_id}-{attempt}\n')
    checks.add(probe)
    records = {}
    for file in sorted(destination.rglob('*')):
        if not file.is_file():
            continue
        sha, md5 = digests(file)
        records[file.relative_to(destination).as_posix()] = {
            'sha256': sha, 'md5': md5, 'bytes': file.stat().st_size,
        }
    for key in sorted(checks):
        parts = Path(key).parts
        if not public_path(parts) or '..' in parts or key.startswith('/'):
            raise ValueError('Invalid public asset path')
        file = destination / key
        if not file.is_file():
            raise ValueError('Referenced entry asset is absent from the public copy: ' + key)
    return {'schemaVersion': 1, 'assetBaseUrl': BASE_URL, 'sourceSha': source_sha, 'locales': list(locales),
            'uploadedFileCount': count + 1, 'files': records,
            'checks': {key: records[key] for key in sorted(checks)}, 'probe': probe}


def partition_immutable_assets(destination, immutable, manifest):
    """Route only content-addressed assets to the long-cache upload tree."""
    if immutable.exists():
        raise ValueError('Immutable staging directory must be new')
    immutable.mkdir()
    for key, entry in manifest['files'].items():
        index = INDEX_HASH.fullmatch(Path(key).name)
        if (IMMUTABLE_ASSET.fullmatch(key) or
                (index and entry['sha256'].startswith(index[1])) or key == manifest['probe']):
            target = immutable / key
            target.parent.mkdir(parents=True, exist_ok=True)
            (destination / key).rename(target)
    # Releases can reuse existing paths whose CDN headers still have the old
    # TTL. Check the new policy on a unique path created for this upload.
    manifest['checks'][manifest['probe']]['cacheControl'] = IMMUTABLE_CACHE


def cache_control_matches(headers, expected):
    def directives(value):
        return {item.strip().lower() for item in value.split(',')}

    return directives(headers.get('cache-control', '')) == directives(expected)


def verify(manifest, fetch=urlopen, pause=time.sleep):
    if manifest.get('assetBaseUrl') != BASE_URL or not manifest.get('checks'):
        raise ValueError('Invalid CDN verification manifest')
    for key, expected in manifest['checks'].items():
        if key.startswith('/') or '..' in Path(key).parts or not public_path(Path(key).parts):
            raise ValueError('Invalid verification path')
        for attempt in range(6):
            try:
                with fetch(Request(BASE_URL + '/' + key, headers={'Origin': 'https://doris.apache.org'}), timeout=30) as response:
                    data = response.read()
                    headers = {name.lower(): value for name, value in response.headers.items()}
                    if (response.status == 200 and response.url == BASE_URL + '/' + key
                            and len(data) == expected['bytes']
                            and hashlib.sha256(data).hexdigest() == expected['sha256']
                            and headers.get('access-control-allow-origin') == 'https://doris.apache.org'
                            and ('cacheControl' not in expected or cache_control_matches(headers, expected['cacheControl']))):
                        break
            except (HTTPError, URLError, TimeoutError, OSError):
                pass
            if attempt == 5:
                raise ValueError('CDN content, CORS or cache policy verification failed: ' + key)
            pause(5)
        print('Verified CDN asset: ' + key, flush=True)


def list_remote_objects(bucket, region, endpoint, prefix='site/', run=subprocess.run):
    """List remote OSS objects under prefix, returning {relative_key: (size, md5)}."""
    remote = {}
    token = None
    while True:
        command = [
            'ossutil', 'api', 'list-objects-v2',
            '--bucket', bucket, '--prefix', prefix, '--max-keys', '1000',
            '--output-format', 'json', '--mode', 'StsToken', '--config-file', os.devnull,
            '--region', region, '--endpoint', endpoint,
            '--retry-times', '3', '--read-timeout', '60', '--connect-timeout', '30',
        ]
        if token:
            command.extend(['--continuation-token', token])
        completed = run(command, capture_output=True, text=True, timeout=120, check=False)
        if completed.returncode != 0:
            raise RuntimeError('OSS object listing failed; raw diagnostics are not logged')
        payload = json.JSONDecoder().raw_decode(completed.stdout.lstrip())[0]
        for item in payload.get('Contents') or []:
            key = item.get('Key') or ''
            if not key.startswith(prefix):
                continue
            etag = str(item.get('ETag') or '').strip('"').lower()
            # Only single-part objects have an MD5 ETag; multipart ETags carry "-N"
            # and are never skipped so they are always uploaded safely.
            if not re.fullmatch(r'[0-9a-f]{32}', etag):
                continue
            remote[key.removeprefix(prefix)] = (int(item['Size']), etag)
        if not payload.get('IsTruncated'):
            break
        token = payload.get('NextContinuationToken')
        if not token:
            raise RuntimeError('OSS object listing truncated without NextContinuationToken')
    return remote


def prune_unchanged(destination, immutable, manifest, remote):
    """Remove staged files whose exact size and MD5 already match OSS."""
    probe = manifest.get('probe')
    files = manifest.get('files') or {}
    skipped = 0
    remaining = 0
    for tree in (Path(destination), Path(immutable)):
        if not tree.is_dir():
            continue
        for file in sorted(tree.rglob('*')):
            if not file.is_file():
                continue
            rel = file.relative_to(tree).as_posix()
            expected = files.get(rel)
            existing = remote.get(rel)
            if (rel != probe and expected and existing
                    and expected.get('md5')
                    and existing == (expected['bytes'], expected['md5'])):
                file.unlink()
                skipped += 1
            else:
                remaining += 1
        for directory, _, _ in os.walk(tree, topdown=False):
            path = Path(directory)
            if path != tree:
                try:
                    path.rmdir()
                except OSError:
                    pass
    return {'skipped': skipped, 'remaining': remaining}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('operation', choices=['prepare', 'prune', 'verify'])
    parser.add_argument('--manifest', required=True)
    parser.add_argument('--destination')
    parser.add_argument('--immutable-destination')
    args = parser.parse_args()
    for name, expected in [('GITHUB_REPOSITORY', 'apache/doris-website'), ('GITHUB_REF', 'refs/heads/master'),
                           ('WEBSITE_ASSET_BASE_URL', BASE_URL), ('WEBSITE_OSS_BUCKET', 'doris-website-assets-prod-bj'),
                           ('WEBSITE_OSS_REGION', 'cn-beijing'), ('WEBSITE_OSS_ENDPOINT', 'https://oss-cn-beijing.aliyuncs.com')]:
        if os.environ.get(name) != expected:
            raise ValueError('Invalid publishing configuration: ' + name)
    if args.operation == 'prepare':
        target = Path(args.destination).resolve()
        immutable = Path(args.immutable_destination).resolve()
        runner_temp = Path(os.environ['RUNNER_TEMP']).resolve()
        if target.parent != runner_temp or immutable.parent != runner_temp or target == immutable:
            raise ValueError('Public staging must stay in the runner temporary directory')
        manifest = prepare('build', target, os.environ['GITHUB_RUN_ID'], os.environ['GITHUB_RUN_ATTEMPT'],
                           os.environ['DORIS_COMMIT'], os.environ.get('WEBSITE_PUBLISH_LOCALES', '').split(','))
        partition_immutable_assets(target, immutable, manifest)
        Path(args.manifest).write_text(json.dumps(manifest, indent=2) + '\n')
        print(f"Prepared {manifest['uploadedFileCount']} public files; original ASF artifact preserved")
    elif args.operation == 'prune':
        target = Path(args.destination).resolve()
        immutable = Path(args.immutable_destination).resolve()
        runner_temp = Path(os.environ['RUNNER_TEMP']).resolve()
        if target.parent != runner_temp or immutable.parent != runner_temp or target == immutable:
            raise ValueError('Public staging must stay in the runner temporary directory')
        manifest = json.loads(Path(args.manifest).read_text())
        try:
            remote = list_remote_objects(
                os.environ['WEBSITE_OSS_BUCKET'],
                os.environ['WEBSITE_OSS_REGION'],
                os.environ['WEBSITE_OSS_ENDPOINT'],
            )
            stats = prune_unchanged(target, immutable, manifest, remote)
            print(f"Pruned {stats['skipped']} unchanged OSS files; {stats['remaining']} remaining to upload")
        except Exception as error:
            print(f"::warning::Skipping incremental OSS prune ({type(error).__name__}); falling back to full upload")
    else:
        verify(json.loads(Path(args.manifest).read_text()))


if __name__ == '__main__':
    main()
