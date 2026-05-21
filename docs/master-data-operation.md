■ 更新手順
npm run build:master
npm run diff:master
npm run import:master:dev:dry
npm run import:master:dev
npm run lookup:product-cost:dev

■ rollback
current/archive を使う

■ 注意
- 商品マスタは物理削除しない
- 商品コードを更新キーにする
- diffでremoved大量時は停止
- prod直apply禁止