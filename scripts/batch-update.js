const path = require('path');
const axios = require('axios');
const dotenv = require('dotenv');

const envName = process.argv[2] || 'dev';
dotenv.config({ path: path.resolve(process.cwd(), `.env.${envName}`) });

const ESTIMATE_APP_ID = process.env.KINTONE_APP_ID_ESTIMATE;
const CUSTOMER_APP_ID = process.env.KINTONE_APP_ID_CUSTOMER;

const BASE_URL = process.env.KINTONE_BASE_URL;
const GUEST_SPACE_ID = process.env.KINTONE_GUEST_SPACE_ID || '';

const ESTIMATE_API_TOKEN =
  process.env[`KINTONE_API_TOKEN_${ESTIMATE_APP_ID}`];

const CUSTOMER_API_TOKEN =
  process.env[`KINTONE_API_TOKEN_${CUSTOMER_APP_ID}`] ||
  process.env.KINTONE_API_TOKEN_CUSTOMER;

const DEFAULT_ROUNDING = '四捨五入';
const TAX_RATE = 0.1;
const FETCH_LIMIT = 500;
const UPDATE_LIMIT = 100;

const DRY_RUN = process.argv.includes('--dry-run');
const ONE_RECORD_ONLY = process.argv.includes('--one');

// 見積りアプリ側
const ESTIMATE_FIELDS = {
  recordId: '$id',
  customerId: '顧客ID',
  roundingType: '丸め区分_見積用',
  subtotal: '合計',
  tax: '消費税',
  totalWithTax: '税込み金額',
  taxMode: '税込み_税抜_js',
  displayAmount: '御見積金額_税込'
};

// 顧客情報アプリ側
const CUSTOMER_FIELDS = {
  customerId: '顧客ID',
  roundingType: '丸め区分'
};

// GET 用: Content-Type を付けない
const estimateGetHeaders = {
  'X-Cybozu-API-Token': ESTIMATE_API_TOKEN,
  Accept: 'application/json'
};

const customerGetHeaders = {
  'X-Cybozu-API-Token': CUSTOMER_API_TOKEN,
  Accept: 'application/json'
};

// PUT 用: Content-Type を付ける
const estimatePutHeaders = {
  'X-Cybozu-API-Token': ESTIMATE_API_TOKEN,
  'Content-Type': 'application/json',
  Accept: 'application/json'
};

function apiPath(pathname) {
  if (GUEST_SPACE_ID) {
    return `/k/guest/${encodeURIComponent(GUEST_SPACE_ID)}/v1/${pathname}.json`;
  }
  return `/k/v1/${pathname}.json`;
}

function apiUrl(pathname) {
  return `${BASE_URL}${apiPath(pathname)}`;
}

