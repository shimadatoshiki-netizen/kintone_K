# 商品マスタ（dev 303）

- **正（ソース・オブ・トゥルー）**: `apps/dev/303_商品マスタ/` の `fields.json`・`layout.json`（ルックアップ先アプリ ID は開発では原価マスタ **307**）。
- 本番 **`prod` アプリ ID 86** のフォームも、上記 dev の構成に揃える。**ルックアップだけ**本番では原価マスタ **212** を指すようにする（スクリプトが自動置換）。
- `src/pc-main.js` は共通カスタムのプレースホルダ。一覧・詳細も `pc-list.js` / `pc-detail.js` を置ける。

## 本番フォームを dev 303 に合わせる（API で反映）

`.env.prod` を使い、workspace 直下で実行する。

```bash
npm run sync:form:prod:303-to-86
```

内容は `scripts/sync-form-preview-deploy.mjs` と同じ。ルックアップ `relatedApp.app` を **307 → 212** に書き換えたうえで、プレビューに載せてデプロイする。

ドライ確認（ファイル読みのみ・通信なし）:

```bash
node scripts/sync-form-preview-deploy.mjs prod 86 apps/dev/303_商品マスタ --dry-run
```

失敗するとき（`CB_IL02` が続くときの典型）:

1. **`KINTONE_BASE_URL` が長すぎる（よくある原因）**  
   ブラウザで「アプリの一覧 URL」ごとコピーすると `https://◯◯.cybozu.com/k/86` のようになる。これをそのまま `.env` に入れると REST のパスが **`…com/k/86/k/v1/...`** と壊れ、`CB_IL02` になる。`.env.prod` は **`https://◯◯.cybozu.com` までだけ**とする（公式の GET サンプルもドメイン直下）。現在の同期スクリプトはホストだけに **自動正規化**し、変わったときは `[normalize]` を表示する。
2. **GET のヘッダ**  
   旧版で GET に `Content-Type: application/json` が付くと IL02 になる。同期は **axios＋export と同じヘッダ**に修正済み。
3. **ゲストスペース**  
   アプリがゲスト向けの場合は REST のパスが `/k/guest/スペースID/v1/...` になる。切り分け: `npm run diagnose:form:prod:86`。ゲストなら `sync-form-preview-deploy.mjs` に **`--guest-space スペースID`** を付ける。
4. **認証**  
   ユーザー名は **ログイン名**（表示名ではない）。**REST API の利用が組織で無効**だとブラウザは開けるが API は `CB_IL02` 等になることがある（管理者に「REST API を利用する」の有効化を確認）。
5. 一度 **本番でアプリ設定を開いてから**再試行。

### `GAIA_FC01` … 指定されたフィールド（例: `原価内訳_T`）が見つかりません

- **PUT だけでは「無いコード」は作成できません。** 本番 86 が dev 303 より古く、サブテーブル等が **アプリ側に追加されていなかった**とき、PUT が失敗することがありました。
- **`sync-form-preview-deploy.mjs` は修正案済み**：プレビュー上に無いコードは **POST で追加してから PUT** します。
- `npm run sync:form:prod:303-to-86` を**もう一度**実行してください。

### `GAIA_FN11` … レイアウトを指定していません（例: `大分類`, `ドロップダウン_1`）

- **PUT では dev に無いコードを消せません**。本番にだけ残っているフィールドがあると、開発の `layout.json` に載っていなくてレイアウト検証エラーになります。
- **同期スクリプト**：`PUT fields` のあとプレビュー上のフィールド一覧を取り、`layout.json` に含まれないトップレベル項目に末尾 **ROW を自動追加**します（グループ／参照テーブル／サブテーブル丸ごとは手動になるため警告を出します）。

**反映後は本番で一覧・入力を一度確認すること。**

反映後におすすめ: `npm run export:prod` で `apps/prod/86_*` が dev に近い形になっているか確認。

## JS の反映（メインのみ登録済み）

```bash
npm run deploy:303:dev
```

本番:

```bash
npm run deploy:86:prod
```

本番に既存の別名 JS がある場合は `manifests/main-only.replace.prod.json` の `removeDesktopJsByName` に追記する。
