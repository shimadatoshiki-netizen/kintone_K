# トラブル対応集（kintoneカスタマイズ）

---

# ■ 1. manifest に appId がありません

## エラー

Error: manifest に appId がありません。


## 原因
- manifest に `appId` が未設定

## 対処
```json
{
  "appId": 294,
  "appDir": "294_工事報告"
}


■ 2. 別アプリ（289など）を見に行ってしまう
症状
工事報告なのに 289_見積り を見に行く
resolved.json のパスがおかしい
原因
スクリプトが固定パスになっている
または manifest の appDir が違う
対処
appDir を実フォルダ名と一致させる


■ 3. resolved.json が見つからない
エラー
ファイルが見つかりません: customize.after-xxx.resolved.json
原因
prepare が失敗している
target 名が違う
対処
prepare を先に実行
target を確認


■ 4. preview customize 更新失敗
エラー
preview customize 更新失敗
原因
認証ミス
appId 間違い
対処
.env.dev を確認
appId を確認


■ 5. deploy が失敗
エラー
deploy 失敗
原因
権限不足
kintone側の状態
対処
管理権限確認
アプリ状態確認


■ 6. JSが二重に動く
症状
同じ処理が2回走る
原因
旧JSが削除されていない
対処
manifest の removeDesktopJsByName を確認


■ 7. イベントが動かない
原因
イベント名ミス
IIFE内に入っていない
対処
console.logで確認
event名チェック


■ 8. main統合後に壊れる
原因
イベント競合
record.set 上書き
対処
console確認
該当ロジックを一時コメントアウト


■ 9. record.setで値が消える
原因
他の処理で上書き
対処
どこで上書きされているか確認


■ 10. PowerShellパスエラー
原因
相対パスが違う
正しい実行例
node scripts/prepare-customize-replacement.mjs dev 294_工事報告/manifests/list-only.replace.dev.json


■ 11. IIFE二重問題
症状
動かない / エラー
原因
(function(){
  (function(){
  })();
})();
対処

👉 外側を追加しない

■ 12. ファイルアップロード失敗
原因
パス違い
ファイル未存在
対処
src 配下を確認


■ まとめ

トラブル時はこの順で確認

manifest
パス
prepare成功してるか
apply
consoleエラー

---

# ■ これの使い方（超重要）

トラブル出たら👇

👉 このファイルをまず見る  
👉 当てはまらなければ追加する  

---

# ■ 今後の運用

新しいエラー出たら👇

👉 ここに1行でもいいから追記  

---