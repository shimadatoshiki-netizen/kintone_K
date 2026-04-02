// appId: 263
// appName: 商品マスタアプリ_test

const SEARCH_FIELDS = [
  '備考',
  'BtoC用単価',
  'レコード番号',
  '単価',
  'BtoB用単価',
  '更新者',
  '作成者',
  '原価',
  'ステータス',
  '商品コード',
  '更新日時',
  '諸雑費等分類',
  '説明文',
  '分類',
  '商品名',
  '条件',
  '作成日時',
  '単位',
];

const SEARCH_FIELD_DETAILS = [
  { code: '備考', label: '備考', type: 'MULTI_LINE_TEXT', kind: '文字列' },
  { code: 'BtoC用単価', label: 'BtoC用単価', type: 'NUMBER', kind: '文字列' },
  { code: 'レコード番号', label: 'レコード番号', type: 'RECORD_NUMBER', kind: '文字列' },
  { code: '単価', label: '単価', type: 'NUMBER', kind: '文字列' },
  { code: 'BtoB用単価', label: 'BtoB用単価', type: 'NUMBER', kind: '文字列' },
  { code: '更新者', label: '更新者', type: 'MODIFIER', kind: 'ユーザー' },
  { code: '作成者', label: '作成者', type: 'CREATOR', kind: 'ユーザー' },
  { code: '原価', label: '原価', type: 'NUMBER', kind: '文字列' },
  { code: 'ステータス', label: 'ステータス', type: 'STATUS', kind: '状態' },
  { code: '商品コード', label: '商品コード', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '更新日時', label: '更新日時', type: 'UPDATED_TIME', kind: '日付' },
  { code: '諸雑費等分類', label: '諸雑費等分類', type: 'DROP_DOWN', kind: '文字列' },
  { code: '説明文', label: '説明文', type: 'MULTI_LINE_TEXT', kind: '文字列' },
  { code: '分類', label: '分類', type: 'DROP_DOWN', kind: '文字列' },
  { code: '商品名', label: '商品名', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '条件', label: '条件', type: 'SINGLE_LINE_TEXT', kind: '文字列' },
  { code: '作成日時', label: '作成日時', type: 'CREATED_TIME', kind: '日付' },
  { code: '単位', label: '単位', type: 'DROP_DOWN', kind: '文字列' },
];
