# AI_CONTEXT

## project

kintone customization project.

Environment:

- Cursor
- Git
- Node.js
- cli-kintone
- manifest-driven deploy

---

# source_of_truth

## customize

src is source of truth.

```txt
customize/apps/{env}/{app}/src
```

Do not directly edit raw.

---

## csv

MASTER-DATA/current is current working data.

raw is immutable backup.

archive is rollback snapshot.

---

# deploy_policy

Use manifest-driven replacement.

Flow:

```txt
src
↓
prepare
↓
apply
↓
dev check
↓
prod deploy
```

---

# dev_prod

Always prefer:

```txt
dev
↓
verify
↓
prod
```

Avoid direct prod modification.

---

# manifest_policy

Current deploy style:

- remove existing JS/CSS
- add src files
- replace-based deploy

Important:

- verify remove target
- verify appId
- verify env

---

# important_paths

## customize

```txt
customize/apps/dev
customize/apps/prod
```

---

## master-data

```txt
MASTER-DATA/
├─raw
├─current
├─export
├─archive
└─mappings
```

---

# dangerous_operations

Avoid:

- editing raw directly
- bulk deletion
- modifying scripts core logic
- direct prod overwrite
- changing appId mappings

---

# preferred_behavior

Prefer:

- small scoped fixes
- incremental deploy
- rollback-safe changes
- minimal side effects

---

# rollback

Rollback sources:

- Git
- archive
- raw
- export
- backup

---

# naming

Use:

```txt
{appId}_{appName}
```

Examples:

```txt
289_見積り
303_商品マスタ
307_原価マスタ
```

---

# current_priority

Current priorities:

- stable operation
- AI-readable structure
- reproducible deploy
- minimal deploy risk
- maintainability

Not priority yet:

- full automation
- autonomous agents
- large-scale refactor