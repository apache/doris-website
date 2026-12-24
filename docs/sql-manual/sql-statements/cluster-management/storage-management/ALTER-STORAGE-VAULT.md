---
{
    "title": "ALTER STORAGE VAULT",
    "language": "en",
    "description": "Modify the mutable properties of a Storage Vault."
}
---

## Description

Modify the mutable properties of a Storage Vault.

## Syntax

```sql
ALTER STORAGE VAULT <storage_vault_name>
PROPERTIES (<storage_vault_property>)
```

## Required Parameters

**<storage_vault_property>**

> - type: candidate values are s3, hdfs. this field is optional after 3.0.8

>When type is s3, the allowed property fields are as follows:
>
>- s3.access_key: ak for s3 vault
>- s3.secret_key: sk for s3 vault
>- `gs.credential_provider_type` (since 4.2.0) accepts `DEFAULT` or `COMPUTE_ENGINE` for a GCP vault. Anonymous access is not supported.
>- `gs.impersonation_service_account` (since 4.2.0) specifies the email address of the service account to impersonate. Omit this property to keep the existing setting or pass an empty string to disable impersonation.
>- vault_name: The name of the vault. When a vault is set as the default storage vault using the statement `SET <original_vault_name> DEFAULT STORAGE VAULT`, its name cannot be modified. To rename the vault, you must first unset the default storage vault by executing the `UNSET DEFAULT STORAGE VAULT` command, and then modify its name. Finally, if you need to set the renamed vault as the default storage vault, you can use the statement `SET <new_vault_name> DEFAULT STORAGE VAULT`.
>- use_path_style: Whether to allow path style url, optional values are true, false. The default value is false.

>When type is hdfs, the allowed property fields are as follows:
>
>- path_prefix: Storage path prefix
>- fs.defaultFS: hdfs name

## Permission Control

The user executing this SQL command must have at least ADMIN_PRIV permissions.

## Examples

Modify s3 storage vault ak

```sql
ALTER STORAGE VAULT old_vault_name
PROPERTIES (
  "type"="S3",
  "VAULT_NAME" = "new_vault_name",
   "s3.access_key" = "new_ak"
);
```

Modify hdfs storage vault

```sql
ALTER STORAGE VAULT old_vault_name
PROPERTIES (
  "type"="hdfs",
  "VAULT_NAME" = "new_vault_name",
  "hadoop.username" = "hdfs"
);
```

To switch an existing [GCP vault](./CREATE-STORAGE-VAULT.md) to Application Default Credentials (ADC) and disable impersonation, run the following statement.

```sql
ALTER STORAGE VAULT gcp_iam_vault
PROPERTIES (
    "type" = "S3",
    "gs.credential_provider_type" = "DEFAULT",
    "gs.impersonation_service_account" = ""
);
```

The vault now accesses storage directly with the ADC identity. Changing unrelated properties such as `use_path_style` preserves the existing authentication settings.
