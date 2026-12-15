---
{
    "title": "INNER_PRODUCT",
    "language": "zh-CN",
    "description": "计算两个大小相同的向量的标量积"
}
---

## 描述

计算两个大小相同的向量的标量积

## 语法

```sql
INNER_PRODUCT(<array1>, <array2>)
```

## 参数

| 参数 | 说明 |
| -- | -- |
| `<array1>` | 第一个向量，输入数组的元素类型支持：TINYINT、SMALLINT、INT、BIGINT、LARGEINT、FLOAT、DOUBLE。非空数组不能包含 `NULL` 元素。自 4.2.1 版本起，允许整个数组为 `NULL` 或空数组 `[]`。 |
| `<array2>` | 第二个向量，输入数组的元素类型支持：TINYINT、SMALLINT、INT、BIGINT、LARGEINT、FLOAT、DOUBLE。非空数组不能包含 `NULL` 元素。自 4.2.1 版本起，允许整个数组为 `NULL` 或空数组 `[]`。 |

两个数组都非空时，元素个数必须一致。

## 返回值

返回两个向量的标量积，类型为可空的 `FLOAT`。数组输入遵循以下规则：

- 任一数组整体为 `NULL` 或空数组 `[]` 时，返回 `NULL`，包括 `NULL` 与 `NULL`、`[]` 与 `[]` 的组合。
- 非空数组包含 `NULL` 元素时，报错；另一参数为 `NULL` 或 `[]` 不会使这个非法数组变为有效输入。
- 两个数组都非空但元素个数不一致时，报错。

自 4.2.1 版本起，返回值可为 `NULL`，数组为 `NULL` 或空数组时返回 `NULL`。4.2.1 之前，返回类型为不可空的 `FLOAT`；数组为 `NULL` 时报错（例如 `First argument for function inner_product cannot be null`），空数组除非另一参数也是空数组，否则会因元素个数不一致而报错。

## 举例

```sql
SELECT INNER_PRODUCT([1, 2], [2, 3]),INNER_PRODUCT([3, 6], [4, 7]);
```

```text
+-------------------------------+-------------------------------+
| inner_product([1, 2], [2, 3]) | inner_product([3, 6], [4, 7]) |
+-------------------------------+-------------------------------+
|                             8 |                            54 |
+-------------------------------+-------------------------------+
```

如果输入数组包含 `NULL` 元素，函数会报错：

```sql
SELECT INNER_PRODUCT([1, NULL], [1, 2]);
```

```text
ERROR 1105 (HY000): errCode = 2, detailMessage = (127.0.0.1)[INVALID_ARGUMENT]First argument for function inner_product cannot have null
```

自 4.2.1 版本起，空数组与 `NULL` 输入返回 `NULL`：

```sql
SELECT INNER_PRODUCT(CAST([] AS ARRAY<FLOAT>), [1, 2]) AS empty_result,
       INNER_PRODUCT(CAST(NULL AS ARRAY<FLOAT>), [1, 2]) AS null_result;
```

```text
+--------------+-------------+
| empty_result | null_result |
+--------------+-------------+
|         NULL |        NULL |
+--------------+-------------+
```
