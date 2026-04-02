// appId: 8
// appName: 02_電話メモアプリ

const SEARCH_FIELDS = [
  'レコード番号',
  '更新者',
  '作成者',
  'ステータス',
  'ドロップダウン',
  '文字列__1行__0',
  'ユーザー選択',
  '文字列__1行__1',
  '更新日時',
  '文字列__複数行__0',
  '文字列__1行__2',
  'ドロップダウン_1',
  'ドロップダウン_0',
  '文字列__複数行_',
  '数値',
  'ドロップダウン_2',
  '作成日時',
  '日時_0',
];

const SEARCH_FIELD_DETAILS = [
  { code: 'レコード番号', label: 'レコード番号', type: 'RECORD_NUMBER', kind: '文字列' },
  { code: '更新者', label: '更新者', type: 'MODIFIER', kind: 'ユーザー' },
  { code: '作成者', label: '作成者', type: 'CREATOR', kind: 'ユーザー' },
  { code: 'ステータス', label: 'ステータス', type: 'STATUS', kind: '状態' },
  { code: 'ドロップダウン', label: '工事(契約)区分', type: 'DROP_DOWN', kind: '文字列' },
  { code: '文字列__1行__0', label: '電話番号', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'ユーザー選択', label: '担当者', type: 'USER_SELECT', kind: 'ユーザー' },
  { code: '文字列__1行__1', label: '受付者氏名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '更新日時', label: '更新日時', type: 'UPDATED_TIME', kind: '日付' },
  { code: '文字列__複数行__0', label: '通話内容/対応内容', type: 'MULTI_LINE_TEXT', kind: '文字列' },
  { code: '文字列__1行__2', label: '名前', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'ドロップダウン_1', label: '建物区分', type: 'DROP_DOWN', kind: '文字列' },
  { code: 'ドロップダウン_0', label: '害虫', type: 'DROP_DOWN', kind: '文字列' },
  { code: '文字列__複数行_', label: '住所', type: 'MULTI_LINE_TEXT', kind: '文字列' },
  { code: '数値', label: '面積', type: 'NUMBER', kind: '文字列' },
  { code: 'ドロップダウン_2', label: '建物の構造', type: 'DROP_DOWN', kind: '文字列' },
  { code: '作成日時', label: '作成日時', type: 'CREATED_TIME', kind: '日付' },
  { code: '日時_0', label: '通話日時', type: 'DATETIME', kind: '日付' },
];
