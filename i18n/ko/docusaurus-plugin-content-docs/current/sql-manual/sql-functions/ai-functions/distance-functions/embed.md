---
{
    "title": "EMBED",
    "language": "ko",
    "description": "텍스트, 이미지, 비디오 또는 오디오 입력의 임베딩 벡터를 생성합니다."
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

## 설명 {#description}

텍스트 또는 멀티모달 입력의 임베딩 벡터를 생성합니다. 이 벡터는 유사도 계산이나 검색 등에 사용할 수 있습니다.

:::note
멀티모달 임베딩은 Apache Doris 4.1.4부터 지원됩니다. 멀티모달 JSON 입력의 인라인 `text`(`content_type = "text"`)와 `ARRAY<JSON>`을 사용한 멀티모달 융합 임베딩은 Apache Doris 4.2.1부터 지원됩니다.
:::

멀티모달 임베딩을 생성하려면 이미지, 비디오, 오디오 파일 또는 인라인 텍스트를 설명하는 JSON 객체를 전달합니다. 하나의 SQL 행에 있는 여러 모달리티를 단일 벡터로 결합하려면 `ARRAY<JSON>`을 전달합니다. 미디어 유형을 사용하기 전에 구성된 AI 제공업체와 모델이 해당 유형을 지원하는지 확인하세요.

### 멀티모달 임베딩을 지원하는 제공업체 {#providers-that-support-multimodal-embedding}

| 제공업체 | 지원하는 미디어 유형 | 멀티모달 융합 (`ARRAY<JSON>`) |
| --- | --- | --- |
| `voyageai` | 이미지 (`image/`), 비디오 (`video/`), 텍스트 (`text`) | 지원 안 함 |
| `qwen` | 이미지 (`image/`), 비디오 (`video/`), 텍스트 (`text`) | 지원 |
| `jina` | 이미지 (`image/`), 비디오 (`video/`), 텍스트 (`text`) | 지원 안 함 |
| `gemini` | 이미지 (`image/`), 비디오 (`video/`), 오디오 (`audio/`), 텍스트 (`text`) | 지원 안 함 |

이 표에 없는 제공업체에서 멀티모달 임베딩을 호출하면 `<provider> does not support multimodal Embed feature.` 오류가 발생합니다. 제공업체가 지원하지 않는 미디어 유형을 전달하면 `<provider> only supports <types> multimodal embed, got <type>` 오류가 발생합니다. 멀티모달 융합을 지원하지 않는 제공업체에서 `ARRAY<JSON>` 융합 임베딩을 호출하면 `<provider> does not support fused multimodal Embed feature.` 오류가 발생합니다.

`ARRAY<JSON>`을 사용하는 멀티모달 융합 임베딩에서 각 배열은 하나의 SQL 행을 나타냅니다. 배열은 비어 있을 수 없으며 `NULL`이나 JSON 객체가 아닌 요소를 포함할 수 없습니다.

## 구문 {#syntax}

버전 4.1.5부터 AI 리소스에서 텍스트 임베딩과 멀티모달 임베딩에 각각 `ai.embed.*`와 `ai.embed.mm.*` 모델 그룹을 구성할 수 있습니다. 텍스트 입력에서는 텍스트 임베딩 그룹, 범용 그룹 순으로 선택합니다. `JSON` 및 `ARRAY<JSON>`(4.2.1부터) 멀티모달 입력에서는 멀티모달 임베딩 그룹, 텍스트 임베딩 그룹, 범용 그룹 순으로 선택합니다. 구성 요구 사항은 [AI 리소스 구성](../overview.md#dedicated-embedding-model-configuration-since-415)을 참조하세요.

```sql
EMBED([<resource_name>], <input>)
```

## 매개변수 {#parameters}

| 매개변수 | 설명 |
| ----------------- | ----------- |
| `<resource_name>` | 선택 사항입니다. 임베딩을 생성하는 데 사용할 AI 리소스입니다. 생략하면 Doris는 세션 변수 `default_ai_resource`에 지정된 리소스를 사용합니다. |
| `<input>`         | 임베딩할 콘텐츠입니다. 텍스트 임베딩에는 문자열, 멀티모달 임베딩에는 JSON 객체, 멀티모달 융합 임베딩에는 `ARRAY<JSON>`을 전달할 수 있습니다. |

멀티모달 JSON 객체에는 다음 필드가 포함됩니다.

| 필드 | 필수 여부 | 설명 |
| ----- | -------- | ----------- |
| `uri` | `content_type`이 `image/`, `video/` 또는 `audio/`일 때 필수 | `http://` 또는 `https://` URL이나 `s3://<bucket>/<key>` 형식의 S3 호환 URI입니다. |
| `content_type` | 예 | 미디어의 MIME 유형입니다. `image/`, `video/`, `audio/`로 시작하는 값 또는 `"text"`(대소문자 구분 없음)를 인식합니다. AI 제공업체와 모델이 해당 미디어 유형을 지원해야 합니다. |
| `text` | `content_type`이 `"text"`일 때 필수 | 임베딩할 인라인 텍스트입니다. 비어 있지 않은 문자열이어야 합니다. |
| `endpoint` | S3 호환 URI를 사용할 때 필수 | S3 호환 스토리지의 엔드포인트입니다. |
| `region` | S3 호환 URI를 사용할 때 필수 | 스토리지의 리전입니다. |
| `ak` | 아니요 | AK/SK 인증에 사용하는 액세스 키입니다. |
| `sk` | 아니요 | AK/SK 인증에 사용하는 비밀 키입니다. |
| `role_arn` | 아니요 | 역할 기반 인증에 사용하는 IAM 역할 ARN입니다. |
| `external_id` | 아니요 | IAM 역할을 위임받을 때 사용하는 외부 ID입니다. |

HTTP 또는 HTTPS URL을 사용하는 경우 `uri`와 `content_type`만 필요합니다. S3 호환 URI를 사용하는 경우 Doris는 스토리지 자격 증명을 사용해 사전 서명된 URL을 생성합니다. AK/SK 인증과 IAM 역할 인증 두 방식을 모두 지원합니다.

사전 서명된 URL의 유효 기간은 세션 변수 `file_presigned_url_ttl_seconds`로 설정합니다. 단위는 초이며 기본값은 `3600`(1시간)입니다. 미디어 파일이 커서 제공업체가 파일을 가져오는 데 더 오래 걸리는 경우 다음과 같이 이 값을 늘리세요.

```sql
SET file_presigned_url_ttl_seconds = 7200;
```

텍스트 입력의 경우 `EMBED`는 리소스에 `ai.embed.*` 연결 그룹이 완전하게 구성되어 있으면 해당 그룹을 사용하고, 그렇지 않으면 범용 `ai.*` 그룹을 사용합니다. JSON 멀티모달 입력에서는 `ai.embed.mm.*`, `ai.embed.*`, 범용 `ai.*` 순으로 선택합니다. 각 그룹에는 `endpoint`, `provider_type`, `model_name`, `api_key`(`LOCAL`에서는 선택 사항)가 포함됩니다. 구성이 완전한 그룹만 선택 대상이 되며, 선택된 제공업체와 모델은 입력 유형을 지원해야 합니다. 임베딩 속성만 포함된 리소스도 해당 `EMBED` 호출에 사용할 수 있습니다. [임베딩 전용 속성](../../../../ai/ai-function-overview.md#dedicated-embedding-properties)을 참조하세요.

## 반환값 {#return-value}

반환 타입은 `ARRAY<FLOAT>`이며, 생성된 벡터를 나타냅니다.

입력값이 NULL이면 NULL을 반환합니다.

벡터의 차원과 값은 AI 제공업체와 모델에 따라 달라집니다.

## 멀티모달 예제 {#multimodal-examples}

다음 예제는 HTTPS URL로 접근할 수 있는 이미지의 임베딩을 생성합니다.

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

다음 예제는 AK/SK 인증을 사용해 S3 호환 스토리지에서 비디오를 읽습니다.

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

AK/SK 대신 IAM 역할 인증을 사용할 수 있습니다. 다음 예제는 이미지 임베딩을 생성합니다.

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

멀티모달 JSON 객체(`content_type = "text"`)에 인라인 텍스트를 담아 전달합니다.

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

`ARRAY<JSON>`을 전달하면 하나의 행에 있는 여러 모달리티를 단일 벡터로 결합할 수 있습니다.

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

위 결과는 예시입니다. 실제 임베딩 차원은 구성된 제공업체와 모델에 따라 달라집니다.

## 텍스트 예제 {#text-example}

다음은 회사의 행동 강령을 가정한 예제 테이블입니다.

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

텍스트를 벡터로 변환하면 다음과 같은 작업을 수행할 수 있습니다.

1. 질의응답용 검색 (`COSINE_DISTANCE` 사용)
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

2. 문제 분석을 위한 매칭 (`L2_DISTANCE` 사용)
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

3. 문서 내용 기반 텍스트 관련도 매칭 및 추천 (`INNER PRODUCT` 사용)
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

4. 차이가 가장 작은 콘텐츠 검색 (`L1_DISTANCE` 사용)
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
