# dev / prod 運用ルール

## 目的

本プロジェクトでは、安全にkintoneカスタマイズを運用するため、dev環境とprod環境を分離して管理する。

---

# 基本方針

原則として以下順で作業する。

```txt
修正
↓
dev反映
↓
動作確認
↓
prod反映
```

prod直接修正は緊急時のみとする。

---

# dev 環境

## 役割

検証・開発用環境。

以下を行う。

- カスタマイズ検証
- UI確認
- CSV投入確認
- フィールド追加確認
- AI修正確認

---

# prod 環境

## 役割

本番運用環境。

実運用データを扱う。

---

# appId の違い

dev / prod で appId が異なるため注意する。

例：

| 役割 | dev | prod |
|---|---|---|
| 見積り | 289 | 141 |
| 商品マスタ | 303 | 86 |
| 原価マスタ | 307 | 212 |
| 顧客情報 | 295 | 96 |

---

# フォルダ構成

```txt
customize/apps/
├─dev/
└─prod/
```

---

# src を正本とする

カスタマイズコードは src を正本として管理する。

```txt
customize/apps/dev/XXX_アプリ/src
customize/apps/prod/XXX_アプリ/src
```

---

# raw の扱い

raw は取得時点バックアップとして保持する。

raw は直接編集しない。

---

# manifest 運用

kintone反映は manifest を経由して行う。

---

# deploy 基本フロー

```txt
src修正
↓
manifest確認
↓
prepare
↓
apply
↓
dev確認
↓
prod反映
```

---

# prod反映時ルール

prod反映前は以下を確認する。

- appId確認
- manifest確認
- remove対象確認
- backup取得
- current CSV確認

---

# rollback 方針

問題発生時は以下を利用する。

- raw backup
- archive
- Git履歴
- export diff

---

# Google Drive の役割

Google Drive は以下用途で利用する。

- 手順共有
- archive保管
- current共有
- 作業履歴
- CSV共有

Google Drive を直接 deploy workspace にはしない。

---

# 現時点で重視すること

現在は以下を優先する。

- 安全性
- 再現性
- AI修正しやすさ
- 最短運用

完全自動化は現時点では優先しない。

---

# 今後整理予定

- npm run 統一
- deploy半自動化
- app定義同期
- manifest共通化
- rollback簡略化
- AI補助deploy