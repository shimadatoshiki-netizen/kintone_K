// appId: 255
// appName: 建設会社マスタアプリ_test

const SEARCH_FIELDS = [
  'レコード番号',
  '更新者',
  '作成者',
  '文字列__1行_',
  'ステータス',
  '文字列__1行__0',
  '文字列__1行__1',
  '更新日時',
  '文字列__複数行__1',
  '文字列__1行__4',
  '文字列__複数行__0',
  '文字列__1行__2',
  '文字列__1行__3',
  '文字列__複数行_',
  '数値',
  '作成日時',
];

const SEARCH_FIELD_DETAILS = [
  { code: 'レコード番号', label: '建設会社ID', type: 'RECORD_NUMBER', kind: '文字列' },
  { code: '更新者', label: '更新者', type: 'MODIFIER', kind: 'ユーザー' },
  { code: '作成者', label: '作成者', type: 'CREATOR', kind: 'ユーザー' },
  { code: '文字列__1行_', label: '電話番号', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'ステータス', label: 'ステータス', type: 'STATUS', kind: '状態' },
  { code: '文字列__1行__0', label: '建設会社名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '文字列__1行__1', label: '会社担当者', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '更新日時', label: '更新日時', type: 'UPDATED_TIME', kind: '日付' },
  { code: '文字列__複数行__1', label: '備考', type: 'MULTI_LINE_TEXT', kind: '文字列' },
  { code: '文字列__1行__4', label: '郵便番号', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '文字列__複数行__0', label: '住所2', type: 'MULTI_LINE_TEXT', kind: '文字列' },
  { code: '文字列__1行__2', label: 'FAX', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '文字列__1行__3', label: '施工担当者', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '文字列__複数行_', label: '住所1', type: 'MULTI_LINE_TEXT', kind: '文字列' },
  { code: '数値', label: 'コード', type: 'NUMBER', kind: '文字列' },
  { code: '作成日時', label: '作成日時', type: 'CREATED_TIME', kind: '日付' },
];
