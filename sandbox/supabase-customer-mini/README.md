# Supabase 顧客管理ミニアプリ（sandbox）

Supabase 練習用の最小アプリです。  
本番案件とは切り離した sandbox として使います。

配置先: `sandbox/supabase-customer-mini`

## 最小ファイル構成

- `index.html` : 画面（入力フォームと一覧テーブル）
- `app.js` : Supabase への追加・取得・削除処理
- `README.md` : セットアップ手順と設計メモ

## 1. Supabase テーブル作成 SQL

```sql
-- customers テーブルを作成します
CREATE TABLE public.customers (
  -- 連番の主キー。行を一意に識別するためのIDです
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  -- 顧客名。必須なので NOT NULL
  name TEXT NOT NULL,

  -- 顧客の状態（new / active / inactive など）
  -- 最初は new を既定値にします
  status TEXT NOT NULL DEFAULT 'new',

  -- メモ。未入力を許容するので NULL 可
  memo TEXT,

  -- 作成日時。レコード追加時の時刻を自動で入れます
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

## 2. RLS（最小の練習用設定例）

学習用にまず動かしたい場合は、Supabase SQL Editor で下記を実行します。

```sql
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "allow anon select"
ON public.customers
FOR SELECT
TO anon
USING (true);

CREATE POLICY "allow anon insert"
ON public.customers
FOR INSERT
TO anon
WITH CHECK (true);

CREATE POLICY "allow anon delete"
ON public.customers
FOR DELETE
TO anon
USING (true);
```

> 注意: 上記は sandbox 学習向けです。本番では認証済みユーザー条件などを必ず付けてください。

## 3. 起動手順

1. `sandbox/supabase-customer-mini/index.html` と同じフォルダに `app.js` があることを確認
2. `app.js` の `SUPABASE_URL` と `SUPABASE_ANON_KEY` を自分の値に置換
3. `index.html` をブラウザで開く
4. 顧客名・ステータス・メモを入力して「追加」
5. 一覧が更新されることを確認

## 4. このミニアプリで学べる流れ

- フォーム送信
- Supabase `insert`
- Supabase `select`
- テーブル描画
- Supabase `delete`
