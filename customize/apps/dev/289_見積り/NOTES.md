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