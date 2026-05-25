# 289_見積り

## 目的
見積りアプリの既存カスタマイズを、dev環境で機能単位に統合管理する。

## 現在の進行
- 印刷系の統合を先に進める
- 詳細系と入力編集系は後続

## バックアップ
- backup/customize.before-print.json

## 統合済みファイル
### src
- pc-print.js
- pc-print.css

## 印刷系で外す旧ファイル
### desktop js
- kintone 見積提示_印刷時文字列以降非表示.js
- kintone 見積提示_印刷時文字列以降非表示_2.js
- kintone 見積提示_押印切替ボタン.js
- kintone 見積提示_印鑑位置_R.js

### desktop css
- kintone見積提示アプリ_ユーザー画像消し.css
- kintone見積提示_ユーザー文字色水色→黒.css
- kintone見積提示_ユーザー文字色水色→黒（テーブル内）.css
- kintone見積提示_BtoBBtoC非表示.css

## 印刷系で入れる新ファイル
### desktop js
- src/pc-print.js

### desktop css
- src/pc-print.css

## 確認項目
- 印刷画面が開く
- 区切り以降の非表示が効く
- 固定文言の非表示が効く
- 押印切替ボタンが出る
- 押印ON/OFFが効く
- 印鑑位置が崩れない
- ユーザー画像が非表示になる
- BtoBBtoC非表示が効く

## 次の予定
1. 印刷系をdevで置換
2. 詳細系を統合
3. 入力編集系を統合

## 原価展開（`pc-main.js`）
- dev / prod で **商品マスタ 原価内訳\_T** のフィールドコードがずれても、`PRODUCT_*_FIELD_TRY` の候補配列と `resolveProductMasterCostRowFields()` で読みにいく。**本番側を直したときは prod `141` も同様に読むので `289` のブロックと揃える。**
- `genka_lookup_name_inT` が空でも **原価コード＋全角｜＋原価名**（`batch-product-cost-lookup.mjs` と同一ルール）を合成して lookup 文言に使う。**フィールドコードが dev と違う本番では、サブテーブル行を走査して分類／コード列を追加推定する。**
- 分類は NFKC／括弧内除去／`COST_CATEGORY_ALIASES` で `TABLE_MAP` に寄せる。
- dev の `303` と prod の `86` のコード差確認: `npm run export:dev` / `npm run export:prod` 後に各アプリの `fields.json` で **テーブル `原価内訳_T` 配下の `code`** を見比べる。
- デバッグ: レコードURLに **`?costExpandDebugRows=1`** を付けてコンソールにマスタ行の解決結果（`[原価展開][masterRowProbe]`）。