# kintoneカスタマイズ運用手順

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