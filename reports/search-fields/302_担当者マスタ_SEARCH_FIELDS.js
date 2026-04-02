// appId: 302
// appName: 担当者マスタ

const SEARCH_FIELDS = [
  'その他の場合',
  'レコード番号',
  '営業所住所',
  '更新者',
  '作成者',
  '文字列__1行_',
  '営業所',
  'ステータス',
  'メールアドレス',
  '更新日時',
  'ｶﾅ',
  'ドロップダウン_1',
  '所属',
  '電話番号',
  'コード',
  'ドロップダウン_2',
  '営業担当者',
  '作成日時',
];

const SEARCH_FIELD_DETAILS = [
  { code: 'その他の場合', label: '所属（その他の場合）', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'レコード番号', label: 'レコード番号', type: 'RECORD_NUMBER', kind: '文字列' },
  { code: '営業所住所', label: '営業所住所', type: 'DROP_DOWN', kind: '文字列' },
  { code: '更新者', label: '更新者', type: 'MODIFIER', kind: 'ユーザー' },
  { code: '作成者', label: '作成者', type: 'CREATOR', kind: 'ユーザー' },
  { code: '文字列__1行_', label: '担当者名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '営業所', label: '営業所', type: 'DROP_DOWN', kind: '文字列' },
  { code: 'ステータス', label: 'ステータス', type: 'STATUS', kind: '状態' },
  { code: 'メールアドレス', label: 'メールアドレス', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '更新日時', label: '更新日時', type: 'UPDATED_TIME', kind: '日付' },
  { code: 'ｶﾅ', label: 'ｶﾅ', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'ドロップダウン_1', label: '組織名', type: 'DROP_DOWN', kind: '文字列' },
  { code: '所属', label: '所属', type: 'DROP_DOWN', kind: '文字列' },
  { code: '電話番号', label: '電話番号', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'コード', label: 'コード', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: 'ドロップダウン_2', label: '在籍状況', type: 'DROP_DOWN', kind: '文字列' },
  { code: '営業担当者', label: '担当者', type: 'USER_SELECT', kind: 'ユーザー' },
  { code: '作成日時', label: '作成日時', type: 'CREATED_TIME', kind: '日付' },
];
