import contextlib
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('website_oss_publish', Path(__file__).with_name('website_oss_publish.py'))
publish = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publish)


class PublishTests(unittest.TestCase):
    def artifact(self, root):
        source = root / 'build'
        files = {'.publish/redirects.json': '{}', '.htaccess': 'Apache rules', '.asf.yaml': 'ASF config',
                 '.env.production': 'must stay private', '.git/config': 'not public', '.git/index.html': 'not public',
                 'nested/auth.json': 'not public', 'assets/js/entry.123.js': 'console.log(1)',
                 'assets/css/main.123.css': 'body{}', 'ja/search-index-123.json': '[]',
                 'index.html': '<script src="https://assets-cdn.selectdb.com/site/assets/js/entry.123.js"></script>'
                               '<link rel="stylesheet" href="https://assets-cdn.selectdb.com/site/assets/css/main.123.css">'}
        for key, value in files.items():
            file = source / key
            file.parent.mkdir(parents=True, exist_ok=True)
            file.write_text(value)
        return source, files

    def test_public_copy_excludes_private_controls_and_preserves_the_original(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source, files = self.artifact(root)
            target = root / 'public'
            manifest = publish.prepare(source, target, '123', '1', 'a' * 40)
            for key, value in files.items():
                self.assertEqual((source / key).read_text(), value)
                self.assertEqual((target / key).exists(), publish.public_path(Path(key).parts))
            self.assertIn('assets/js/entry.123.js', manifest['checks'])
            self.assertEqual(manifest['uploadedFileCount'], len(manifest['files']))
            self.assertNotIn('.asf.yaml', manifest['files'])
            self.assertIn('assets/css/main.123.css', manifest['checks'])
            self.assertIn('ja/search-index-123.json', manifest['checks'])
            self.assertTrue(any(key.startswith('rebuild-probes/publish-123-1-') for key in manifest['checks']))

    def test_partial_or_unoptimized_artifacts_are_refused(self):
        for partial in [True, False]:
            with self.subTest(partial=partial), tempfile.TemporaryDirectory() as temporary:
                root = Path(temporary)
                source, _ = self.artifact(root)
                if partial:
                    (source / '.ci-validation.json').write_text('{}')
                else:
                    (source / '.publish/redirects.json').unlink()
                with self.assertRaisesRegex(ValueError, 'complete optimized'):
                    publish.prepare(source, root / 'public', '123', '1', 'a' * 40)

    def test_only_content_addressed_assets_receive_the_long_cache_policy(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source, _ = self.artifact(root)
            digest = hashlib.sha256(b'[]').hexdigest()[:16]
            long_cache = ['assets/js/entry.1234abcd.js', 'assets/css/style.abcdef01.css',
                          'assets/shared/' + 'a' * 32 + '.woff2', f'ja/search-index-docs-4.x-{digest}.json']
            short_cache = ['index.html', 'assets/js/main.js', 'ja/search-index-docs-' + 'a' * 16 + '.json',
                           'ja/search-manifest-' + 'a' * 16 + '.json']
            for key in [*long_cache, *short_cache[1:]]:
                (source / key).parent.mkdir(parents=True, exist_ok=True)
                (source / key).write_text('[]')
            public, immutable = root / 'public', root / 'immutable'
            manifest = publish.prepare(source, public, '123', '1', 'a' * 40)
            publish.partition_immutable_assets(public, immutable, manifest)
            for key in long_cache:
                self.assertTrue((immutable / key).is_file())
                self.assertFalse((public / key).exists())
                self.assertTrue((source / key).is_file())
            for key in short_cache:
                self.assertTrue((public / key).is_file())
                self.assertFalse((immutable / key).exists())
            self.assertIn(short_cache[-1], manifest['checks'])
            self.assertTrue((immutable / manifest['probe']).is_file())
            self.assertEqual(manifest['checks'][manifest['probe']]['cacheControl'], publish.IMMUTABLE_CACHE)
            self.assertTrue(publish.cache_control_matches({'cache-control': 'public, max-age=31536000, immutable'}, publish.IMMUTABLE_CACHE))
            self.assertFalse(publish.cache_control_matches({'cache-control': 'public,max-age=3600'}, publish.IMMUTABLE_CACHE))

    def test_custom_redirect_pages_do_not_need_docusaurus_client_assets(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source, _ = self.artifact(root)
            (source / 'slack').mkdir()
            (source / 'slack/index.html').write_text('<meta http-equiv="refresh" content="0;url=https://example.test/">')
            target = root / 'public'
            manifest = publish.prepare(source, target, '123', '1', 'a' * 40)
            self.assertTrue((target / 'slack/index.html').is_file())
            self.assertIn('slack/index.html', manifest['files'])

    def test_missing_locales_from_the_build_job_cannot_be_published(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source, _ = self.artifact(root)
            with self.assertRaisesRegex(ValueError, 'Missing publication locale entry'):
                publish.prepare(source, root / 'public', '123', '1', 'a' * 40, ['en', 'ja'])

    def test_symlinks_never_copy_files_from_outside_the_artifact(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source, _ = self.artifact(root)
            (root / 'secret.txt').write_text('private')
            (source / 'leak.txt').symlink_to(root / 'secret.txt')
            with self.assertRaisesRegex(ValueError, 'symlinks'):
                publish.prepare(source, root / 'public', '123', '1', 'a' * 40)

    def test_a_missing_or_unprefixed_entry_asset_blocks_upload(self):
        for path in ['https://assets-cdn.selectdb.com/assets/js/entry.123.js',
                     'https://assets-cdn.selectdb.com/site/assets/js/absent.js']:
            with self.subTest(path=path), tempfile.TemporaryDirectory() as temporary:
                root = Path(temporary)
                source, _ = self.artifact(root)
                (source / 'index.html').write_text(f'<script src="{path}"></script>')
                with self.assertRaises(ValueError):
                    publish.prepare(source, root / 'public', '123', '1', 'a' * 40)

    def test_verification_requires_exact_bytes_cors_and_the_configured_destination(self):
        key = 'assets/js/entry.123.js'
        body = b'console.log(1)'
        manifest = {'assetBaseUrl': publish.BASE_URL, 'checks': {
            key: {'bytes': len(body), 'sha256': hashlib.sha256(body).hexdigest()}}}
        class Response:
            def __init__(self, data, url, cors):
                self.status, self.data, self.url = 200, data, url
                self.headers = {'Access-Control-Allow-Origin': cors}
            def read(self): return self.data
            def __enter__(self): return self
            def __exit__(self, *_): pass
        url = publish.BASE_URL + '/' + key
        for data, destination, cors, accepted in [
            (body, url, 'https://doris.apache.org', True),
            (b'wrong bytes', url, 'https://doris.apache.org', False),
            (body, url, '*', False),
            (body, 'https://old.example.test/' + key, 'https://doris.apache.org', False),
        ]:
            with self.subTest(destination=destination, cors=cors):
                fetch = lambda *_args, **_kwargs: Response(data, destination, cors)
                with contextlib.redirect_stdout(io.StringIO()):
                    if accepted:
                        publish.verify(manifest, fetch=fetch, pause=lambda _: None)
                    else:
                        with self.assertRaisesRegex(ValueError, 'verification failed'):
                            publish.verify(manifest, fetch=fetch, pause=lambda _: None)

    def test_list_remote_objects_paginates_and_ignores_multipart_etags(self):
        pages = [
            {
                'IsTruncated': True,
                'NextContinuationToken': 'tok-2',
                'Contents': [
                    {'Key': 'site/index.html', 'Size': 12, 'ETag': '"' + 'A' * 32 + '"'},
                    {'Key': 'site/large.bin', 'Size': 99999999, 'ETag': '"' + 'b' * 32 + '-4"'},
                    {'Key': 'other/ignored.txt', 'Size': 5, 'ETag': '"' + 'c' * 32 + '"'},
                ],
            },
            {
                'IsTruncated': False,
                'Contents': [
                    {'Key': 'site/assets/js/app.1234abcd.js', 'Size': 42, 'ETag': 'd' * 32},
                ],
            },
        ]
        seen_tokens = []

        def fake_run(command, **_kwargs):
            idx = len(seen_tokens)
            seen_tokens.append(
                command[command.index('--continuation-token') + 1]
                if '--continuation-token' in command
                else None
            )
            return subprocess.CompletedProcess(command, 0, json.dumps(pages[idx]) + '\n', '')

        remote = publish.list_remote_objects('bucket', 'cn-beijing', 'https://oss.example', run=fake_run)
        self.assertEqual(seen_tokens, [None, 'tok-2'])
        self.assertEqual(remote, {
            'index.html': (12, 'a' * 32),
            'assets/js/app.1234abcd.js': (42, 'd' * 32),
        })

    def test_prune_unchanged_skips_matching_files_keeps_probe_and_preserves_build(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source, _ = self.artifact(root)
            (source / 'assets/js/entry.1234abcd.js').write_text('console.log(1)')
            public, immutable = root / 'public', root / 'immutable'
            manifest = publish.prepare(source, public, '123', '1', 'a' * 40)
            publish.partition_immutable_assets(public, immutable, manifest)
            probe = manifest['probe']
            remote = {
                'index.html': (manifest['files']['index.html']['bytes'], manifest['files']['index.html']['md5']),
                'assets/js/entry.1234abcd.js': (
                    manifest['files']['assets/js/entry.1234abcd.js']['bytes'],
                    manifest['files']['assets/js/entry.1234abcd.js']['md5'],
                ),
                # Changed content (same size, different MD5) must NOT be skipped.
                'assets/css/main.123.css': (manifest['files']['assets/css/main.123.css']['bytes'], '0' * 32),
                # Even if probe somehow existed remotely, it must NEVER be pruned.
                probe: (manifest['files'][probe]['bytes'], manifest['files'][probe]['md5']),
            }
            stats = publish.prune_unchanged(public, immutable, manifest, remote)
            self.assertEqual(stats['skipped'], 2)
            self.assertFalse((public / 'index.html').exists())
            self.assertFalse((immutable / 'assets/js/entry.1234abcd.js').exists())
            self.assertTrue((public / 'assets/css/main.123.css').is_file())
            self.assertTrue((immutable / probe).is_file())
            # Original build output remains untouched even with hardlinked staging.
            self.assertTrue((source / 'index.html').is_file())
            self.assertTrue((source / 'assets/js/entry.1234abcd.js').is_file())


if __name__ == '__main__':
    unittest.main()
