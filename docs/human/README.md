# K社 kintone開発 ドキュメント

このフォルダは local md を正本として管理する。

編集:
- Cursor / local のみ

禁止:
- Google Drive 側直接編集

同期:
- npm run sync:docs

用途:
- Google Drive共有
- NotebookLM source


# 09_Google Drive同期ルール

## 目的

local の `docs/human` を正本とし、Google Drive 側へ同期して NotebookLM の source として利用する。

## 同期先設定

PowerShell を開いたら、同期前に以下を実行する。

```powershell
$env:DOCS_DEST = "H:\共有ドライブ\合同会社urokogumo\01_IT事業\01_案件管理\02_進行中\株式会社unlock\国方防虫化学株式会社\kintone業務改善プロジェクトPJ\K社_kintone開発_data\00_運用ルール・手順書"
Test-Path $env:DOCS_DEST

True ならOK。

同期コマンド
npm run sync:docs
npm run docs:convert
npm run sync:docx
運用ルール
編集は local の docs/human のみ
Google Drive 側は直接編集しない
md が正本
docx / Google Docs は閲覧・NotebookLM用

READMEには短くこれだけ追記でOKです。

```md
## Google Drive同期

詳細は `09_google_drive_sync.md` を参照。

同期前に `DOCS_DEST` をPowerShell環境変数として設定する。