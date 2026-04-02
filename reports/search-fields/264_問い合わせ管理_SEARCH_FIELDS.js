// appId: 264
// appName: 問い合わせ管理

const SEARCH_FIELDS = [
  'Status',
  'レコード番号',
  'LimitDay',
  'Customer',
  'ReceptionDate',
  '更新者',
  '作成者',
  '文字列__1行_',
  'ステータス',
  'ラジオボタン',
  '文字列__1行__0',
  'ユーザー選択',
  '更新日時',
  'QType',
  'Person',
  'ルックアップ',
  '作成日時',
  'Detail',
];

const SEARCH_FIELD_DETAILS = [
  { code: 'Status', label: '対応状況', type: 'DROP_DOWN', kind: '文字列' },
  { code: 'レコード番号', label: 'レコード番号', type: 'RECORD_NUMBER', kind: '文字列' },
  { code: 'LimitDay', label: '期限', type: 'DATE', kind: '日付' },
  { code: 'Customer', label: '顧客名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'ReceptionDate', label: '受付日時', type: 'DATETIME', kind: '日付' },
  { code: '更新者', label: '更新者', type: 'MODIFIER', kind: 'ユーザー' },
  { code: '作成者', label: '作成者', type: 'CREATOR', kind: 'ユーザー' },
  { code: '文字列__1行_', label: '文字列 (1行)', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'ステータス', label: 'ステータス', type: 'STATUS', kind: '状態' },
  { code: 'ラジオボタン', label: 'ラジオボタン', type: 'RADIO_BUTTON', kind: '文字列' },
  { code: '文字列__1行__0', label: 'ご担当者名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'ユーザー選択', label: 'ユーザー選択', type: 'USER_SELECT', kind: 'ユーザー' },
  { code: '更新日時', label: '更新日時', type: 'UPDATED_TIME', kind: '日付' },
  { code: 'QType', label: '問い合わせ種別', type: 'RADIO_BUTTON', kind: '文字列' },
  { code: 'Person', label: '対応担当者', type: 'USER_SELECT', kind: 'ユーザー' },
  { code: 'ルックアップ', label: 'ルックアップ', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '作成日時', label: '作成日時', type: 'CREATED_TIME', kind: '日付' },
  { code: 'Detail', label: '詳細', type: 'MULTI_LINE_TEXT', kind: '文字列' },
];
