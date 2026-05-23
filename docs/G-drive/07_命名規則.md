# 命名規則

## 目的

本プロジェクトでは、kintone開発・CSV管理・deploy運用を継続的に行うため、ファイル名・フォルダ名の命名規則を統一する。

---

# 基本方針

命名は以下を重視する。

- 何のファイルか分かる
- dev / prod が分かる
- 対象アプリが分かる
- 日付や実行時点が分かる
- AIが判断しやすい

---

# アプリフォルダ名

基本形式：

```txt
{appId}_{アプリ名}
```

例：

```txt
289_見積り
303_商品マスタ
307_原価マスタ
141_見積り
86_商品マスタ
212_原価マスタ
```

---

# manifest名

基本形式：

```txt
{画面}-{対象}-{操作}.{env}.json
```

例：

```txt
main-only.replace.dev.json
detail-only.replace.dev.json
list-only.replace.dev.json
print-only.replace.prod.json
```

---

# JSファイル名

基本形式：

```txt
{機能名}.js
```

または、必要に応じて：

```txt
{画面}_{機能名}.js
```

例：

```txt
estimate-cost-expand.js
estimate-tax-calc.js
customer-search-ui.js
```

---

# CSSファイル名

基本形式：

```txt
{画面または機能名}.css
```

例：

```txt
estimate-print.css
customer-search.css
```

---

# CSVファイル名

基本形式：

```txt
YYYY-MM-DD_{内容}_{用途}.csv
```

例：

```txt
2026-05-23_商品マスタ_import.csv
2026-05-23_原価マスタ_import.csv
2026-05-23_顧客大臣_raw.csv
2026-05-23_商品マスタ_normalized.csv
```

---

# archiveフォルダ名

基本形式：

```txt
YYYY-MM-DD_HHMMSS
```

例：

```txt
2026-05-22_161453
```

---

# backupファイル名

基本形式：

```txt
{対象}_backup_YYYY-MM-DD_HHMMSS_{理由}.zip
```

例：

```txt
kintone-workspace_backup_2026-05-23_120000_before-prod-deploy.zip
```

---

# mappingファイル名

基本形式：

```txt
{対象}.mapping.json
```

例：

```txt
product-master.mapping.json
cost-master.mapping.json
daijin.mapping.json
```

---

# reportファイル名

基本形式：

```txt
YYYY-MM-DD_{対象}_{内容}.md
```

例：

```txt
2026-05-23_見積り_search-fields.md
2026-05-23_商品マスタ_field-list.md
```

---

# scripts名

基本形式：

```txt
{動詞}-{対象}.mjs
```

例：

```txt
export-all-apps.mjs
prepare-customize-replacement.mjs
apply-customize-replacement.mjs
build-master-data.mjs
validate-import-csv.mjs
```

---

# npm script名

基本形式：

```txt
{操作}:{対象}:{env}
```

例：

```txt
deploy:289:dev
deploy:141:prod
export:dev
export:prod
build:master
import:master:prod
```

---

# 禁止・非推奨

以下は避ける。

- 意味のない名前
- tmpだけの名前
- final_final のような名前
- 日本語と英語が混ざりすぎる名前
- envが分からない名前
- appIdが分からない名前

---

# 現時点の方針

既存ファイル名は無理に一括変更しない。

今後追加するファイルから命名規則を適用する。

---

# 今後整理予定

- JS命名の統一
- manifest命名の整理
- CSV名の自動生成
- app別README名統一
- release単位の命名規則