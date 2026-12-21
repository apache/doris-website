---
{
    "title": "extensions",
    "language": "en",
    "description": "List the engine extensions registered on the current FE, with their types, versions, and sources."
}
---

## Overview

Since version 4.2.0, any authenticated user can query `information_schema.extensions`. The table reads metadata recorded when the current FE loaded the extensions. It does not execute extension code or expose configuration or credentials. To compare deployments, connect to each FE separately.

## Columns

| Column | Type | Description |
| --- | --- | --- |
| `EXTENSION_NAME` | STRING | Extension name. |
| `EXTENSION_TYPE` | STRING | Extension type. |
| `EXTENSION_VERSION` | STRING | Version, or `NULL` if the extension did not specify a version. |
| `SOURCE` | STRING | Registration source. |
| `DESCRIPTION` | STRING | Extension description. |

## Example

```sql
SELECT EXTENSION_NAME, EXTENSION_TYPE, EXTENSION_VERSION, SOURCE, DESCRIPTION
FROM information_schema.extensions
ORDER BY EXTENSION_TYPE, EXTENSION_NAME;
```

Each registration produces one row. If the current FE has no registered extensions, the result is empty.
