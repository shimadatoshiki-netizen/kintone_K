// appId: 19
// appName: 03_商品マスタアプリ

const SEARCH_FIELDS = [
  'レコード番号',
  '更新者',
  '作成者',
  '文字列__1行_',
  'ステータス',
  'ドロップダウン',
  '文字列__1行__0',
  '数値_0',
  '更新日時',
  '文字列__複数行__1',
  'ドロップダウン_0',
  '数値',
  '作成日時',
];

const SEARCH_FIELD_DETAILS = [
  { code: 'レコード番号', label: 'レコード番号', type: 'RECORD_NUMBER', kind: '文字列' },
  { code: '更新者', label: '更新者', type: 'MODIFIER', kind: 'ユーザー' },
  { code: '作成者', label: '作成者', type: 'CREATOR', kind: 'ユーザー' },
  { code: '文字列__1行_', label: '商品コード', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'ステータス', label: 'ステータス', type: 'STATUS', kind: '状態' },
  { code: 'ドロップダウン', label: '単位', type: 'DROP_DOWN', kind: '文字列' },
  { code: '文字列__1行__0', label: '商品名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '数値_0', label: '原価', type: 'NUMBER', kind: '文字列' },
  { code: '更新日時', label: '更新日時', type: 'UPDATED_TIME', kind: '日付' },
  { code: '文字列__複数行__1', label: '備考', type: 'MULTI_LINE_TEXT', kind: '文字列' },
  { code: 'ドロップダウン_0', label: '分類', type: 'DROP_DOWN', kind: '文字列' },
  { code: '数値', label: '単価', type: 'NUMBER', kind: '文字列' },
  { code: '作成日時', label: '作成日時', type: 'CREATED_TIME', kind: '日付' },
];
