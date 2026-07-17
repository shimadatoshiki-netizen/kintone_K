# 214 カルテモーダル実装まとめ（prod）

対象: **prod アプリ 214「カルテ」**  
元: **dev 328「カルテ_サドルテスト」** からの移植

**本番反映完了日: 2026-07-17**  
最終更新: **2026-07-18**

機能仕様の詳細は dev 側 [`karte-modal-328.md`](./karte-modal-328.md) を正とする（粗利・受注金額・karteTarget など）。

---

## 1. アプリ対応表

| 役割 | dev | prod |
|------|-----|------|
| カルテ | 328 | **214** |
| 工事報告 | 294 | **97** |
| 点検・アフター | 290 | **123** |
| 見積 | 289 | **141** |

---

## 2. 本番反映で実施したこと

### 2.1 customize 反映（初回 2026-07-17）

次の順で deploy 済み。

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
npm run deploy:97:prod
npm run deploy:123:prod
npm run deploy:214:prod
```

| アプリ | 内容 | 結果 |
|--------|------|------|
| **97** 工事報告 | detail に karte-jump JS/CSS 追加 | SUCCESS |
| **123** 点検・アフター | detail に karte-jump JS/CSS 追加 | SUCCESS |
| **214** カルテ | list-modal（一覧検索 + モーダル）5ファイル | SUCCESS |

214 本番 customize:

- JS: `pc-list.js` / `pc-detail.js` / `pc-list-modal.js`
- CSS: `pc-detail.css` / `pc-list-modal.css`
- scope: `ALL`

### 2.2 レコード一括生成（97 → 214）

```powershell
npm run sync:karte:214:prod:dry
npm run sync:karte:214:prod   # PROD_APPLY 入力
```

dry-run 時点の集計（初回）:

| 項目 | 件数 |
|------|------|
| 97 総件数 | 469 |
| 有効工事ID | 469 |
| スキップ | 0 |
| 214 既存（apply 前） | 0 |
| 新規作成予定 | 469 |
| 更新予定 | 0 |

apply 完了後、214 に工事報告と対応するカルテレコードが整備された状態。

### 2.3 ハマりどころ（運用メモ）

1. **「214が反映されない」に見えた主因**  
   customize は載っていたが、**レコードが 0 件**だったため一覧が空に見えた。  
   → `sync:karte:214:prod` で投入が必要。

2. **トークン確認コマンド**  
   `dotenv.config()` だけだと `.env` を読む。prod 確認は次を使う。

   ```powershell
   node -e "require('dotenv').config({path:'.env.prod', quiet:true}); console.log({has97:!!process.env.KINTONE_API_TOKEN_97, has214:!!process.env.KINTONE_API_TOKEN_214})"
   ```

3. **PowerShell の npm 実行ポリシー**  
   必要なら先に:

   ```powershell
   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
   ```

4. **認証**  
   - customize deploy: `.env.prod` の `KINTONE_USERNAME` / `KINTONE_PASSWORD`
   - 一括生成: `KINTONE_API_TOKEN_97` + `KINTONE_API_TOKEN_214`（または Basic 認証）

---

## 3. ファイル構成

```
customize/apps/prod/214_カルテ/
├── manifests/
│   └── list-modal.replace.prod.json
└── src/
    ├── pc-list.js          # RELATED_APP_ID = 97
    ├── pc-detail.js        # HTML生成（KarteDetailRenderer）
    ├── pc-list-modal.js    # モーダル / 97・123・141 連携
    ├── pc-detail.css
    └── pc-list-modal.css
```

関連（karte-jump）:

| アプリ | パス |
|--------|------|
| 97 工事報告 | `customize/apps/prod/97_工事報告/src/pc-detail.js` + `pc-detail-karte-jump.css` |
| 141 見積 | `customize/apps/prod/141_見積り/src/pc-detail.js` + `pc-detail.css`（`.karte-jump-highlight`） |
| 123 点検 | `customize/apps/prod/123_点検・アフター/src/pc-detail.js` |

---

## 4. 再反映コマンド

```powershell
npm run deploy:214:prod
npm run deploy:97:prod    # karte-jump / 粗利スクロール先変更時
npm run deploy:141:prod   # 受注金額スクロール変更時
npm run deploy:123:prod   # 点検スクロール変更時
```

反映後は `/k/214/` で **Ctrl+F5**。

コンソール確認:

```js
window.__karteDetailVersion
// 例: karte-detail-prod214-workreport-gross-2026-07-17-v4

