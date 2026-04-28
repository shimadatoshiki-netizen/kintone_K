# 商品マスタ（prod 86）

- **フォーム定義**: `apps/dev/303_商品マスタ` の `fields.json` / `layout.json` が正。**本番への反映コマンド**はリポジトリ直下で `npm run sync:form:prod:303-to-86`（`scripts/sync-form-preview-deploy.mjs`）。ルックアップは **原価 212** に自動書き換え。
- **カスタム JS**: `src/` は dev 303 と同じプレースホルダ。

```bash
npm run sync:form:prod:303-to-86
npm run deploy:86:prod
```
