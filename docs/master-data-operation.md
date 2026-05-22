■ 全体フロー
raw
↓
build
↓
archive
↓
diff
↓
dry-run
↓
import
↓
lookup
↓
確認

■ npm commands
npm run build:master
npm run diff:master
npm run import:master:dev:dry
npm run import:master:dev
npm run lookup:product-cost:dev

■ rollback
- current 使用
- archive 使用
- 削除しない運用

■ ポリシー
- 商品マスタ物理削除禁止
- 商品コードを更新キー
- diff確認必須
- prodはdry-run必須
- AIへ実データを直接渡さない

■ 今回ハマったこと
- updateKey問題
- 単位 m / ｍ
- サブテーブル重複
- CSV文字コード
- lookup補正

追記内容:

1. prod反映結果
- npm run import:master:prod は成功
- 原価マスタ APP_ID=212 更新成功
- 商品マスタ APP_ID=86 追加5件・更新110件成功
- npm run lookup:product-cost:prod も成功
- 商品マスタのlookup補正対象2件もPUT成功

2. prodのAPP ID注意
- 原価マスタprodは 212
- 商品マスタprodは 86
- 96は顧客情報であり、原価マスタではない
- .env.prod の KINTONE_APP_ID_GENKA_MASTER を誤って96にすると、既存キー0件・全件追加予定になるため危険

3. lookup参照先アプリのAPIトークン連結
重要:
商品マスタの原価内訳_T 内「原価コード」は原価マスタを参照するため、
商品マスタ更新時にも原価マスタ側のAPIトークンが必要。

prod:
- 商品マスタ APP_ID=86
- 原価マスタ APP_ID=212
- X-Cybozu-API-Token に KINTONE_API_TOKEN_86,KINTONE_API_TOKEN_212 をカンマ区切りで送る

dev:
- 商品マスタ APP_ID=303
- 原価マスタ APP_ID=307
- X-Cybozu-API-Token に KINTONE_API_TOKEN_303,KINTONE_API_TOKEN_307 をカンマ区切りで送る

4. この対応が必要な箇所
- scripts/import-master-data.mjs
- scripts/batch-product-cost-lookup.mjs

5. 起きたエラーと原因
- GAIA_LO04
  - 原価コードは存在するが、参照先アプリを読む権限がない場合にも出る
  - 商品マスタAPIトークン単体では原価マスタを読めないため発生
- GAIA_NO01
  - APIトークンにレコード追加/編集権限が不足している場合に発生
- GAIA_IQ27
  - updateKey指定フィールドが重複禁止でない場合に発生
  - 対応として $id 指定更新に変更済み

6. prod運用手順
以下の順で実行する:

npm run build:master
npm run diff:master
npm run import:master:prod:dry
npm run import:master:prod
npm run lookup:product-cost:prod

prod apply時は PROD_APPLY 入力必須。

7. 注意
- 商品マスタ・原価マスタは物理削除しない
- 既存レコードは $id で更新する
- 追加・更新のみ行う
- removed が多い場合は投入前に内容確認する
- APIトークン値はログに出さない

既存の内容は消さず、適切な章に追記してください。
Markdownで簡潔に整理してください。