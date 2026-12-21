---
{
    "title": "EMBED",
    "language": "en",
    "description": "Generates an embedding vector for text, image, video, or audio input."
}
---

<!-- 
Licensed to the Apache Software Foundation (ASF) under one
or more contributor license agreements.  See the NOTICE file
distributed with this work for additional information
regarding copyright ownership.  The ASF licenses this file
to you under the Apache License, Version 2.0 (the
"License"); you may not use this file except in compliance
with the License.  You may obtain a copy of the License at

  http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing,
software distributed under the License is distributed on an
"AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
KIND, either express or implied.  See the License for the
specific language governing permissions and limitations
under the License.
-->

## Description

Generates an embedding vector for text or multimodal input. The vector can be used for similarity calculation, retrieval, and other scenarios.

:::note
Multimodal embedding is supported since Apache Doris 4.1.4. Inline `text` (`content_type = "text"`) in multimodal JSON input and `ARRAY<JSON>` fused multimodal embedding are supported since Apache Doris 4.2.1.
:::

For multimodal embedding, pass a JSON object that describes an image, video, audio file, or inline text, or pass an `ARRAY<JSON>` to fuse multiple modalities in one SQL row into a single vector. Before using a media type, confirm that the configured AI provider and model support it.

### Providers That Support Multimodal Embedding

| Provider | Supported media types | Fused multimodal (`ARRAY<JSON>`) |
| --- | --- | --- |
| `voyageai` | Image (`image/`), video (`video/`), text (`text`) | Not supported |
| `qwen` | Image (`image/`), video (`video/`), text (`text`) | Supported |
| `jina` | Image (`image/`), video (`video/`), text (`text`) | Not supported |
| `gemini` | Image (`image/`), video (`video/`), audio (`audio/`), text (`text`) | Not supported |

Calling multimodal embedding on any other provider reports `<provider> does not support multimodal Embed feature.` Passing a media type that the provider does not support reports `<provider> only supports <types> multimodal embed, got <type>`. Calling fused `ARRAY<JSON>` embedding on an unsupported provider reports `<provider> does not support fused multimodal Embed feature.`

For `ARRAY<JSON>` fused multimodal embedding, each array represents one SQL row and cannot be empty or contain `NULL` or non-object JSON elements.

## Syntax