function toNumber(v) {
  const n = Number(String(v ?? '').replace(/,/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function escapeForQuery(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function roundByMode(value, mode) {
  switch (mode) {
    case '切り上げ':
      return Math.ceil(value);
    case '切り捨て':
      return Math.floor(value);
    case '四捨五入':
    default:
      return Math.round(value);
  }
}

function buildRecordsGetUrl(appId, query) {
  return (
    `${apiUrl('records')}` +
    `?app=${encodeURIComponent(appId)}` +
    `&query=${encodeURIComponent(query)}`
  );
}

async function fetchAllEstimateRecords() {
  const allRecords = [];
  let offset = 0;

  while (true) {
    const query = `limit ${FETCH_LIMIT} offset ${offset}`;
    const url = buildRecordsGetUrl(ESTIMATE_APP_ID, query);

    console.log('GET URL (estimate) =', url);

    const resp = await axios.get(url, {
      headers: estimateGetHeaders
    });

    const records = resp.data.records || [];
    allRecords.push(...records);

    if (records.length < FETCH_LIMIT) break;
    offset += FETCH_LIMIT;
  }

  return allRecords;
}

async function fetchCustomerRoundingMap(customerIds) {
  const map = new Map();

  const uniqueIds = Array.from(
    new Set(
      customerIds
        .map((v) => String(v || '').trim())
        .filter(Boolean)
    )
  );

  if (uniqueIds.length === 0) return map;

  for (let i = 0; i < uniqueIds.length; i += 100) {
    const chunk = uniqueIds.slice(i, i + 100);
    const inClause = chunk.map((id) => `"${escapeForQuery(id)}"`).join(',');
    const query = `${CUSTOMER_FIELDS.customerId} in (${inClause}) limit 500`;
    const url = buildRecordsGetUrl(CUSTOMER_APP_ID, query);

    console.log('GET URL (customer) =', url);

    const resp = await axios.get(url, {
      headers: customerGetHeaders
    });

    const records = resp.data.records || [];
    for (const rec of records) {
      const customerId = rec?.[CUSTOMER_FIELDS.customerId]?.value;
      const roundingType =
        rec?.[CUSTOMER_FIELDS.roundingType]?.value || DEFAULT_ROUNDING;

      if (customerId) {
        map.set(String(customerId), roundingType);
      }
    }
  }

  return map;
}

function calcDisplayAmount(taxMode, subtotal, totalWithTax) {
  if (taxMode === '（税抜）' || taxMode === '（税抜き）') {
    return subtotal;
  }
  return totalWithTax;
}

function buildUpdate(record, customerRoundingMap) {
  const id = String(record.$id.value);
  const customerId = String(record?.[ESTIMATE_FIELDS.customerId]?.value || '').trim();
  const subtotal = toNumber(record?.[ESTIMATE_FIELDS.subtotal]?.value);
  const taxMode = record?.[ESTIMATE_FIELDS.taxMode]?.value || '（税込み）';

  const roundingMode =
    customerRoundingMap.get(customerId) ||
    record?.[ESTIMATE_FIELDS.roundingType]?.value ||
    DEFAULT_ROUNDING;

  const tax = roundByMode(subtotal * TAX_RATE, roundingMode);
  const totalWithTax = subtotal + tax;
  const displayAmount = calcDisplayAmount(taxMode, subtotal, totalWithTax);

  return {
    id,
    record: {
      [ESTIMATE_FIELDS.roundingType]: {
        value: roundingMode
      },
      [ESTIMATE_FIELDS.tax]: {
        value: String(tax)
      },
      [ESTIMATE_FIELDS.totalWithTax]: {
        value: String(totalWithTax)
      },
      [ESTIMATE_FIELDS.displayAmount]: {
        value: String(displayAmount)
      }
    }
  };
}

async function updateRecords(updates) {
  for (let i = 0; i < updates.length; i += UPDATE_LIMIT) {
    const chunk = updates.slice(i, i + UPDATE_LIMIT);

    const resp = await axios({
      method: 'put',
      url: apiUrl('records'),
      headers: estimatePutHeaders,
      data: {
        app: ESTIMATE_APP_ID,
        records: chunk
      }
    });

    console.log(`PUT success: ${i + chunk.length} / ${updates.length}`);
    console.log(resp.data);
  }
}

async function main() {
  try {
    if (!BASE_URL) {
      throw new Error(`KINTONE_BASE_URL が未設定です (.env.${envName})`);
    }
    if (!ESTIMATE_APP_ID) {
      throw new Error(`KINTONE_APP_ID_ESTIMATE が未設定です (.env.${envName})`);
    }
    if (!CUSTOMER_APP_ID) {
      throw new Error(`KINTONE_APP_ID_CUSTOMER が未設定です (.env.${envName})`);
    }
    if (!ESTIMATE_API_TOKEN) {
      throw new Error(`KINTONE_API_TOKEN_${ESTIMATE_APP_ID} が未設定です (.env.${envName})`);
    }
    if (!CUSTOMER_API_TOKEN) {
      throw new Error(`KINTONE_API_TOKEN_${CUSTOMER_APP_ID} が未設定です (.env.${envName})`);
    }

    console.log(`env = ${envName}`);
    console.log('BASE_URL =', BASE_URL);
    console.log('GUEST_SPACE_ID =', GUEST_SPACE_ID || '(none)');
    console.log('ESTIMATE_APP_ID =', ESTIMATE_APP_ID);
    console.log('CUSTOMER_APP_ID =', CUSTOMER_APP_ID);

    console.log('見積りレコード取得開始...');
    const estimateRecords = await fetchAllEstimateRecords();
    console.log('見積り取得件数 =', estimateRecords.length);

    const customerIds = estimateRecords.map(
      (rec) => rec?.[ESTIMATE_FIELDS.customerId]?.value || ''
    );

    console.log('顧客丸め区分取得開始...');
    const customerRoundingMap = await fetchCustomerRoundingMap(customerIds);
    console.log('顧客丸め区分取得件数 =', customerRoundingMap.size);

    const updates = estimateRecords.map((record) =>
      buildUpdate(record, customerRoundingMap)
    );

    console.log('更新候補件数 =', updates.length);
    console.log('sample =', JSON.stringify(updates.slice(0, 2), null, 2));

    if (updates.length === 0) {
      console.log('更新対象なし');
      return;
    }

    if (DRY_RUN) {
      console.log('DRY RUN のため更新は実行しません');
      return;
    }

    if (ONE_RECORD_ONLY) {
      console.log('1件だけ更新します');
      await updateRecords([updates[0]]);
      console.log('完了');
      return;
    }

    await updateRecords(updates);
    console.log('完了');
  } catch (e) {
    if (e.response) {
      console.error('STATUS =', e.response.status);
      console.error('DATA =', JSON.stringify(e.response.data, null, 2));
    } else {
      console.error(e);
    }
    process.exit(1);
  }
}

main();