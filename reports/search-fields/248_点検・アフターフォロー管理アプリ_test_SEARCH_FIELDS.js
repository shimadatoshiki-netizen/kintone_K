// appId: 248
// appName: 点検・アフターフォロー管理アプリ_test

const SEARCH_FIELDS = [
  'レコード番号',
  '更新者',
  '作成者',
  '文字列__1行_',
  'ステータス',
  'ラジオボタン',
  'ドロップダウン',
  '数値_0',
  'ユーザー選択',
  '文字列__1行__0',
  '更新日時',
  '数値_2',
  '数値_1',
  '数値',
  'ルックアップ',
  '日付_0',
  '作成日時',
  '日付',
];

const SEARCH_FIELD_DETAILS = [
  { code: 'レコード番号', label: '点検ID', type: 'RECORD_NUMBER', kind: '文字列' },
  { code: '更新者', label: '更新者', type: 'MODIFIER', kind: 'ユーザー' },
  { code: '作成者', label: '作成者', type: 'CREATOR', kind: 'ユーザー' },
  { code: '文字列__1行_', label: '工事名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'ステータス', label: 'ステータス', type: 'STATUS', kind: '状態' },
  { code: 'ラジオボタン', label: '保証区分', type: 'RADIO_BUTTON', kind: '文字列' },
  { code: 'ドロップダウン', label: '点検周期（年）', type: 'DROP_DOWN', kind: '文字列' },
  { code: '数値_0', label: '保証年数', type: 'NUMBER', kind: '文字列' },
  { code: 'ユーザー選択', label: '点検担当者', type: 'USER_SELECT', kind: 'ユーザー' },
  { code: '文字列__1行__0', label: '点検予定月', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '更新日時', label: '更新日時', type: 'UPDATED_TIME', kind: '日付' },
  { code: '数値_2', label: '顧客ID', type: 'NUMBER', kind: '文字列' },
  { code: '数値_1', label: '年数', type: 'NUMBER', kind: '文字列' },
  { code: '数値', label: '工事ID', type: 'NUMBER', kind: '文字列' },
  { code: 'ルックアップ', label: '工事種別', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '日付_0', label: '点検予定日（通知用）', type: 'DATE', kind: '日付' },
  { code: '作成日時', label: '作成日時', type: 'CREATED_TIME', kind: '日付' },
  { code: '日付', label: '工事完了日', type: 'DATE', kind: '日付' },
];
