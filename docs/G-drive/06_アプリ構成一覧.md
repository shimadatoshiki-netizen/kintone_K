# アプリ構成一覧

## 目的

本プロジェクトで利用しているkintoneアプリの役割・dev/prod対応関係を整理する。

---

# 基本方針

- dev / prod を分離して管理する
- appId 単位で管理する
- app名変更時も appId を基準に扱う
- customize / MASTER-DATA / scripts と対応付ける

---

# 主要アプリ一覧

| 役割 | dev | prod | 備考 |
|---|---|---|---|
| 見積り | 289 | 141 | メイン見積 |
| 商品マスタ | 303 | 86 | 商品情報 |
| 原価マスタ | 307 | 212 | 原価情報 |
| 顧客情報 | 295 | 96 | 顧客管理 |
| 電子カルテ | 296 | 95 | 顧客履歴 |
| 工事報告 | 294 | 97 | 工事報告 |
| 点検・アフター | 290 | 123 | 点検管理 |
| 報告書 | 300 | 91 | 報告系 |
| 保証書 | 299 | 92 | 保証書 |
| 請求書 | 301 | 90 | 請求書 |
| 担当者マスタ | 302 | 89 | 担当者 |
| 工務店台帳 | 297 | 94 | 工務店情報 |

---

# app命名ルール

基本形式：

```txt
{appId}_{アプリ名}
```

例：

```txt
289_見積り
307_原価マスタ
```

---

# customize 対応

## 基本構成

```txt
customize/apps/
├─dev/
└─prod/
```

---

## 例

```txt
customize/apps/dev/289_見積り/
customize/apps/prod/141_見積り/
```

---

# MASTER-DATA 対応

## 主対象

| app | 内容 |
|---|---|
| 商品マスタ | 商品CSV |
| 原価マスタ | 原価CSV |
| 顧客情報 | 顧客CSV |
| 見積関連 | 見積用CSV |

---

# reports 対応

## 主用途

- field一覧
- search-fields
- inventory
- export確認
- diff確認

---

# scripts 対応

## 主用途

- deploy
- export
- CSV加工
- validation
- inventory生成

---

# app運用方針

## dev

- 開発
- 検証
- AI修正確認
- CSV投入確認

---

## prod

- 本番運用
- 実データ管理

---

# 現時点で重要なアプリ

現在特に重要なアプリ：

- 見積り
- 商品マスタ
- 原価マスタ
- 顧客情報

---

# 今後整理予定

- app依存関係整理
- lookup関係図
- deploy順整理
- app schema整理
- app別README
- app別運用ルール