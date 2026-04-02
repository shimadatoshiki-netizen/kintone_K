// appId: 251
// appName: 電話メモアプリ_test

const SEARCH_FIELDS = [
  '通話日時',
  '電話メモID',
  'フリガナ',
  '更新者',
  '作成者',
  'ステータス',
  '担当者',
  '更新日時',
  '連絡者氏名',
  '通話内容',
  '住所',
  '通話項目',
  '電話番号',
  '電話ステータス',
  '作成日時',
];

const SEARCH_FIELD_DETAILS = [
  { code: '通話日時', label: '通話日時', type: 'DATETIME', kind: '日付' },
  { code: '電話メモID', label: '電話メモID', type: 'RECORD_NUMBER', kind: '文字列' },
  { code: 'フリガナ', label: 'フリガナ', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '更新者', label: '更新者', type: 'MODIFIER', kind: 'ユーザー' },
  { code: '作成者', label: '対応者', type: 'CREATOR', kind: 'ユーザー' },
  { code: 'ステータス', label: 'ステータス', type: 'STATUS', kind: '状態' },
  { code: '担当者', label: '担当者', type: 'USER_SELECT', kind: 'ユーザー' },
  { code: '更新日時', label: '更新日時', type: 'UPDATED_TIME', kind: '日付' },
  { code: '連絡者氏名', label: '連絡者氏名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '通話内容', label: '通話内容', type: 'MULTI_LINE_TEXT', kind: '文字列' },
  { code: '住所', label: '住所', type: 'MULTI_LINE_TEXT', kind: '文字列' },
  { code: '通話項目', label: '通話項目', type: 'DROP_DOWN', kind: '文字列' },
  { code: '電話番号', label: '電話番号', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '電話ステータス', label: '電話ステータス', type: 'DROP_DOWN', kind: '文字列' },
  { code: '作成日時', label: '作成日時', type: 'CREATED_TIME', kind: '日付' },
];
