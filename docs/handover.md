# kintone 接続・コード反映の引継ぎ

開発と本番は別の cybozu 環境。JS のアップロードとアプリのデプロイは、ワークスペース直下の `.env.dev` / `.env.prod` に入っている **ログインユーザーとパスワード** で動く。API トークンはレコードの一括更新用で、カスタマイズ反映には使わない。

パスワードと API トークンの値はこの文書に書かない。実値は各 `.env` ファイルにある。

## ファイルの置き場所

| ファイル | 役割 |
|---|---|
| `c:\Users\User\kintone-workspace\.env.dev` | 開発環境の接続情報 |
| `c:\Users\User\kintone-workspace\.env.prod` | 本番環境の接続情報 |

`.gitignore` が `.env` と `.env.*` を除外している。Git の clone だけでは認証情報は渡らない。引継ぎではこの2ファイルを、パスワード管理ツールか暗号化された受け渡しで別途渡す。チャット、Git、共有ドキュメントには置かない。

## いま繋がっている設定

| | 開発 | 本番 |
|---|---|---|
| 環境ファイル | `.env.dev` | `.env.prod` |
| ドメイン (`KINTONE_BASE_URL`) | `https://1pp21spr8qng.cybozu.com` | `https://1ths5hxscp8g.cybozu.com` |
| ログイン名 (`KINTONE_USERNAME`) | `uroko_shimada` | `shimada` |
| パスワード | `KINTONE_PASSWORD` | `KINTONE_PASSWORD` |
| 認証ヘッダ | `X-Cybozu-Authorization`（ユーザー名:パスワードの Base64） | 同じ |
| ゲストスペース | 未設定（通常スペース） | 未設定 |

`KINTONE_BASE_URL` はドメインまで。`https://….cybozu.com/k/86` のようにアプリの URL を入れると、API のパスが壊れて `CB_IL02` になる。

反映スクリプト（`scripts/prepare-customize-replacement.mjs` と `scripts/apply-customize-replacement.mjs`）が呼ぶ API:

1. 現在のカスタマイズを取得する（`GET /k/v1/preview/app/customize.json`）
2. `src` の JS をアップロードする（`POST /k/v1/file.json`）
3. プレビューへ書き戻す（`PUT /k/v1/preview/app/customize.json`）
4. アプリをデプロイする（`POST /k/v1/preview/app/deploy.json`）

この一連の処理には、対象アプリの **アプリ管理権限** が必要。API トークンでは代わりにならない。

## API トークン（一括更新用）

キー名は `KINTONE_API_TOKEN_<アプリID>`。実値が入っているアプリと、プレースホルダ（`xxxx`）のままのアプリは次のとおり。

### 開発（`.env.dev`）

実値あり: 見積 289、顧客 295、工事報告 294、カルテ 328。

プレースホルダ: 290、296、300。これらはトークンを使う一括更新は動かない。カスタマイズ反映はパスワード認証なので、アプリ管理権限があれば反映できる。

アプリ ID のエイリアス:

| キー | 値 |
|---|---|
| `KINTONE_APP_ID_ESTIMATE` | 289 |
| `KINTONE_APP_ID_CUSTOMER` | 295 |
| `KINTONE_APP_ID_GENKA_MASTER` | 307 |
| `KINTONE_APP_ID_PRODUCT_MASTER` | 303 |

### 本番（`.env.prod`）

実値あり: 見積 141、顧客 96、商品 86、原価 212、工事報告 97、123、カルテ 214。

アプリ ID のエイリアス:

| キー | 値 |
|---|---|
| `KINTONE_APP_ID_ESTIMATE` | 141 |
| `KINTONE_APP_ID_CUSTOMER` | 96 |
| `KINTONE_APP_ID_GENKA_MASTER` | 212 |
| `KINTONE_APP_ID_PRODUCT_MASTER` | 86 |
| `KINTONE_APP_ID_karte_test` | 214 |

## 引継ぎ先 PC のセットアップ

1. Node.js を入れる。
2. ワークスペースを置く（Git clone、またはフォルダコピー）。
3. `.env.dev` と `.env.prod` をワークスペース直下に置く。
4. 依存関係を入れる。PowerShell では、今開いているウィンドウだけ `npm` の実行を許可する。

```powershell
cd C:\Users\User\kintone-workspace
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
npm install
```

5. cybozu の管理画面で、各ログインユーザーが対象アプリのアプリ管理者であることを確認する。IP 制限やセキュアアクセス（クライアント証明書）が有効なら、新しい PC とネットワークも許可対象に含める。このリポジトリ側には、その設定は入っていない。

## 接続確認

カスタマイズは書き換えない。`records.json` とフォーム取得が OK なら、パスワード認証は通っている。

```powershell
node scripts/diagnose-kintone-form-access.mjs dev 295
node scripts/diagnose-kintone-form-access.mjs prod 141
```

## 開発への反映

対象フォルダは `customize/apps/dev/<アプリID>_<名前>/`。コマンドは `package.json` の `deploy:<アプリID>:dev`。中身は `scripts/deploy-customize.mjs --env=dev` で、manifest ごとに prepare → apply を順に実行する。

代表的な対応:

| アプリ | 開発 ID | コマンド |
|---|---|---|
| 見積（現行） | 352 | `npm run deploy:352:dev` |
| 見積（旧） | 289 | `npm run deploy:289:dev` |
| 顧客（現行） | 351 | `npm run deploy:351:dev` |
| 顧客（旧） | 295 | `npm run deploy:295:dev` |
| 商品マスタ | 303 | `npm run deploy:303:dev` |
| 原価マスタ | 307 | `npm run deploy:307:dev` |
| 工事報告 | 294 | `npm run deploy:294:dev` |
| 現地調査 | 346 / 347 | `npm run deploy:346:dev` / `npm run deploy:347:dev` |
| 連絡帳 | 350 | `npm run deploy:350:dev` |

実行前に対象 manifest だけ確認する場合:

```powershell
node scripts/deploy-customize.mjs --env=dev --app=352 --list
```

成功ログは `Uploading...` → `preview customize 更新完了` → `status: SUCCESS`。

## 本番への反映

対象フォルダは `customize/apps/prod/<アプリID>_<名前>/`。開発で確認してから、同じ内容の prod 用 manifest を反映する。

| アプリ | 本番 ID | コマンド |
|---|---|---|
| 見積 | 141 | `npm run deploy:141:prod` |
| 顧客 | 96 | `npm run deploy:96:prod` |
| 商品マスタ | 86 | `npm run deploy:86:prod` |
| 原価マスタ | 212 | `npm run deploy:212:prod` |
| 現地調査 | 215 | `npm run deploy:215:prod` |
| カルテ | 214 | `npm run deploy:214:prod` |
| 工事報告 | 97 | `npm run deploy:97:prod` |
| 連絡帳 | 98 | `npm run deploy:98:prod` |

対象確認:

```powershell
node scripts/deploy-customize.mjs --env=prod --app=141 --list
```

フォーム定義の同期（商品マスタ dev 303 → 本番 86）は JS 反映とは別コマンド。

```powershell
npm run sync:form:prod:303-to-86
```

コマンド一覧は `docs/command.md`、運用の流れは `docs/operations.md`。
