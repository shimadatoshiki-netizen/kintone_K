// appId: 260
// appName: 担当者マスタアプリ_test

const SEARCH_FIELDS = [
  'レコード番号',
  '更新者',
  '作成者',
  '文字列__1行_',
  'ステータス',
  'ドロップダウン',
  'ユーザー選択',
  '更新日時',
  'ドロップダウン_1',
  'ドロップダウン_0',
  'ドロップダウン_2',
  '作成日時',
];

const SEARCH_FIELD_DETAILS = [
  { code: 'レコード番号', label: 'レコード番号', type: 'RECORD_NUMBER', kind: '文字列' },
  { code: '更新者', label: '更新者', type: 'MODIFIER', kind: 'ユーザー' },
  { code: '作成者', label: '作成者', type: 'CREATOR', kind: 'ユーザー' },
  { code: '文字列__1行_', label: '担当者名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'ステータス', label: 'ステータス', type: 'STATUS', kind: '状態' },
  { code: 'ドロップダウン', label: '営業所', type: 'DROP_DOWN', kind: '文字列' },
  { code: 'ユーザー選択', label: '担当者', type: 'USER_SELECT', kind: 'ユーザー' },
  { code: '更新日時', label: '更新日時', type: 'UPDATED_TIME', kind: '日付' },
  { code: 'ドロップダウン_1', label: '組織名', type: 'DROP_DOWN', kind: '文字列' },
  { code: 'ドロップダウン_0', label: '営業所住所', type: 'DROP_DOWN', kind: '文字列' },
  { code: 'ドロップダウン_2', label: '在籍状況', type: 'DROP_DOWN', kind: '文字列' },
  { code: '作成日時', label: '作成日時', type: 'CREATED_TIME', kind: '日付' },
];
