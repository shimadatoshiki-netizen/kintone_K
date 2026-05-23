# フォルダ構成ルール

## 目的

本プロジェクトでは、kintone開発・CSV運用・AI運用を継続的に行うため、役割ごとにフォルダを分離して管理する。

---

# 基本構成

```txt
KINTONE-WORKSPACE/
├─apps/
├─customize/
├─MASTER-DATA/
├─docs/
├─reports/
├─scripts/
├─sandbox/
└─backups/
```

---

# apps

## 役割

kintone app 情報管理領域。

---

## 内容

- app export
- form情報
- field情報
- app設定

---

## 構成

```txt
apps/
├─dev/
└─prod/
```

---

# customize

## 役割

kintone JS/CSS カスタマイズ正本管理領域。

---

## 構成

```txt
customize/apps/
├─dev/
└─prod/
```

---

## app単位管理

```txt
289_見積り
303_商品マスタ
307_原価マスタ
```

形式で管理する。

---

## 基本構成

```txt
XXX_アプリ/
├─manifests/
├─raw/
└─src/
```

---

## src

編集正本。

---

## raw

取得時点バックアップ。

編集禁止。

---

## manifests

deploy設定。

---

# MASTER-DATA

## 役割

CSV・マスタデータ管理領域。

---

## 内容

- raw原本
- current
- export
- mappings
- archive
- scripts

---

# docs

## 役割

運用ルール・設計・手順書管理領域。

---

## 現時点対象

- 運用方針
- CSV運用
- dev/prod運用
- manifest運用
- deploy手順

---

## 基本方針

docs は md 正本管理を行う。

必要に応じて Google Docs へ共有する。

---

# reports

## 役割

自動生成レポート管理領域。

---

## 内容

- search-fields
- inventory
- diff
- export確認

---

# scripts

## 役割

Node.js scripts 管理領域。

---

## 内容

- deploy
- export
- CSV加工
- validation
- setup
- inventory

---

# sandbox

## 役割

試験・検証・一時開発領域。

---

## 用途

- supabase検証
- AI実験
- UI検証
- script試験

本番正本は置かない。

---

# backups

## 役割

一時backup管理領域。

---

## 内容

- zip backup
- deploy前backup
- rollback用backup

---

# Google Drive の役割

Google Drive は以下用途で利用する。

- 手順共有
- raw共有
- archive共有
- backup共有
- クライアント共有

Google Drive を直接 Cursor workspace にはしない。

---

# 命名ルール

基本：

```txt
{appId}_{アプリ名}
```

例：

```txt
289_見積り
307_原価マスタ
```

---

# dev / prod 分離

dev / prod は明示的に分離する。

混在禁止。

---

# 現時点で重視すること

現在は以下を優先する。

- AIが理解しやすい構成
- 再現性
- 最短運用
- rollbackしやすさ
- 属人化軽減

---

# 今後整理予定

- scripts共通化
- deploy共通化
- schema管理
- package分離
- monorepo化検討
- AI agent対応