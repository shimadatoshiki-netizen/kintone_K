import Kuroshiro from 'kuroshiro';
import KuromojiAnalyzer from 'kuroshiro-analyzer-kuromoji';
import fs from 'node:fs';
import path from 'node:path';

const ZEN_TO_HAN = {
  '。': '｡', '「': '｢', '」': '｣', '、': '､', '・': '･',
  'ー': 'ｰ', 'ｰ': 'ｰ', '゛': 'ﾞ', '゜': 'ﾟ',
  'ァ': 'ｧ', 'ア': 'ｱ', 'ィ': 'ｨ', 'イ': 'ｲ', 'ゥ': 'ｩ', 'ウ': 'ｳ',
  'ェ': 'ｪ', 'エ': 'ｴ', 'ォ': 'ｫ', 'オ': 'ｵ',
  'カ': 'ｶ', 'ガ': 'ｶﾞ', 'キ': 'ｷ', 'ギ': 'ｷﾞ', 'ク': 'ｸ', 'グ': 'ｸﾞ',
  'ケ': 'ｹ', 'ゲ': 'ｹﾞ', 'コ': 'ｺ', 'ゴ': 'ｺﾞ',
  'サ': 'ｻ', 'ザ': 'ｻﾞ', 'シ': 'ｼ', 'ジ': 'ｼﾞ', 'ス': 'ｽ', 'ズ': 'ｽﾞ',
  'セ': 'ｾ', 'ゼ': 'ｾﾞ', 'ソ': 'ｿ', 'ゾ': 'ｿﾞ',
  'タ': 'ﾀ', 'ダ': 'ﾀﾞ', 'チ': 'ﾁ', 'ヂ': 'ﾁﾞ', 'ッ': 'ｯ', 'ツ': 'ﾂ', 'ヅ': 'ﾂﾞ',
  'テ': 'ﾃ', 'デ': 'ﾃﾞ', 'ト': 'ﾄ', 'ド': 'ﾄﾞ',
  'ナ': 'ﾅ', 'ニ': 'ﾆ', 'ヌ': 'ﾇ', 'ネ': 'ﾈ', 'ノ': 'ﾉ',
  'ハ': 'ﾊ', 'バ': 'ﾊﾞ', 'パ': 'ﾊﾟ', 'ヒ': 'ﾋ', 'ビ': 'ﾋﾞ', 'ピ': 'ﾋﾟ',
  'フ': 'ﾌ', 'ブ': 'ﾌﾞ', 'プ': 'ﾌﾟ', 'ヘ': 'ﾍ', 'ベ': 'ﾍﾞ', 'ペ': 'ﾍﾟ',
  'ホ': 'ﾎ', 'ボ': 'ﾎﾞ', 'ポ': 'ﾎﾟ',
  'マ': 'ﾏ', 'ミ': 'ﾐ', 'ム': 'ﾑ', 'メ': 'ﾒ', 'モ': 'ﾓ',
  'ャ': 'ｬ', 'ヤ': 'ﾔ', 'ュ': 'ｭ', 'ユ': 'ﾕ', 'ョ': 'ｮ', 'ヨ': 'ﾖ',
  'ラ': 'ﾗ', 'リ': 'ﾘ', 'ル': 'ﾙ', 'レ': 'ﾚ', 'ロ': 'ﾛ',
  'ヮ': 'ﾜ', 'ワ': 'ﾜ', 'ヰ': 'ｲ', 'ヱ': 'ｴ', 'ヲ': 'ｦ', 'ン': 'ﾝ',
  'ヴ': 'ｳﾞ', 'ヵ': 'ｶ', 'ヶ': 'ｹ',
  '　': ' ', ' ': ' '
};

function toKatakana(str) {
  return String(str || '').replace(/[\u3041-\u3096]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) + 0x60)
  );
}

function toHalfWidthKatakana(str) {
  const src = toKatakana(str);
  let out = '';
  for (const ch of src) {
    out += Object.prototype.hasOwnProperty.call(ZEN_TO_HAN, ch) ? ZEN_TO_HAN[ch] : ch;
  }
  return out.replace(/[\s\u3000]+/g, ' ').trim();
}

function assertEqual(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
  console.log('OK', label, actual);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log('OK', message);
}

async function generateFurigana(kuroshiro, name) {
  const parts = String(name || '')
    .replace(/[\s\u3000]+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  const readings = [];
  for (const part of parts) {
    const reading = await kuroshiro.convert(part, { to: 'katakana', mode: 'normal' });
    readings.push(toHalfWidthKatakana(reading || part));
  }
  return readings.filter(Boolean).join(' ');
}

function assertSource(src, label) {
  assert(src.includes("spaceId: 'furigana_convert'"), `${label}: 連絡者スペース`);
  assert(src.includes("spaceId: 'furigana_convert_site'"), `${label}: 現場スペース`);
  assert(src.includes("nameField: '現場名'"), `${label}: 現場名ペア`);
  assert(src.includes('js-furigana-convert-arrow'), `${label}: 矢印表記`);
  assert(!src.includes('app.record.create.submit'), `${label}: 保存時自動変換なし`);
  assert(!src.includes('scheduleFurigana'), `${label}: 入力時自動変換なし`);
}

async function main() {
  const src355 = fs.readFileSync(
    path.join('customize', 'apps', 'dev', '355_連絡帳_サドルテスト', 'src', 'pc-furigana.js'),
    'utf8'
  );
  const src350 = fs.readFileSync(
    path.join('customize', 'apps', 'dev', '350_連絡帳', 'src', 'pc-furigana.js'),
    'utf8'
  );
  const src98 = fs.readFileSync(
    path.join('customize', 'apps', 'prod', '98_連絡帳', 'src', 'pc-furigana.js'),
    'utf8'
  );
  assertSource(src355, '355');
  assertSource(src350, '350');
  assertSource(src98, '98');

  assertEqual(toHalfWidthKatakana('ガ'), 'ｶﾞ', '濁点 ガ');
  assertEqual(toHalfWidthKatakana('パ'), 'ﾊﾟ', '半濁点 パ');
  assertEqual(toHalfWidthKatakana('ヤマダ タロウ'), 'ﾔﾏﾀﾞ ﾀﾛｳ', '全角カタカナ');
  assertEqual(toHalfWidthKatakana('やまだ　たろう'), 'ﾔﾏﾀﾞ ﾀﾛｳ', 'ひらがな+全角スペース');

  const KuroshiroCtor = typeof Kuroshiro === 'function' ? Kuroshiro : Kuroshiro.default;
  const AnalyzerCtor = typeof KuromojiAnalyzer === 'function' ? KuromojiAnalyzer : KuromojiAnalyzer.default;
  const kuroshiro = new KuroshiroCtor();
  await kuroshiro.init(new AnalyzerCtor());

  const cases = [
    ['山田 太郎', 'ﾔﾏﾀﾞ ﾀﾛｳ'],
    ['佐藤 花子', 'ｻﾄｳ ﾊﾅｺ'],
    ['山田　太郎', 'ﾔﾏﾀﾞ ﾀﾛｳ'],
    ['山口 五郎', 'ﾔﾏｸﾞﾁ ｺﾞﾛｳ'],
    ['佐藤邸', 'ｻﾄｳﾃｲ']
  ];

  for (const [name, expected] of cases) {
    const actual = await generateFurigana(kuroshiro, name);
    assertEqual(actual, expected, name);
  }

  console.log('all tests passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
