// appId: 296
// appName: 電子カルテ

const SEARCH_FIELDS = [
  '備考欄',
  '更新者',
  'ステータス',
  '顧客名',
  '住所',
  '電話番号',
  '作業者表示名',
  'フリガナ',
  'カルテ番号',
  '作成者',
  '顧客ID',
  '郵便番号',
  '更新日時',
  '作成者表示名',
  '工事ID',
  '更新者表示名',
  '作成日時',
];

const SEARCH_FIELD_DETAILS = [
  { code: '備考欄', label: '備考欄', type: 'MULTI_LINE_TEXT', kind: '文字列' },
  { code: '更新者', label: '更新者', type: 'MODIFIER', kind: 'ユーザー' },
  { code: 'ステータス', label: 'ステータス', type: 'STATUS', kind: '状態' },
  { code: '顧客名', label: '顧客名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '住所', label: '住所', type: 'MULTI_LINE_TEXT', kind: '文字列' },
  { code: '電話番号', label: '電話番号', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '作業者表示名', label: '作業者表示名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'フリガナ', label: 'フリガナ', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'カルテ番号', label: 'カルテ番号', type: 'RECORD_NUMBER', kind: '文字列' },
  { code: '作成者', label: '作成者', type: 'CREATOR', kind: 'ユーザー' },
  { code: '顧客ID', label: '顧客ID', type: 'NUMBER', kind: '文字列' },
  { code: '郵便番号', label: '郵便番号', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '更新日時', label: '更新日時', type: 'UPDATED_TIME', kind: '日付' },
  { code: '作成者表示名', label: '作成者表示名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '工事ID', label: '工事ID', type: 'NUMBER', kind: '文字列' },
  { code: '更新者表示名', label: '更新者表示名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '作成日時', label: '作成日時', type: 'CREATED_TIME', kind: '日付' },
];
