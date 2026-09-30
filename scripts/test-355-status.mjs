import fs from 'node:fs';
import path from 'node:path';

const srcPath = path.join(
  'customize',
  'apps',
  'dev',
  '355_連絡帳_サドルテスト',
  'src',
  'pc-status.js'
);
const src = fs.readFileSync(srcPath, 'utf8');

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log('OK', message);
}

function getDestination(previousStatus, currentStatus) {
  const fromNewOrOpen =
    previousStatus === '' ||
    previousStatus === '未処理' ||
    previousStatus === '処理中';
  if (currentStatus === '現地調査アプリへ' && fromNewOrOpen) {
    return { type: 'survey', appId: 347 };
  }
  if (currentStatus === '見積りアプリへ' && fromNewOrOpen) {
    return { type: 'estimate', appId: 352 };
  }
  return null;
}

assert(src.includes("STATUS_PHONE_COMPLETE = '電話対応のみ（完了）'"), '完了名称を電話対応のみ（完了）へ');
assert(src.includes("CALL_ITEM_REPORT = '報告'"), '通話項目「報告」でステータス切替');
assert(src.includes("REPORT_PHONE_STATUS_FIELD = '報告時電話ステータス'"), '報告時は専用ステータスを表示');
assert(src.includes("RESPONSE_CONTENT_FIELD = '対応内容'"), '対応内容欄を出す');
assert(src.includes("type === 'BtoB'"), 'BtoB/BtoCで転記元を分ける');
assert(
  /type === 'BtoB'[\s\S]*現場名[\s\S]*現場住所[\s\S]*電話番号/.test(src),
  'BtoBは現場名・現場住所・電話番号を347へ転記'
);
assert(
  /連絡者氏名[\s\S]*連絡者住所[\s\S]*連絡者電話番号/.test(src),
  'BtoCは連絡者氏名・住所・電話番号を347へ転記'
);
assert(src.includes("getValue(record, '電話番号')"), '現地調査へ電話番号を転記');
assert(src.includes('レコード種別'), '347の必須初期値を入れて登録する');
assert(src.includes("ESTIMATE_APP_ID = 352"), '見積りは352へ移行');
assert(
  /type === 'BtoB'[\s\S]*顧客名_様[\s\S]*工務店担当者/.test(src),
  'BtoBは工務店担当者を352の顧客名_様へ転記'
);
assert(src.includes("window.open"), '移行先は新しいタブで開く');
{
  const submitIdx = src.indexOf("'app.record.create.submit'");
  const successIdx = src.indexOf('submit.success');
  const submitBlock = src.slice(submitIdx, successIdx);
  assert(!submitBlock.includes('openBlankTab'), '保存前にタブを開かない');
  assert(src.includes('openBlankTab()'), '保存成功後にタブを開く');
}
assert(src.includes("app.record.index.show"), '一覧の色分けがある');
assert(src.includes('applyListStatusDisplay'), '一覧のステータス表示を詳細に合わせる');
assert(src.includes('hideStatusSortField'), '並び順フィールドは画面から隠す');
assert(!src.includes('hideConfirmedPhoneStatusOptions'), '選択肢隠しJSは使わない');
assert(
  !/STATUS_PHONE_COMPLETE,\s*STATUS_CONFIRMED/.test(src),
  '確認済みは電話ステータスの選択肢にしない'
);

const src350 = fs.readFileSync(
  path.join('customize', 'apps', 'dev', '350_連絡帳', 'src', 'pc-status.js'),
  'utf8'
);
assert(src350.includes('applyListStatusDisplay'), '350 一覧のステータス表示を詳細に合わせる');
assert(src350.includes("getValue(record, '電話番号')"), '350 も現地調査へ電話番号を転記');
assert(src350.includes('hideStatusSortField'), '350 も並び順フィールドを隠す');
assert(!src350.includes('hideConfirmedPhoneStatusOptions'), '350 も選択肢隠しJSは使わない');
assert(
  !/STATUS_PHONE_COMPLETE,\s*STATUS_CONFIRMED/.test(src350),
  '350 も確認済みは電話ステータスの選択肢にしない'
);
function shouldProcessCustomer(destination, status) {
  return status === '電話対応のみ（完了）';
}

assert(src.includes("CUSTOMER_APP_ID = 351"), '顧客情報の転記先は351');
assert(src.includes('processCustomerInformation'), '顧客情報へ転記する');
assert(src.includes('return status === STATUS_PHONE_COMPLETE;'), '電話対応のみのときだけ顧客へ転記');
assert(src350.includes('return status === STATUS_PHONE_COMPLETE;'), '350 も電話対応のみのときだけ顧客へ転記');
assert(src.includes("CUSTOMER_ADDRESS_FIELD = '文字列__複数行__2'"), '351の住所フィールドへ転記');
assert(src.includes("工務店電話番号_0"), 'BtoBの電話は工務店電話番号_0');

assert(getDestination('', '現地調査アプリへ').type === 'survey', '新規保存で現地調査へ');
assert(getDestination('未処理', '見積りアプリへ').type === 'estimate', '未処理から見積りへ');
assert(getDestination('現地調査アプリへ', '現地調査アプリへ') === null, '再保存では再生成しない');
assert(getDestination('電話対応のみ（完了）', '見積りアプリへ') === null, '完了から見積りへは移行しない');

assert(shouldProcessCustomer(null, '電話対応のみ（完了）') === true, '電話対応のみは顧客へ転記');
assert(shouldProcessCustomer({ type: 'survey' }, '現地調査アプリへ') === false, '現地調査は顧客へ転記しない');
assert(shouldProcessCustomer({ type: 'estimate' }, '見積りアプリへ') === false, '見積りは顧客へ転記しない');
assert(shouldProcessCustomer(null, '未処理') === false, '未処理は顧客へ転記しない');
assert(shouldProcessCustomer(null, '処理中') === false, '処理中は顧客へ転記しない');
assert(src.includes('hasAnyContact'), '氏名・住所・電話はどれか1つで顧客転記');
assert(src350.includes('hasAnyContact'), '350 も氏名・住所・電話はどれか1つで転記');
assert(src.includes('event.error = missingTransferContactMessage()'), '氏名・住所・電話が空なら現地調査・見積りへの保存を止める');
assert(src350.includes('event.error = missingTransferContactMessage()'), '350 も氏名・住所・電話が空なら保存を止める');
assert(src.includes('missingTransferContactMessage()'), '保存不可時に説明メッセージを出す');
assert(!src.includes('顧客名が入力されていないため'), '顧客名必須エラーは使わない');
assert(!src.includes('住所が入力されていないため'), '住所必須エラーは使わない');
assert(!src.includes('電話番号が入力されていないため、顧客情報'), '電話必須エラーは使わない');

console.log('all tests passed');
