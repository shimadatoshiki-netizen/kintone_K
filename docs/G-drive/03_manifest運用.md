# manifest運用ルール

## 目的

本プロジェクトでは、kintoneカスタマイズを安全かつ再現可能に反映するため、manifest駆動で運用を行う。

---

# 基本方針

kintoneへのJS/CSS反映は manifest を経由して行う。

直接kintone上で編集する運用は極力行わない。

---

# src を正本とする

カスタマイズコードは src を正本とする。

```txt
customize/apps/dev/XXX_アプリ/src
customize/apps/prod/XXX_アプリ/src
```

---

# raw の役割

raw は取得時点バックアップとして保持する。

```txt
raw/
├─desktop_js
├─desktop_css
├─mobile_js
└─mobile_css
```

raw は直接編集しない。

---

# manifest の役割

manifest は以下を管理する。

- remove対象
- add対象
- 反映順
- deploy対象

---

# 基本構成

```txt
customize/apps/dev/289_見積り/
├─manifests/
├─raw/
└─src/
```

---

# manifest の種類

現在主に以下を利用する。

```txt
detail-only.replace.dev.json
list-only.replace.dev.json
main-only.replace.dev.json
print-only.replace.dev.json
```

---

# replace 運用

既存JSを remove し、新規 src を add する。

---

## removeDesktopJsByName

既存kintone登録JS削除。

---

## addDesktopJsFromSrc

src 配下JS追加。

---

# 基本反映フロー

```txt
src修正
↓
manifest確認
↓
prepare
↓
apply
↓
kintone確認
```

---

# prepare の役割

prepare では以下を行う。

- src確認
- path確認
- manifest整形
- deploy用json生成

---

# apply の役割

apply では以下を行う。

- kintone反映
- JS/CSS置換
- deploy実行

---

# deploy ルール

deploy 前は以下を確認する。

- appId
- env
- manifest
- remove対象
- add対象

---

# dev / prod 分離

manifest は dev / prod で分離する。

```txt
manifests/
├─*.dev.json
└─*.prod.json
```

---

# appDir の考え方

appDir は kintone app 単位で管理する。

例：

```txt
289_見積り
303_商品マスタ
307_原価マスタ
```

---

# 命名ルール

manifest名は以下形式を基本とする。

```txt
{画面}-{操作}-{env}.json
```

例：

```txt
detail-only.replace.dev.json
```

---

# rollback 方針

問題発生時は以下を利用する。

- raw
- Git履歴
- backup
- export
- archive

---

# Google Drive の役割

Google Drive は以下用途で利用する。

- 手順共有
- backup保管
- 作業履歴共有

manifest正本はローカル管理とする。

---

# 現時点で重視すること

現在は以下を優先する。

- 最短反映
- 再現性
- AI修正しやすさ
- replace安全性

完全自動deployは現時点では優先しない。

---

# 今後整理予定

- npm run 統一
- deploy共通化
- manifest共通schema
- 自動rollback
- app別template化
- AI補助manifest生成