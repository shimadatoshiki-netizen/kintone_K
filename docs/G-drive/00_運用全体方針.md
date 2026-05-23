# kintone開発運用_全体方針

## 目的

本プロジェクトでは、kintoneカスタマイズ・マスタ管理・CSV投入・運用保守を継続的に行う。

現在は以下を重視して運用する。

- 開発速度
- 安全性
- 再現性
- AI（Cursor / ChatGPT）との相性
- 将来的な自動化への拡張性

---

# 現在の開発構成

## 基本構成

- Cursor
- Git
- Node.js scripts
- cli-kintone
- manifest駆動運用

---

# 基本方針

## src を正本とする

カスタマイズコードは `src` を正本として管理する。

raw は取得時点のバックアップとして保持する。

```txt
customize/apps/dev/XXX_アプリ/src
customize/apps/prod/XXX_アプリ/src
```

---

## manifest駆動で反映する

kintoneへの反映は manifest を経由して行う。

直接kintone上でのJS編集は極力行わない。

---

## dev → prod の順で反映する

原則として以下の流れで作業する。

```txt
修正
↓
dev反映
↓
確認
↓
prod反映
```

prod直接修正は緊急時のみとする。

---

# Google Drive の役割

Google Drive は以下用途で利用する。

- CSV原本保管
- 投入CSV共有
- 手順書
- バックアップ
- 作業履歴

Google Drive を Cursor の直接作業フォルダにはしない。

---

# ローカル環境の役割

ローカル workspace は以下用途で利用する。

- Cursor編集
- npm実行
- Git管理
- deploy
- CSV加工
- scripts実行

---

# CSV運用方針

CSVは以下の流れで管理する。

```txt
raw
↓
normalized
↓
imports
↓
kintone投入
↓
archive
```

---

## raw

原本データ。

顧客大臣等から取得したCSVを保持する。

raw は編集禁止とする。

---

## normalized

加工用中間データ。

列整理・表記揺れ修正などを行う。

---

## imports

kintone投入専用CSV。

dev / prod を分離する。

---

# Git運用

コードはGitで管理する。

node_modules はGit管理しない。

---

# 現時点で重視すること

現在は以下を優先する。

- 最短で運用を安定化
- AIが理解しやすい構成
- 属人化軽減
- 後から整理しやすい構造

完全自動化は現時点では優先しない。

---

# 今後整理予定の内容

- npm run コマンド統一
- deploy自動化
- CSV自動変換
- app情報自動同期
- AI補助運用
- 設計ドキュメント整理