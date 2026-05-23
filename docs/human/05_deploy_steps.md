# deploy手順

## 目的

本プロジェクトでは、kintoneカスタマイズを安全かつ再現可能に反映するため、deploy手順を標準化する。

---

# 基本方針

原則として以下の流れで反映する。

```txt
src修正
↓
manifest確認
↓
prepare
↓
apply
↓
kintone画面確認
↓
必要に応じてprod反映
```

---

# 前提

- カスタマイズコードは `src` を正本とする
- 反映は `manifest` 経由で行う
- dev確認後にprod反映する
- prod直接反映は緊急時のみとする

---

# dev反映手順

## 1. srcを修正

対象アプリの `src` を修正する。

例：

```txt
customize/apps/dev/289_見積り/src/
```

---

## 2. manifestを確認

以下を確認する。

- env が dev か
- appDir が正しいか
- remove対象が正しいか
- add対象が正しいか

---

## 3. prepare 実行

例：

```bash
node scripts/prepare-customize-replacement.mjs dev 289_見積り/manifests/main-only.replace.dev.json
```

---

## 4. apply 実行

例：

```bash
node scripts/apply-customize-replacement.mjs dev 289_見積り/manifests/main-only.replace.dev.json
```

---

## 5. kintone画面確認

以下を確認する。

- JSが反映されているか
- UIが崩れていないか
- 対象機能が動くか
- コンソールエラーが出ていないか

---

# prod反映手順

## 1. devで動作確認済みか確認

prod反映前に dev で確認する。

---

## 2. prod側srcへ反映

devで確認済みの内容を prod側にも反映する。

例：

```txt
customize/apps/prod/141_見積り/src/
```

---

## 3. prod manifest確認

以下を確認する。

- env が prod か
- appId がprod側か
- appDir が正しいか
- remove対象が正しいか
- add対象が正しいか

---

## 4. prod prepare 実行

例：

```bash
node scripts/prepare-customize-replacement.mjs prod 141_見積り/manifests/main-only.replace.prod.json
```

---

## 5. prod apply 実行

例：

```bash
node scripts/apply-customize-replacement.mjs prod 141_見積り/manifests/main-only.replace.prod.json
```

---

## 6. prod画面確認

以下を確認する。

- 対象画面が表示されるか
- 主要操作が動くか
- コンソールエラーが出ていないか
- 見積・マスタ等の重要項目が崩れていないか

---

# npm run を使う場合

既に npm scripts が用意されている場合は、npm run を優先する。

例：

```bash
npm run deploy:289:dev
npm run deploy:141:prod
```

---

# deploy前チェックリスト

## 共通

- [ ] 対象アプリが正しい
- [ ] dev / prod が正しい
- [ ] srcを修正済み
- [ ] manifestを確認済み
- [ ] remove対象を確認済み
- [ ] add対象を確認済み

---

## prod前

- [ ] devで確認済み
- [ ] backup取得済み
- [ ] prod appId確認済み
- [ ] prod manifest確認済み
- [ ] 影響範囲を確認済み

---

# よくあるエラー

## appDir が見つかりません

原因例：

- appDir名が違う
- dev/prodのフォルダが違う
- manifest内のパスが違う
- コマンドのアプリ名が違う

確認箇所：

```txt
customize/apps/{env}/{appDir}/
```

---

## remove対象が見つからない

原因例：

- kintone上のJSファイル名が変わっている
- 既に削除済み
- dev/prodで登録名が違う

---

## 反映されたが画面が変わらない

原因例：

- キャッシュ
- 対象画面違い
- manifest違い
- srcではなく別ファイルを編集している
- prodではなくdevを見ている

---

# rollback 方針

問題発生時は以下を利用する。

- Git履歴
- raw backup
- customize backup
- archive
- kintone上の旧JS

---

# Google Drive の役割

Google Driveには以下を保管する。

- deploy前後の作業ログ
- 重要変更時のbackup
- 手順書
- クライアント説明用資料

---

# 現時点で重視すること

現在は以下を優先する。

- 早く安全に反映する
- 手順を迷わない状態にする
- dev/prodミスを防ぐ
- AIに説明しやすい形にする

---

# 今後整理予定

- npm run統一
- deployコマンド簡略化
- prod前自動チェック
- backup自動取得
- rollback手順の明文化