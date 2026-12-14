
接続と反映の引継ぎ: `docs/handover.md`（`.env.dev` / `.env.prod`。パスワードと API トークンの値は書かない）

■ 1. Git保存
git status
git add .
git commit -m "アプリ名: list/detail/main統合"


■ 2. 反映

汎用（中身は prepare → apply を順実行）:
node scripts/deploy-customize.mjs --env=dev --app=294 --list
node scripts/deploy-customize.mjs --env=dev --app=294 --targets=main-only
npm run deploy:294:dev

/全体
npm run deploy:all:dev

npm run deploy:all:prod


/各アプリ（dev_開発環境）
npm run deploy:289:dev

npm run deploy:290:dev

npm run deploy:294:dev

npm run deploy:295:dev

npm run deploy:296:dev

npm run deploy:300:dev

npm run deploy:307:dev

npm run deploy:303:dev

npm run deploy:318:dev

npm run deploy:328:dev


/各アプリ（prod_本番環境）
npm run deploy:91:prod

npm run deploy:95:prod

npm run deploy:96:prod

npm run deploy:97:prod

npm run deploy:123:prod

npm run deploy:141:prod

npm run deploy:212:prod

npm run deploy:86:prod

npm run deploy:214:prod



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


■アプリ構成出力 
① dev
npm run export:dev

 ② prod
npm run export:prod


■ フォーム定義（商品マスタ dev→本番 86）
npm run sync:form:prod:303-to-86
※ `apps/dev/303_商品マスタ` を正とし、本番アプリ 86 に反映。詳細は customize/apps/dev/303_商品マスタ/NOTES.md

■ フォーム API が CB_IL02 のときの切り分け（本番・app 86）
npm run diagnose:form:prod:86


■ レコード更新
npm run batch:update:289:dev:dry
npm run batch:update:289:dev:one
npm run batch:update:289:dev

npm run batch:update:289:prod:dry
npm run batch:update:289:prod:one
npm run batch:update:289:prod

■ 原価マスタ・商品マスタ（genka_lookup_name / genka_lookup_name_inT 一括）
※ dev: 原価 307・商品 303 / prod: 原価 212・商品 86（スクリプトが env ごとに切替）

■ DEV（参考）
npm run batch:genka-lookup:dev:dry
npm run batch:genka-lookup:dev
npm run batch:product-cost-lookup:dev:dry
npm run batch:product-cost-lookup:dev

■ PROD（本番）
npm run batch:genka-lookup:prod:dry
npm run batch:genka-lookup:prod
npm run batch:product-cost-lookup:prod:dry
npm run batch:product-cost-lookup:prod

認証: `.env.prod` に `KINTONE_USERNAME` + `KINTONE_PASSWORD`、または各アプリ用の `KINTONE_API_TOKEN_212`・`KINTONE_API_TOKEN_86`（数字はアプリ ID）。
順序の目安: まず原価マスタ（ルックアップ先文字列）→ 商品マスタ（サブテーブル各行）。どちらも先に `--dry-run` で件数・サンプルを確認。

■ カルテ一括生成（dev: 294 → 328 / prod: 97 → 214）
npm run sync:karte:328:dev:dry
npm run sync:karte:328:dev

npm run sync:karte:214:prod:dry
npm run sync:karte:214:prod

認証:
- `.env.dev`: `KINTONE_API_TOKEN_294` + `KINTONE_API_TOKEN_328`
- `.env.prod`: `KINTONE_API_TOKEN_97` + `KINTONE_API_TOKEN_214`
（または `KINTONE_USERNAME` / `KINTONE_PASSWORD`）

詳細: `docs/karte-bulk-sync.md` / `docs/karte-modal-214.md`

■ prod カルテ214 反映（推奨順）
npm run deploy:97:prod
npm run deploy:123:prod
npm run deploy:214:prod

# レコード投入（customize 反映後に必要。初回は 214 が空のため一覧が空に見える）
npm run sync:karte:214:prod:dry
npm run sync:karte:214:prod

本番反映記録: `docs/karte-modal-214.md`

