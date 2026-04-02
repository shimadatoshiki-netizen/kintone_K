// appId: 78
// appName: イベント・フェアカレンダー

const SEARCH_FIELDS = [
  'レコード番号',
  '更新者',
  '作成者',
  '文字列__1行_',
  'ステータス',
  '更新日時',
  '文字列__複数行__0',
  '文字列__複数行_',
  '作成日時',
  '日付',
];

const SEARCH_FIELD_DETAILS = [
  { code: 'レコード番号', label: 'レコード番号', type: 'RECORD_NUMBER', kind: '文字列' },
  { code: '更新者', label: '更新者', type: 'MODIFIER', kind: 'ユーザー' },
  { code: '作成者', label: '作成者', type: 'CREATOR', kind: 'ユーザー' },
  { code: '文字列__1行_', label: 'イベント名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'ステータス', label: 'ステータス', type: 'STATUS', kind: '状態' },
  { code: '更新日時', label: '更新日時', type: 'UPDATED_TIME', kind: '日付' },
  { code: '文字列__複数行__0', label: '報告・振り返り', type: 'MULTI_LINE_TEXT', kind: '文字列' },
  { code: '文字列__複数行_', label: '開催概要', type: 'MULTI_LINE_TEXT', kind: '文字列' },
  { code: '作成日時', label: '作成日時', type: 'CREATED_TIME', kind: '日付' },
  { code: '日付', label: '開催日', type: 'DATE', kind: '日付' },
];
