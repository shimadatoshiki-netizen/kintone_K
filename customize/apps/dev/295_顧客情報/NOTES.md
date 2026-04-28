# 顧客情報（一覧検索 + 登録画面の表示名自動入力）

- `src/pc-list.js` … 一覧の高度検索（元: `kintone 顧客情報_検索R2.js`）。工事報告アプリを参照する検索は、アプリIDで **295→294（dev）／96→97（prod）** を切替。**工事種別**は工事報告の `/k/v1/app/form/fields.json` から選択肢を取得し `<select class="k-select">` で表示（見積一覧と同様）。取得失敗時はテキスト手入力にフォールバック。**工事日／保証期限**は値が無いときプレースホルダ＋フォーカスで日付入力（289 と同様）。
- `src/pc-main.js` … 作成者・更新者表示名の自動・非表示（元: `kintone 顧客情報_検索用自動入力.js`）。

## 反映コマンド（`.env.dev` / `.env.prod`）

開発:

```bash
npm run deploy:295:dev
```

本番:

```bash
npm run deploy:96:prod
```

## マニフェストについて

一覧・入力それぞれ **既存ファイル名を `remove`** したうえで **`pc-list.js` / `pc-main.js` を追加**します。  
本番だけファイル名が違う場合は `manifests/*.replace.prod.json` の `removeDesktopJsByName` を合わせてください。
