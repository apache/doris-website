---
{
    "title": "extensions",
    "language": "zh-CN",
    "description": "查看当前 FE 在加载时登记的引擎扩展名称、类型、版本和来源。"
}
---

## 概述

自 4.2.0 起，已登录的用户可查询 `information_schema.extensions`，了解当前 FE 加载了哪些引擎扩展。该表读取加载时登记的元数据，不执行扩展代码，也不显示配置或凭据。检查多个 FE 的部署是否一致时，请分别连接各个 FE 查询。

## 表信息

| 列名 | 类型 | 说明 |
| --- | --- | --- |
| `EXTENSION_NAME` | STRING | 扩展名称 |
| `EXTENSION_TYPE` | STRING | 扩展类别 |
| `EXTENSION_VERSION` | STRING | 扩展版本。未提供版本时为 `NULL` |
| `SOURCE` | STRING | 注册来源 |
| `DESCRIPTION` | STRING | 扩展说明 |

## 示例

```sql
SELECT EXTENSION_NAME, EXTENSION_TYPE, EXTENSION_VERSION, SOURCE, DESCRIPTION
FROM information_schema.extensions
ORDER BY EXTENSION_TYPE, EXTENSION_NAME;
```

每条注册记录对应一行。结果取决于当前 FE 的加载情况，没有注册记录时返回空集。