Since version 4.1.5, an AI Resource can configure separate `ai.embed.*` and `ai.embed.mm.*` model groups for text and multimodal embedding. Text input selects the text embedding group, then the general group. `JSON` and `ARRAY<JSON>` (since 4.2.1) multimodal inputs select the multimodal embedding group, then the text embedding group, then the general group. See [AI resource configuration](../overview.md#dedicated-embedding-model-configuration-since-415) for configuration requirements.

```sql
EMBED([<resource_name>], <input>)
```

## Parameters

| Parameter         | Description |
| ----------------- | ----------- |
| `<resource_name>` | Optional. The AI resource used to generate the embedding. If omitted, Doris uses the session variable `default_ai_resource`. |
| `<input>`         | The content to embed. It can be a string for text embedding, a JSON object for multimodal embedding, or an `ARRAY<JSON>` for fused multimodal embedding. |

The multimodal JSON object contains the following fields:

| Field | Required | Description |
| ----- | -------- | ----------- |
| `uri` | When `content_type` is `image/`, `video/`, or `audio/` | An `http://` or `https://` URL, or an S3-compatible URI in the form `s3://<bucket>/<key>`. |
| `content_type` | Yes | The media MIME type. Values beginning with `image/`, `video/`, or `audio/`, or `"text"` (case-insensitive) are recognized. The AI provider and model must support that media type. |
| `text` | When `content_type` is `"text"` | The inline text string to embed. Must be a non-empty string. |
| `endpoint` | For S3-compatible URIs | The S3-compatible storage endpoint. |
| `region` | For S3-compatible URIs | The storage region. |
| `ak` | No | Access key for AK/SK authentication. |
| `sk` | No | Secret key for AK/SK authentication. |
| `role_arn` | No | IAM role ARN for role-based authentication. |
| `external_id` | No | External ID used when assuming the IAM role. |

For an HTTP or HTTPS URL, only `uri` and `content_type` are required. For an S3-compatible URI, Doris uses the storage credentials to generate a presigned URL. Both AK/SK and IAM role authentication are supported.

The lifetime of the presigned URL is controlled by the session variable `file_presigned_url_ttl_seconds`, in seconds, with a default of `3600` (1 hour). If the media files are large and the provider needs longer to fetch them, increase this value:

```sql
SET file_presigned_url_ttl_seconds = 7200;
```

Since 4.1.5, `EMBED` first looks for a complete `ai.embed.*` connection group for text input, then falls back to the general `ai.*` group. For multimodal JSON input, the selection order is `ai.embed.mm.*`, `ai.embed.*`, then `ai.*`. Each group contains `endpoint`, `provider_type`, `model_name`, and `api_key` (optional for `LOCAL`). Doris selects a complete group, and the provider and model must support the input type. A resource containing only embedding properties works for the corresponding `EMBED` calls. Earlier versions use the general group. See [dedicated embedding properties](../../../../ai/ai-function-overview.md#dedicated-embedding-properties).

## Return Value

The return type is `ARRAY<FLOAT>`, representing the generated vector.

Returns NULL if the input value is NULL.

The vector dimension and values depend on the AI provider and model.

## Control batch size

Since 4.1.2, the [embed_max_batch_size](../../../basic-element/session-variables.md#embed_max_batch_size) session variable limits the number of inputs in a single embedding request. It must be a positive integer and defaults to `5`. In 4.2.0 and the development version, the limit applies to text and to multimodal calls that support batching. It does not control the number of concurrent requests or the dimension of the returned vectors.

If your model service accepts only one input per request, run `SET embed_max_batch_size = 1;` in the same session before trying the examples below. Use `SHOW VARIABLES LIKE 'embed_max_batch_size';` to check the current value.

## Multimodal Examples

The following example generates an embedding for an image available through an HTTPS URL:

```sql
SELECT ARRAY_SIZE(
    EMBED(
        'multimodal_embed_resource',
        CAST('{
            "uri": "https://example.com/images/product.png",
            "content_type": "image/png"
        }' AS JSON)
    )
) AS image_embedding_dimension;
```

```text
+---------------------------+
| image_embedding_dimension |
+---------------------------+
|                      2560 |
+---------------------------+
```

The following example reads a video from S3-compatible storage by using AK/SK authentication:

```sql
SELECT ARRAY_SIZE(
    EMBED(
        'multimodal_embed_resource',
        CAST('{
            "uri": "s3://example-bucket/videos/demo.mp4",
            "content_type": "video/mp4",
            "endpoint": "s3.us-east-1.amazonaws.com",
            "region": "us-east-1",
            "ak": "<access_key>",
            "sk": "<secret_key>"
        }' AS JSON)
    )
) AS video_embedding_dimension;
```

```text
+---------------------------+
| video_embedding_dimension |
+---------------------------+
|                      2560 |
+---------------------------+
```

IAM role authentication can be used instead of AK/SK. The following example generates an image embedding:

```sql
SELECT ARRAY_SIZE(
    EMBED(
        'multimodal_embed_resource',
        CAST('{
            "uri": "s3://example-bucket/images/product.png",
            "content_type": "image/png",
            "endpoint": "s3.us-east-1.amazonaws.com",
            "region": "us-east-1",
            "role_arn": "arn:aws:iam::<account_id>:role/<role_name>",
            "external_id": "<external_id>"
        }' AS JSON)
    )
) AS image_embedding_dimension;
```

```text
+---------------------------+
| image_embedding_dimension |
+---------------------------+
|                      3072 |
+---------------------------+
```

Pass inline text in a multimodal JSON object (`content_type = "text"`):

```sql
SELECT ARRAY_SIZE(
    EMBED(
        'multimodal_embed_resource',
        CAST('{
            "content_type": "text",
            "text": "Multimodal vector search"
        }' AS JSON)
    )
) AS text_embedding_dimension;
```

```text
+--------------------------+
| text_embedding_dimension |
+--------------------------+
|                     2560 |
+--------------------------+
```

Pass an `ARRAY<JSON>` to fuse multiple modalities in one row into a single vector:

```sql
SELECT ARRAY_SIZE(
    EMBED(
        'multimodal_embed_resource',
        CAST(
            json_array(
                CAST('{"content_type": "text", "text": "Multimodal vector search"}' AS JSON),
                CAST('{"content_type": "image/jpeg", "uri": "https://example.com/images/product.jpg"}' AS JSON)
            ) AS ARRAY<JSON>
        )
    )
) AS fused_embedding_dimension;
```

```text
+---------------------------+
| fused_embedding_dimension |
+---------------------------+
|                      2560 |
+---------------------------+
```

The preceding results are examples. The actual embedding dimension depends on the configured provider and model.

## Text Example

The following table simulates a company's code of conduct.

```sql
CREATE TABLE knowledge_base (
    id BIGINT,
    title STRING,
    content STRING,
    embedding ARRAY<FLOAT> COMMENT 'Generated embedding vectors by the EMBED function'
)
DUPLICATE KEY(id)
DISTRIBUTED BY HASH(id) BUCKETS 4
PROPERTIES (
    "replication_num" = "1"
);

SET default_ai_resource = 'embed_resource_name';

-- `embedding` is the embedding vector generated by the function EMBED according to the corresponding tag of the content.
INSERT INTO knowledge_base (id, title, content, embedding) VALUES
(1, "Travel Reimbursement Policy",
    "Employees must submit a reimbursement request within 7 days after the business trip, with invoices and travel approval attached.",
    EMBED("travel reimbursement policy")),
(2, "Leave Policy",
    "Employees must apply for leave in the system in advance. If the leave is longer than three days, approval from the direct manager is required.",
    EMBED("leave request policy")),
(3, "VPN User Guide",
    "To access the internal network, employees must use VPN. For the first login, download and install the client and configure the certificate.",
    EMBED("VPN guide intranet access")),
(4, "Meeting Room Reservation",
    "Meeting rooms can be reserved in advance through the OA system, with time and number of participants specified.",
    EMBED("meeting room booking reservation")),
(5, "Procurement Request Process",
    "Departments must fill out a procurement request form for purchasing items. If the amount exceeds $5000, financial approval is required.",
    EMBED("procurement request process finance"));
```

By vectorizing the text, you can perform operations such as:

1. Question answering retrieval (with `COSINE_DISTANCE`)
```sql
SELECT 
    id, title, content,
    COSINE_DISTANCE(embedding, EMBED("How to apply for travel reimbursement?")) AS score
FROM knowledge_base
ORDER BY score ASC
LIMIT 2;
```

```text
+------+-----------------------------+-----------------------------------------------------------------------------------------------------------------------------------------+--------------------+
| id   | title                       | content                                                                                                                                 | score              |
+------+-----------------------------+-----------------------------------------------------------------------------------------------------------------------------------------+--------------------+
|    1 | Travel Reimbursement Policy | Employees must submit a reimbursement request within 7 days after the business trip, with invoices and travel approval attached.        | 0.4463210454563673 |
|    5 | Procurement Request Process | Departments must fill out a procurement request form for purchasing items. If the amount exceeds $5000, financial approval is required. | 0.5726841578491431 |
+------+-----------------------------+-----------------------------------------------------------------------------------------------------------------------------------------+--------------------+
```

2. Problem analysis matching (with `L2_DISTANCE`)
```sql
SELECT 
    id, title, content,
    L2_DISTANCE(embedding, EMBED("How to access the company intranet")) AS distance
FROM knowledge_base
ORDER BY distance ASC
LIMIT 2;
```

```text
+------+-----------------------------+---------------------------------------------------------------------------------------------------------------------------------------------+--------------------+
| id   | title                       | content                                                                                                                                     | distance           |
+------+-----------------------------+---------------------------------------------------------------------------------------------------------------------------------------------+--------------------+
|    3 | VPN User Guide              | To access the internal network, employees must use VPN. For the first login, download and install the client and configure the certificate. | 0.5838271122253775 |
|    1 | Travel Reimbursement Policy | Employees must submit a reimbursement request within 7 days after the business trip, with invoices and travel approval attached.            |  1.272394695975331 |
+------+-----------------------------+---------------------------------------------------------------------------------------------------------------------------------------------+--------------------+
```

3. Text relevance matching and recommendation based on article content (with `INNER PRODUCT`)
```sql
SELECT 
    id, title, content,
    INNER_PRODUCT(embedding, EMBED("Leave system request leader approval")) AS score
FROM knowledge_base
WHERE id != 2
ORDER BY score DESC
LIMIT 2;
```

```text
+------+-----------------------------+-----------------------------------------------------------------------------------------------------------------------------------------+---------------------+
| id   | title                       | content                                                                                                                                 | score               |
+------+-----------------------------+-----------------------------------------------------------------------------------------------------------------------------------------+---------------------+
|    5 | Procurement Request Process | Departments must fill out a procurement request form for purchasing items. If the amount exceeds $5000, financial approval is required. |    0.33268885332504 |
|    4 | Meeting Room Reservation    | Meeting rooms can be reserved in advance through the OA system, with time and number of participants specified.                         | 0.29224032230852487 |
+------+-----------------------------+-----------------------------------------------------------------------------------------------------------------------------------------+---------------------+
```

4. Find content with minimal differences(with `L1_DISTANCE`)
```sql
SELECT 
    id, title, content,
    L1_DISTANCE(embedding, EMBED("Procurement application process")) AS distance
FROM knowledge_base
ORDER BY distance ASC
LIMIT 3;
```

```text
+------+-----------------------------+------------------------------------------------------------------------------------------------------------------------------------------------+--------------------+
| id   | title                       | content                                                                                                                                        | distance           |
+------+-----------------------------+------------------------------------------------------------------------------------------------------------------------------------------------+--------------------+
|    5 | Procurement Request Process | Departments must fill out a procurement request form for purchasing items. If the amount exceeds $5000, financial approval is required.        |  18.66882028897362 |
|    4 | Meeting Room Reservation    | Meeting rooms can be reserved in advance through the OA system, with time and number of participants specified.                                |  30.90449328294426 |
|    2 | Leave Policy                | Employees must apply for leave in the system in advance. If the leave is longer than three days, approval from the direct manager is required. | 31.060405636536416 |
+------+-----------------------------+------------------------------------------------------------------------------------------------------------------------------------------------+--------------------+
```
