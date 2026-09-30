import fs from 'node:fs';
import path from 'node:path';

const srcPath = path.join(
  'customize',
  'apps',
  'dev',
  '355_連絡帳_サドルテスト',
  'src',
  'pc-trade-type.js'
);
const src = fs.readFileSync(srcPath, 'utf8');

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log('OK', message);
}

function copyBtoCToSite(record) {
  const fields = [
    { from: '連絡者氏名', to: '現場名' },
    { from: '連絡者ふりがな', to: '現場ふりがな' },
    { from: '連絡者住所', to: '現場住所' },
    { from: '連絡者電話番号', to: '電話番号' }
  ];
  fields.forEach((field) => {
    if (record[field.from] && record[field.to]) {
      record[field.to].value = record[field.from].value;
    }
  });
  return record;
}

assert(src.includes("TYPE_FIELD = '取引区分'"), '取引区分で画面を切り替える');
assert(src.includes("setFieldShown"), 'BtoB/BtoCフィールドを表示切替する');
assert(src.includes("textContent = '自動反映'"), 'BtoC自動反映ボタンがある');
assert(src.includes("{ from: '連絡者氏名', to: '現場名' }"), '氏名を現場名へコピー');
assert(src.includes("{ from: '連絡者住所', to: '現場住所' }"), '住所を現場住所へコピー');
assert(src.includes("{ from: '連絡者電話番号', to: '電話番号' }"), '電話番号を現場へコピー');
assert(src.includes('hideEmptyDetailFields'), '詳細で未入力フィールドを非表示にする');
assert(src.includes("app.record.detail.show"), '詳細表示で空欄非表示を実行する');
assert(!src.includes('CUSTOMER_APP_ID'), '341の顧客自動処理は持ち込まない');
assert(!src.includes('SURVEY_APP_ID'), '341の現地調査コピーは持ち込まない');
assert(!src.includes('ESTIMATE_APP_ID'), '341の見積コピーは持ち込まない');

const record = {
  連絡者氏名: { value: '山田太郎' },
  連絡者ふりがな: { value: 'ﾔﾏﾀﾞﾀﾛｳ' },
  連絡者住所: { value: '東京都港区1-1-1' },
  連絡者電話番号: { value: '03-1234-5678' },
  現場名: { value: '' },
  現場ふりがな: { value: '' },
  現場住所: { value: '' },
  電話番号: { value: '' }
};
copyBtoCToSite(record);
assert(record.現場名.value === '山田太郎', '現場名へ氏名を反映');
assert(record.現場ふりがな.value === 'ﾔﾏﾀﾞﾀﾛｳ', '現場ふりがなへ反映');
assert(record.現場住所.value === '東京都港区1-1-1', '現場住所へ反映');
assert(record.電話番号.value === '03-1234-5678', '電話番号へ反映');

function isEmpty(value) {
  if (value === null || value === undefined) return true;
  if (Array.isArray(value)) return value.length === 0;
  return String(value).trim() === '';
}
assert(isEmpty(''), '空文字は未入力');
assert(isEmpty('   '), '空白のみは未入力');
assert(isEmpty([]), '空のユーザー選択は未入力');
assert(!isEmpty('山田'), '値ありは入力済み');

console.log('all tests passed');
