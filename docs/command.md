
■ 1. Git保存
git status
git add .
git commit -m "アプリ名: list/detail/main統合"


■ 2. 反映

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


/各アプリ（prod_本番環境）
npm run deploy:91:prod

npm run deploy:95:prod

npm run deploy:96:prod

npm run deploy:97:prod

npm run deploy:123:prod

npm run deploy:141:prod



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


■ ① dev
npm run export:dev

■ ② prod
npm run export:prod


■ レコード更新
npm run batch:update:289:dev:dry
npm run batch:update:289:dev:one
npm run batch:update:289:dev

npm run batch:update:289:prod:dry
npm run batch:update:289:prod:one
npm run batch:update:289:prod

npm run batch:product-cost-lookup:dev
npm run batch:product-cost-lookup:prod:dry
 → 問題なければ 
 npm run batch:product-cost-lookup:prod
  の順で実行してください。

