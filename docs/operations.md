1. operations.md（簡潔版）
# operations.md

## kintoneカスタマイズ運用手順（簡潔版）

このドキュメントは、kintone カスタマイズを  
**export → 整理 → src統合 → manifest反映 → 動作確認 → Git保存**  
の流れで進めるための簡潔な手順です。

---

## 1. 基本方針

- `src` を正本にする
- 差し替えは `manifest` で行う
- 責務は `list / detail / main / print` に分ける
- まず `dev` で反映・確認する
- 問題なければ `prod` に展開する
- まずは「動く形で統合」、その後に整理・共通化する

---

## 2. 作業の全体フロー

```text
export
→ ベースフォルダコピー
→ 棚卸し
→ src振り分け
→ manifest作成
→ prepare/apply
→ 動作確認
→ Git保存
→ prod展開
3. export

作業前に現状を取得する。

cd C:\Users\User\KINTONE-WORKSPACE

npm run export:dev
npm run export:prod

目的：

現状バックアップ
既存JS/CSS確認
dev / prod差分把握
4. 新しいアプリを作る
フォルダコピー
Copy-Item "customize\apps\dev\294_工事報告" "customize\apps\dev\XXX_アプリ名" -Recurse

必要に応じて prod も作る。

Copy-Item "customize\apps\prod\294_工事報告" "customize\apps\prod\XXX_アプリ名" -Recurse
src 初期化
Rename-Item "customize\apps\dev\XXX_アプリ名\src" "src_old"
New-Item "customize\apps\dev\XXX_アプリ名\src" -ItemType Directory

New-Item "customize\apps\dev\XXX_アプリ名\src\pc-list.js" -ItemType File
New-Item "customize\apps\dev\XXX_アプリ名\src\pc-detail.js" -ItemType File
New-Item "customize\apps\dev\XXX_アプリ名\src\pc-main.js" -ItemType File
New-Item "customize\apps\dev\XXX_アプリ名\src\pc-print.js" -ItemType File

必要なら CSS も作る。

New-Item "customize\apps\dev\XXX_アプリ名\src\pc-list.css" -ItemType File
New-Item "customize\apps\dev\XXX_アプリ名\src\pc-detail.css" -ItemType File
New-Item "customize\apps\dev\XXX_アプリ名\src\pc-print.css" -ItemType File
5. 棚卸し

既存JS/CSSを確認し、以下で分類する。

役割	判定
list	index.show / 検索 / 一覧UI
detail	detail.show / 詳細表示 / 詳細ボタン
main	change / submit / record更新
print	印刷画面 / 印刷CSS
unknown	判断保留
6. src 振り分け
src/
  pc-list.js
  pc-detail.js
  pc-main.js
  pc-print.js

ルール：

既存JSをまずそのまま移す
IIFEはそのまま使う
外側を二重にしない
まず動く形を優先する
7. manifest 作成

例：list

{
  "appId": XXX,
  "appDir": "XXX_アプリ名",
  "env": "dev",
  "target": "list-only-replace",
  "removeDesktopJsByName": [
    "旧ファイル.js"
  ],
  "addDesktopJsFromSrc": [
    "src/pc-list.js"
  ]
}

例：main

{
  "appId": XXX,
  "appDir": "XXX_アプリ名",
  "env": "dev",
  "target": "main-only-replace",
  "removeDesktopJsByName": [
    "旧ファイル.js"
  ],
  "addDesktopJsFromSrc": [
    "src/pc-main.js"
  ]
}
8. 反映
一括反映
npm run deploy:all:dev
npm run deploy:all:prod
個別反映
list
node scripts/prepare-customize-replacement.mjs dev XXX_アプリ名/manifests/list-only.replace.dev.json
node scripts/apply-customize-replacement.mjs dev XXX_アプリ名/manifests/list-only.replace.dev.json
detail
node scripts/prepare-customize-replacement.mjs dev XXX_アプリ名/manifests/detail-only.replace.dev.json
node scripts/apply-customize-replacement.mjs dev XXX_アプリ名/manifests/detail-only.replace.dev.json
main
node scripts/prepare-customize-replacement.mjs dev XXX_アプリ名/manifests/main-only.replace.dev.json
node scripts/apply-customize-replacement.mjs dev XXX_アプリ名/manifests/main-only.replace.dev.json
print
node scripts/prepare-customize-replacement.mjs dev XXX_アプリ名/manifests/print-only.replace.dev.json
node scripts/apply-customize-replacement.mjs dev XXX_アプリ名/manifests/print-only.replace.dev.json
9. 実行順

基本はこの順：

list
detail
main
print
10. 動作確認
list
検索UI表示
検索できる
レイアウト崩れなし
detail
ボタン動作
表示OK
不要文言なし
main
値変換OK
change反映OK
保存OK
エラーなし
print
印刷だけに効く
不要線・文言が消えている
必要な内容は残っている
11. Git保存
git status
git add .
git commit -m "アプリ名: list/detail/main/print統合"

必要なら：

git push
12. dev → prod

流れ：

dev反映
dev確認
Git保存
prod manifest確認
prod反映
prod確認
13. 注意点
IIFEは二重にしない
同じイベントの競合に注意
record.set() の上書きに注意
main は一番壊れやすい
いきなり全部整理しすぎない
14. PowerShellでnpmが止まるとき

一時的に許可：

Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass

または回避：

npm.cmd run deploy:all:dev