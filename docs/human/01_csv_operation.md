# CSV運用ルール

## 目的

本プロジェクトでは、kintoneへ投入するCSV・マスタデータを安全かつ再現可能に管理するため、MASTER-DATA 配下で一元管理を行う。

---

# 基本構成

```txt
MASTER-DATA/
├─archive/
├─current/
├─export/
├─mappings/
├─raw/
└─scripts/
```

---

# 各フォルダ役割

## raw

原本データ保管領域。

以下を保持する。

- 顧客大臣 export
- 元CSV
- 元Excel変換CSV
- 外部提供データ
※googleドライブに外部から提供された原本（生データ）をlocalのrowにコピーする

---

## ルール

- raw は編集禁止
- 原本をそのまま保持
- 日付付きで保存する

例：

```txt
2026-05-23_顧客大臣_export.csv
```

---

# current

現在使用中の最新データ管理領域。

最新の normalized 相当データや、現在の投入対象CSVを管理する。

current は「現在kintoneへ投入する正本」を扱う。

---

# export

kintone export 管理領域。

現在のkintoneデータ比較・確認用途。

---

## diff

差分確認用途。

export同士比較や投入前確認に利用する。

---

# mappings

CSV列とkintoneフィールドコード対応管理。

---

## 例

```json
{
  "商品コード": "商品コード",
  "商品名": "商品名",
  "単価": "単価"
}
```

---

# scripts

CSV加工・変換・検証用 scripts 管理領域。

例：

```txt
scripts/
├─normalize
├─build-import
├─validate
└─diff
```

---

# archive

過去実行履歴保管。

---

## archive構造

```txt
archive/
└─2026-05-22_161453/
   ├─export/
   └─raw/
```

---

## 役割

以下をスナップショット保存する。

- export時点
- import前状態
- raw時点
- diff確認状態

---

## ルール

- rollback可能状態を維持
- 削除は極力行わない
- 実行単位で timestamp 管理

---

# CSV運用フロー

```txt
raw
↓
current
↓
export比較
↓
diff確認
↓
kintone投入
↓
archive保存
```

---

# Google Drive 運用

Google Drive は以下用途で利用する。

- raw原本共有
- archive保管
- current共有
- 作業履歴共有
- 手順書共有

Google Drive を Cursor の直接作業フォルダにはしない。

---

# ローカル運用

ローカル workspace では以下を行う。

- CSV加工
- scripts実行
- validation
- import前確認
- diff確認

---

# 現時点の主対象

現在主に対象とするデータ：

- 商品マスタ
- 原価マスタ
- 顧客大臣関連
- 見積関連CSV

---

# 今後整理予定

- import自動化
- validation自動化
- schema管理
- CSV差分自動比較
- app別mapping整理
- scripts共通化