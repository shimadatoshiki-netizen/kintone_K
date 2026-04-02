// appId: 298
// appName: 工事実績記録アプリ_test_非表示

const SEARCH_FIELDS = [
  'レコード番号',
  '更新者',
  '作成者',
  'ステータス',
  '文字列__1行__0',
  '文字列__1行__1',
  '更新日時',
  '文字列__複数行__0',
  '文字列__複数行_',
  '数値',
  '作成日時',
];

const SEARCH_FIELD_DETAILS = [
  { code: 'レコード番号', label: 'レコード番号', type: 'RECORD_NUMBER', kind: '文字列' },
  { code: '更新者', label: '更新者', type: 'MODIFIER', kind: 'ユーザー' },
  { code: '作成者', label: '作成者', type: 'CREATOR', kind: 'ユーザー' },
  { code: 'ステータス', label: 'ステータス', type: 'STATUS', kind: '状態' },
  { code: '文字列__1行__0', label: '顧客名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '文字列__1行__1', label: '案件名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '更新日時', label: '更新日時', type: 'UPDATED_TIME', kind: '日付' },
  { code: '文字列__複数行__0', label: '工事備考', type: 'MULTI_LINE_TEXT', kind: '文字列' },
  { code: '文字列__複数行_', label: '工事コメント', type: 'MULTI_LINE_TEXT', kind: '文字列' },
  { code: '数値', label: '案件ID', type: 'NUMBER', kind: '文字列' },
  { code: '作成日時', label: '作成日時', type: 'CREATED_TIME', kind: '日付' },
];
