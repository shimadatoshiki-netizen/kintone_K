# kintoneカスタマイズ運用手順

---

# ■ 商品マスタ（dev 303 / 本番 86）

- **`apps/dev/303_商品マスタ` をソース・オブ・トゥルース（フィールド・レイアウト・一覧の正）とする。**
- **本番アプリ 86** のフォームは **dev 303 と同一構成**に揃える（フィールドコード・型・並び）。
- カスタマイズ JS の反映（`npm run deploy:303:dev` / `deploy:86:prod`）と、フォーム設定の同期は別。差分確認は `npm run export:dev` と `npm run export:prod` の出力比較が有効。

詳細は `customize/apps/dev/303_商品マスタ/NOTES.md` を参照。

## 原価マスタ・商品マスタのルックアップ用文字列（一括更新）

見積のルックアップは「原価コード｜原価名」形式の文字列で突き合わせる。PC の入力支援や CSV でコード・名だけ入れたあと、一括で揃える。

| 処理 | dev アプリ | prod アプリ | npm |
|------|------------|-------------|-----|
| 原価マスタの `genka_lookup_name` | 307 | 212 | `batch:genka-lookup:dev` / `batch:genka-lookup:prod` |
| 商品マスタ `原価内訳_T` の `genka_lookup_name_inT` | 303 | 86 | `batch:product-cost-lookup:dev` / `batch:product-cost-lookup:prod` |

どちらも **dry-run あり**。`.env.dev` / `.env.prod` を読む。実装は `scripts/batch-update-genka-lookup-name.mjs` と `scripts/batch-product-cost-lookup.mjs`。コマンド一覧は `docs/command.md`。

---

# ■ 1. 新しいアプリを作る

## フォルダコピー（ベース流用）
```powershell
cd C:\Users\User\KINTONE-WORKSPACE

Copy-Item "customize\apps\dev\294_工事報告" "customize\apps\dev\XXX_アプリ名" -Recurse

src初期化（安全）
Rename-Item "customize\apps\dev\XXX_アプリ名\src" "src_old"
New-Item "customize\apps\dev\XXX_アプリ名\src" -ItemType Directory

New-Item "customize\apps\dev\XXX_アプリ名\src\pc-list.js" -ItemType File
New-Item "customize\apps\dev\XXX_アプリ名\src\pc-detail.js" -ItemType File
New-Item "customize\apps\dev\XXX_アプリ名\src\pc-main.js" -ItemType File

■ 2. 棚卸し
やること
既存JS/CSS一覧を取得
各ファイルを確認
分類ルール
役割	判定
list	index.show / 検索 / 一覧
detail	detail.show / 表示 / ボタン
main	change / submit / record更新
unknown	判断できない


■ 3. src振り分け
src/
  pc-list.js
  pc-detail.js
  pc-main.js
ルール
既存JSをそのままコピペ
IIFEはそのまま使う
外側を追加しない


■ 4. manifest作成
例（list）
{
  "appId": XXX,
  "appDir": "XXX_アプリ名",
  "target": "list-only-replace",
  "removeDesktopJsByName": [
    "旧ファイル.js"
  ],
  "addDesktopJsFromSrc": [
    "src/pc-list.js"
  ]
}


■ 5. 反映

npm run deploy:all:dev

npm run deploy:all:prod

prepare
node scripts/prepare-customize-replacement.mjs dev XXX_アプリ名/manifests/detail-only.replace.dev.json
apply
node scripts/apply-customize-replacement.mjs dev XXX_アプリ名/manifests/detail-only.replace.dev.json

prepare
node scripts/prepare-customize-replacement.mjs dev XXX_アプリ名/manifests/list-only.replace.dev.json
apply
node scripts/apply-customize-replacement.mjs dev XXX_アプリ名/manifests/list-only.replace.dev.json

prepare
node scripts/prepare-customize-replacement.mjs dev XXX_アプリ名/manifests/main-only.replace.dev.json
apply
node scripts/apply-customize-replacement.mjs dev XXX_アプリ名/manifests/main-only.replace.dev.json

prepare
node scripts/prepare-customize-replacement.mjs dev XXX_アプリ名/manifests/print-only.replace.dev.json
apply
node scripts/apply-customize-replacement.mjs dev XXX_アプリ名/manifests/print-only.replace.dev.json

■ 6. 実行順

① list
② detail
③ main


■ 7. 動作確認
list
検索UI表示
検索できる
detail
ボタン動作
表示OK
main
値変換
保存処理
エラーなし


■ 8. Git保存
git status
git add .
git commit -m "アプリ名: list/detail/main統合"


■ 9. 注意点
IIFEは二重にしない
同じイベントの競合に注意
record.setの上書き注意
mainは一番壊れやすい


■ 10. 基本思想
スクリプトは共通化
差分はmanifestに寄せる
srcに統合する
list/detail/mainで責務分離


■ まとめ

この流れで全アプリ共通化する

コピー → 棚卸し → src → manifest → prepare → apply → 確認 → Git


■ Windows（PowerShell）の制限

何が起きてるか（超ざっくり）

PowerShellが

👉 「npm.ps1（スクリプト）は危ないかもしれないから実行禁止」

って止めてます。

解決方法（3パターン）
✅ 方法①（おすすめ・安全・一時的）
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
特徴
今開いてるターミナルだけ有効
PC設定は変わらない
一番安全

👉 これでOK

方法②（毎回やるの面倒な場合）
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
特徴
自分のユーザーだけ許可
毎回設定しなくていい

👉 少し慣れてきたらこれでもOK

方法③（回避テク）
npm.cmd run deploy:dev:estimate:print
特徴
PowerShellの制限を回避
Nodeのcmd版を使う

👉 応急処置

あなたにおすすめ

今はこれ👇でOK

Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass

→ そのまま再実行

そのあと確認すること

これが通ればOK👇

npm run deploy:dev:estimate:print

ログでこういう流れが出れば成功です👇

Uploading...
fileKey: ...
preview customize 更新開始
deploy 開始
status: SUCCESS
今回のポイント（重要）

今回のエラーは

❌ scriptsのミス
❌ package.jsonのミス

ではなく

👉 環境（PowerShell）の制限