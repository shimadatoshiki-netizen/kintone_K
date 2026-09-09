/**
 * レコードを値変更なしで更新し、計算フィールドを再計算させる。
 * Usage:
 *   node scripts/touch-records-recalc.mjs <dev|prod> <appId> [--dry-run] [--one]
 */
import path from 'node:path';
import axios from 'axios';
import dotenv from 'dotenv';

const FETCH_LIMIT = 500;
const UPDATE_LIMIT = 100;

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const ONE_ONLY = args.includes('--one');
const posArgs = args.filter((a) => a !== '--dry-run' && a !== '--one');
const envName = posArgs[0];
const appIdRaw = posArgs[1];

function printUsage() {
  console.error(
    '使い方: node scripts/touch-records-recalc.mjs <dev|prod> <appId> [--dry-run] [--one]',
  );
}

if ((envName !== 'dev' && envName !== 'prod') || !appIdRaw) {
  printUsage();
  process.exit(1);
}

const APP_ID = Number(appIdRaw);
if (!Number.isInteger(APP_ID) || APP_ID <= 0) {
  console.error('appId が不正です:', appIdRaw);
  process.exit(1);
}

dotenv.config({ path: path.resolve(process.cwd(), `.env.${envName}`) });

const BASE_URL = String(process.env.KINTONE_BASE_URL || '').replace(/\/+$/, '');
const GUEST_SPACE_ID = process.env.KINTONE_GUEST_SPACE_ID || '';
const API_TOKEN = String(
  process.env[`KINTONE_API_TOKEN_${APP_ID}`] || '',
).trim();
const KINTONE_USERNAME = process.env.KINTONE_USERNAME;
const KINTONE_PASSWORD = process.env.KINTONE_PASSWORD;

function buildAuthHeaders(contentTypeJson = false) {
  const headers = { Accept: 'application/json' };
  if (contentTypeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (API_TOKEN) {
    headers['X-Cybozu-API-Token'] = API_TOKEN;
  } else if (KINTONE_USERNAME && KINTONE_PASSWORD) {
    headers['X-Cybozu-Authorization'] = Buffer.from(
      `${KINTONE_USERNAME}:${KINTONE_PASSWORD}`,
    ).toString('base64');
  } else {
    return null;
  }
  return headers;
}

function apiPath(p) {
  if (GUEST_SPACE_ID) {
    return `/k/guest/${encodeURIComponent(GUEST_SPACE_ID)}/v1/${p}.json`;
  }
  return `/k/v1/${p}.json`;
}

function apiUrl(p) {
  return `${BASE_URL}${apiPath(p)}`;
}

async function fetchAllRecordIds() {
  const ids = [];
  let offset = 0;
  const getHeaders = buildAuthHeaders(false);

  while (true) {
    const query = `order by $id asc limit ${FETCH_LIMIT} offset ${offset}`;
    const resp = await axios.get(apiUrl('records'), {
      headers: getHeaders,
      params: {
        app: APP_ID,
        query,
        fields: ['$id'],
      },
      paramsSerializer: { indexes: true },
    });
    const records = resp.data.records || [];
    for (const rec of records) {
      ids.push(String(rec.$id.value));
    }
    if (records.length < FETCH_LIMIT) break;
    offset += FETCH_LIMIT;
    if (offset >= 10000) {
      throw new Error(
        'offset 10000 超のため cursor API が必要です。件数が1万超の場合はスクリプトを拡張してください。',
      );
    }
  }
  return ids;
}

async function updateRecords(ids) {
  const putHeaders = buildAuthHeaders(true);
  for (let i = 0; i < ids.length; i += UPDATE_LIMIT) {
    const chunk = ids.slice(i, i + UPDATE_LIMIT).map((id) => ({
      id,
      record: {},
    }));
    const resp = await axios.put(
      apiUrl('records'),
      { app: APP_ID, records: chunk },
      { headers: putHeaders },
    );
    const updated = Array.isArray(resp.data.records)
      ? resp.data.records.length
      : chunk.length;
    console.log(`PUT success: ${i + updated} / ${ids.length}`);
  }
}

async function main() {
  const headers = buildAuthHeaders(false);
  if (!BASE_URL) {
    throw new Error(`KINTONE_BASE_URL が未設定です (.env.${envName})`);
  }
  if (!headers) {
    throw new Error(
      `認証情報がありません。KINTONE_API_TOKEN_${APP_ID} または USERNAME/PASSWORD を設定してください。`,
    );
  }

  console.log(`env = ${envName}`);
  console.log('BASE_URL =', BASE_URL);
  console.log('APP_ID =', APP_ID);
  console.log('auth =', API_TOKEN ? 'api-token' : 'basic');
  console.log('DRY_RUN =', DRY_RUN);
  console.log('ONE_ONLY =', ONE_ONLY);

  const ids = await fetchAllRecordIds();
  console.log('対象件数 =', ids.length);
  console.log('sample ids =', ids.slice(0, 5).join(', '));

  if (ids.length === 0) {
    console.log('更新対象なし');
    return;
  }

  if (DRY_RUN) {
    console.log('DRY RUN のため更新は実行しません');
    return;
  }

  const targetIds = ONE_ONLY ? ids.slice(0, 1) : ids;
  if (ONE_ONLY) {
    console.log('1件だけ更新します id=', targetIds[0]);
  }

  await updateRecords(targetIds);
  console.log('完了');
}

main().catch((e) => {
  if (e.response) {
    console.error('STATUS =', e.response.status);
    console.error('DATA =', JSON.stringify(e.response.data, null, 2));
  } else {
    console.error(e);
  }
  process.exit(1);
});
