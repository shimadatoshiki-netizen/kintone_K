// appId: 257
// appName: 保証書提示アプリ_test

const SEARCH_FIELDS = [
  'レコード番号',
  '更新者',
  '作成者',
  '文字列__1行_',
  'ステータス',
  '文字列__1行__0',
  '文字列__1行__1',
  '更新日時',
  '文字列__1行__2',
  'ルックアップ',
  '作成日時',
];

const SEARCH_FIELD_DETAILS = [
  { code: 'レコード番号', label: 'レコード番号', type: 'RECORD_NUMBER', kind: '文字列' },
  { code: '更新者', label: '更新者', type: 'MODIFIER', kind: 'ユーザー' },
  { code: '作成者', label: '作成者', type: 'CREATOR', kind: 'ユーザー' },
  { code: '文字列__1行_', label: '現場場所', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'ステータス', label: 'ステータス', type: 'STATUS', kind: '状態' },
  { code: '文字列__1行__0', label: '顧客名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '文字列__1行__1', label: '工事名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '更新日時', label: '更新日時', type: 'UPDATED_TIME', kind: '日付' },
  { code: '文字列__1行__2', label: '保証書番号', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'ルックアップ', label: '工事ID', type: 'NUMBER', kind: '文字列' },
  { code: '作成日時', label: '作成日時', type: 'CREATED_TIME', kind: '日付' },
];