window.__karteListModalVersion
// 例: karte-list-modal-prod214-workreport-gross-2026-07-17-v7
```

97 / 141 / 123 詳細では:

```js
window.__karteJumpVersion
// 97:  karte-jump-97-2026-07-17-v2
// 141: karte-jump-141-2026-07-17-v1
// 123: karte-jump-123-2026-07-17-v1
```

---

## 5. リンク仕様

| 種別 | 遷移先 |
|------|--------|
| 工事報告系アイコン | `/k/97/show#record={id}&karteTarget={キー}` |
| 点検状況 | `/k/123/show#record={id}&karteTarget=inspection` |
| 受注金額 | `/k/141/show#record={id}&karteTarget=orderAmount` |

### karteTarget → スクロール先（prod）

| karteTarget | アプリ | フィールド |
|-------------|--------|------------|
| `orderAmount` | **141** | `見積項目_T` |
| `grossProfit` | **97** | `計算_32`（粗利益） |
| `introductionFee` | 97 | `数値_28` |
| その他工事報告系 | 97 | 328 と同じマップ（[`karte-modal-328.md`](./karte-modal-328.md) 参照） |
| `inspection` | 123 | `点検完了日` |

受注金額ブロックは **141** の `見積項目_T` 明細＋お値引き/調整金/合計/消費税/税込み金額を表示。

粗利ブロックは **97** の実績 `_T2` 経費＋`計算_25` / `計算_32` / `計算_33`。未入力は `0` / `0%`。

---

## 6. 一括生成（97 → 214）の再実行

```powershell
npm run sync:karte:214:prod:dry
npm run sync:karte:214:prod
```

- 認証: `.env.prod` の `KINTONE_API_TOKEN_97` + `KINTONE_API_TOKEN_214`
- `--apply` 時は `PROD_APPLY` 入力が必要
- 詳細: [`docs/karte-bulk-sync.md`](./karte-bulk-sync.md)

同期フィールド（空値は上書きしない）:

| 214 | 97 |
|-----|-----|
| `工事ID` | `工事ID` |
| `顧客名` | `顧客名` |
| `フリガナ` | `フリガナ` |
| `郵便番号` | `文字列__1行__7` |
| `住所` | `文字列__複数行__0` |
| `電話番号` | `電話番号` |

`備考欄` / `顧客ID` は同期対象外。

---

## 7. 動作確認チェックリスト

- [x] `deploy:97` / `deploy:123` / `deploy:214` SUCCESS（初回）
- [x] 214 本番 customize に JS/CSS 5ファイルが載っている
- [x] `sync:karte:214:prod` でレコード投入完了
- [x] 受注金額・粗利の本実装を 214 に反映（2026-07-17〜18）
- [x] 97: `grossProfit` → `計算_32` / 141: `orderAmount` → `見積項目_T`
- [x] 粗利未入力行の `0` 表示を 214 に反映（2026-07-18）
- [ ] `/k/214/` Ctrl+F5 後、一覧にレコード表示
- [ ] 詳細アイコン → カルテモーダル表示
- [ ] 請求先アイコン → 97 で対象フィールドへスクロール＋ハイライト
- [ ] 受注金額アイコン → 141 で `見積項目_T` へスクロール
- [ ] 粗利アイコン → 97 で `計算_32` へスクロール
- [ ] 点検状況アイコン → 123 で `点検完了日` へ移動
- [ ] `window.__karteListModalVersion` が prod214 版であること

---

## 8. 変更履歴（要約）

| 日付 | 内容 |
|------|------|
| 2026-07-17 | 328 → 214 移植。97/123 karte-jump。一括生成 469 件 |
| 2026-07-17 | 受注金額（141）・粗利（97 `_T2`）本実装。`grossProfit`→`計算_32`、141 に `orderAmount` jump |
| 2026-07-18 | 粗利各行の未入力を `0` / `0%` 表示に統一 |

---

## 9. 関連ドキュメント

- コマンド一覧: [`docs/command.md`](./command.md)
- 一括生成: [`docs/karte-bulk-sync.md`](./karte-bulk-sync.md)
- dev 328（機能仕様の正）: [`docs/karte-modal-328.md`](./karte-modal-328.md)
