---
{
    "title": "View Compaction Status",
    "language": "en",
    "description": "It is used to view the overall compaction status of a BE node and the compaction status of a specified tablet."
}
---

# View Compaction Status

## Request

`GET /api/compaction/run_status`
`GET /api/compaction/show?tablet_id={int}`

## Description

It is used to view the overall compaction status of a BE node and the compaction status of a specified tablet.

## Query parameters

* `tablet_id`
    ID of the tablet

## Request body

None

## Response

### The overall compaction status of the node

```
{
  "CumulativeCompaction": {
         "/home/disk1" : [10001, 10002],
         "/home/disk2" : [10003]
  },
  "BaseCompaction": {
         "/home/disk1" : [10001, 10002],
         "/home/disk2" : [10003]
  }
}
```

This structure represents the id of the tablet that is performing the compaction task in a certain data directory, and the type of compaction.

### Specify the compaction status of the tablet

```
{
    "cumulative policy type": "SIZE_BASED",
    "cumulative point": 50,
    "last cumulative failure time": "2019-12-16 18:13:43.224",
    "last base failure time": "2019-12-16 18:13:23.320",
    "last cumu success time": ,
    "last base success time": "2019-12-16 18:11:50.780",
    "rowsets": [
        "[0-48] 10 DATA OVERLAPPING 574.00 MB",
        "[49-49] 2 DATA OVERLAPPING 574.00 B",
        "[50-50] 0 DELETE NONOVERLAPPING 574.00 B",
        "[51-51] 5 DATA OVERLAPPING 574.00 B"
    ],
    "missing_rowsets": [],
    "stale version path": [
        {
            "path id": "2",
            "last create time": "2019-12-16 18:11:15.110 +0800",
            "path list": "2-> [0-24] -> [25-48]"
        }, 
        {
            "path id": "1",
            "last create time": "2019-12-16 18:13:15.110 +0800",
            "path list": "1-> [25-40] -> [40-48]"
        }
    ]
}
```

Explanation of results:

* cumulative policy type: The cumulative compaction policy type which is used by current tablet.
* cumulative point: The version boundary between base and cumulative compaction. Versions before (excluding) points are handled by base compaction. Versions after (inclusive) are handled by cumulative compaction.
* last cumulative failure time: The time when the last cumulative compaction failed. After 10 minutes by default, cumulative compaction is attempted on the this tablet again.
* last base failure time: The time when the last base compaction failed. After 10 minutes by default, base compaction is attempted on the this tablet again.
* rowsets: The current rowsets collection of this tablet. [0-48] means a rowset with version 0-48. The second number is the number of segments in a rowset. The DELETE indicates the delete version. OVERLAPPING and NONOVERLAPPING indicates whether data between segments is overlap.
* missing_rowset: The missing rowsets.
* stale version path: The merged version path of the rowset collection currently merged in the tablet. It is an array structure and each element represents a merged path. Each element contains three attributes: path id indicates the version path id, and last create time indicates the creation time of the most recent rowset on the path. By default, all rowsets on this path will be deleted after half an hour at the last create time.

## Examples

```
curl http://192.168.10.24:8040/api/compaction/show?tablet_id=10015
```

## Query completed tasks

Starting with 4.0.6 in the 4.0 series and 4.1.1 in the 4.1 series, `GET /api/compaction/profile` returns completed tasks retained in memory on the target BE. This endpoint requires the global `ADMIN` privilege. For queued or running tasks, query [be_compaction_tasks](../../system-tables/information_schema/be_compaction_tasks.md).

| Query parameter | Type | Default | Description |
| --- | --- | --- | --- |
| `tablet_id` | Nonnegative integer | `0` | Optional. Filters by tablet ID. Use 0 for all tablets. |
| `top_n` | Nonnegative integer | `0` | Optional. Limits the number of records, with the most recently completed tasks first. Use 0 for all matches. |
| `compact_type` | String | Empty | Optional. Accepts only `base`, `cumulative`, or `full`. Omit to include all types. |
| `success` | String | Empty | Optional. Set to `true` for successful tasks or `false` for failed tasks. Omit to include both. |

The following request returns the five most recent failed cumulative compaction tasks on the target BE.

```bash
curl -u "$DORIS_USER:$DORIS_PASSWORD" \
  "http://$BE_HOST:$BE_HTTP_PORT/api/compaction/profile?compact_type=cumulative&success=false&top_n=5"
```

On success, `status` is `Success` and each item in `compaction_profiles` represents one task. If no tasks match, the response contains an empty array.

```json
{"status":"Success","compaction_profiles":[]}
```

Invalid parameters, such as a negative `top_n` or an unsupported `compact_type`, return HTTP 400.
