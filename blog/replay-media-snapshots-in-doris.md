---
title: "Replay API snapshots without overwriting newer rows in Apache Doris"
summary: "Use a Stream Load label and a Unique Key sequence column to handle duplicate batches and out-of-order updates independently."
description: "A reproducible Apache Doris lab for replaying API snapshots and keeping the current state when older records arrive late."
keywords:
  - "Apache Doris"
  - "Stream Load"
  - "sequence column"
date: "2026-12-08"
author: "Mr-ZhangBo"
tags:
  - "Tech Sharing"
---
<!--
Licensed to the Apache Software Foundation (ASF) under one
or more contributor license agreements. See the NOTICE file
distributed with this work for additional information
regarding copyright ownership. The ASF licenses this file
to you under the Apache License, Version 2.0 (the
"License"); you may not use this file except in compliance
with the License. You may obtain a copy of the License at

  http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing,
software distributed under the License is distributed on an
"AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
KIND, either express or implied. See the License for the
specific language governing permissions and limitations
under the License.
-->

An API import worker can finish processing a public post before an earlier attempt has made it through the queue. If both attempts write to the same analytics table, the dashboard can move backwards. For example, an earlier snapshot saying “pending, zero assets” can replace a later snapshot saying “ready, three assets.”

Apache Doris can handle these two delivery problems at different levels. A Stream Load **label** identifies a batch so that sending the same batch again does not create another successful load. A Unique Key **sequence column** tells Doris which row to keep when different batches contain snapshots for the same post.

I develop EasyDown. My example comes from thinking about how a worker can report the status of a lookup using the [EasyDown API documentation](https://easydown.org/docs/en/api). The rows below are synthetic records from a worker with its own response schema. The lab runs offline from the media API and uses synthetic input. I used AI assistance to prepare the write-up.

## Start a disposable Doris instance

This example uses the Apache Doris 4.1.3 all-in-one image and its bundled MySQL client. The following container exposes no ports to the host. The in-container root account and passwordless MySQL invocation are for the isolated lab only.

```sh
docker run -d --name doris-media-lab apache/doris:all-in-one-4.1.3
docker inspect -f '{{.State.Health.Status}}' doris-media-lab
```

Wait for the health status to read `healthy`. Run the following blocks in the same terminal.

## Map the sequence column to the worker's revision

The worker writes a complete snapshot each time. Give every snapshot an integer revision that increases per post, and keep that revision whenever the same record is replayed. This demo assumes that the application already assigns the revision when it commits the snapshot. Generating it in the importer would make late records appear new again.

```sh
sql() {
  docker exec -i doris-media-lab \
    mysql --batch --skip-column-names -uroot -h127.0.0.1 -P9030 "$@"
}

sql <<'SQL'
CREATE DATABASE media_load_lab;
CREATE TABLE media_load_lab.latest_media_snapshot (
  post_id VARCHAR(64) NOT NULL,
  revision BIGINT NOT NULL,
  media_state VARCHAR(16) NOT NULL,
  asset_count INT NOT NULL
)
UNIQUE KEY(post_id)
DISTRIBUTED BY HASH(post_id) BUCKETS 1
PROPERTIES (
  "replication_num" = "1",
  "enable_unique_key_merge_on_write" = "true",
  "function_column.sequence_col" = "revision"
);
SQL
```

The key gives the table one current row per post. The mapped `revision` controls which complete row wins. In a multi-tenant system, include the tenant in the business key when post IDs are not globally unique. The single bucket and replica here keep the local example small.

## Replay a batch, then send an older snapshot

Create a helper to send one JSON object per invocation. Doris can redirect a Stream Load request from its frontend to a backend. Following redirects with `--location-trusted` is appropriate here because the request stays within the disposable test container. In a deployment, only forward credentials to trusted endpoints and use an account scoped to the load.

```sh
load() {
  printf '%s\n' "$2" |
    docker exec -i doris-media-lab sh -eu -c '
      payload=$(mktemp)
      trap "rm -f \"$payload\"" EXIT
      cat > "$payload"
      curl --silent --show-error --fail-with-body \
        --max-time 30 --location-trusted -u root: \
        -H "Expect: 100-continue" -H "label: $1" \
        -H "format: json" -H "strict_mode: true" -H "max_filter_ratio: 0" \
        --upload-file "$payload" \
        http://127.0.0.1:8030/api/media_load_lab/latest_media_snapshot/_stream_load
    ' sh "$1"
}

newer='{"post_id":"demo-post","revision":2,"media_state":"ready","asset_count":3}'
older='{"post_id":"demo-post","revision":1,"media_state":"pending","asset_count":0}'

load demo_batch_new "$newer"
load demo_batch_new "$newer"
load demo_batch_older "$older"
```

The expected first response is `Success`. The replay returns `Label Already Exists` because the same batch label has already been used. When your client receives this response after a timeout, check `ExistingJobStatus` before marking the batch complete. Reuse a label only for the same batch. A successful load with a different label still cannot establish that its snapshot is current.

The older snapshot gets its own label. Its import reports `Success`, but the subsequent query still returns revision 2.

```sh
sql -e 'SELECT post_id, revision, media_state, asset_count FROM media_load_lab.latest_media_snapshot'
```

```text
demo-post   2   ready   3
```

Check both the Stream Load response and the resulting row in your test. The response can tell you that a batch was accepted. The query tells you which revision the table actually retained.

## Keep the batch label and the revision for different reasons

Persist the label with the batch before sending it, so a network retry can use the same value. Persist the revision with the snapshot, so a replay through a different batch still carries its original order. If two different snapshots can have the same revision for a key, resolve that conflict in the application before loading them. This example relies only on the ordering of distinct revisions and makes no assumption about ties.

This table is a current-state projection. If you need to reconstruct every attempt or audit discarded snapshots, retain those events in a separate append-only store. The table shown here can then focus on what a dashboard should display now.
