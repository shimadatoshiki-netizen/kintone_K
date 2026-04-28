/**
 * 原価マスタ: genka_lookup_name = genka_code + 全角「｜」+ genka_name を一括生成・更新
 * アプリ ID: dev → 307（.env.dev） / prod → 212（.env.prod）
 * Usage: node scripts/batch-update-genka-lookup-name.mjs <dev|prod> [--dry-run]
 */
import path from 'node:path';
import axios from 'axios';
import dotenv from 'dotenv';

/** dev: 307 / prod: 212（見積のルックアップ先と同一） */
const GENKA_MASTER_APP_IDS = {
  dev: 307,
  prod: 212,
};
const FIELDS = {
  code: 'genka_code',
  name: 'genka_name',
  lookupName: 'genka_lookup_name',
};

const FETCH_LIMIT = 500;
const UPDATE_LIMIT = 100;
/** ルックアップ用の区切り（全角縦棒） */
const LOOKUP_SEP = '｜';

// --- 引数 ---
const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const posArgs = args.filter((a) => a !== '--dry-run');
const envName = posArgs[0];

function printUsage() {
  console.error(
    '使い方: node scripts/batch-update-genka-lookup-name.mjs <dev|prod> [--dry-run]',
  );
}

if (envName !== 'dev' && envName !== 'prod') {
  printUsage();
  process.exit(1);
}

dotenv.config({ path: path.resolve(process.cwd(), `.env.${envName}`) });

const GENKA_MASTER_APP_ID = GENKA_MASTER_APP_IDS[envName];
if (GENKA_MASTER_APP_ID == null) {
  console.error('GENKA_MASTER_APP_IDS に未定義の env:', envName);
  process.exit(1);
}

const BASE_URL = process.env.KINTONE_BASE_URL;
const GUEST_SPACE_ID = process.env.KINTONE_GUEST_SPACE_ID || '';
const API_TOKEN = process.env[`KINTONE_API_TOKEN_${GENKA_MASTER_APP_ID}`];
const KINTONE_USERNAME = process.env.KINTONE_USERNAME;
const KINTONE_PASSWORD = process.env.KINTONE_PASSWORD;

/**
 * batch-update.js: API トークン優先。無い場合は export 系と同様に Basic 認証
 */
function buildAuthHeaders(contentTypeJson = false) {
  const headers = { Accept: 'application/json' };
  if (contentTypeJson) {
    headers['Content-Type'] = 'application/json';
  }
  if (API_TOKEN) {
    headers['X-Cybozu-API-Token'] = API_TOKEN;
  } else if (KINTONE_USERNAME && KINTONE_PASSWORD) {
    const token = Buffer.from(
      `${KINTONE_USERNAME}:${KINTONE_PASSWORD}`,
    ).toString('base64');
    headers['X-Cybozu-Authorization'] = token;
  } else {
    return null;
  }
  return headers;
}

function getHeaders() {
  return buildAuthHeaders(false);
}

function putHeaders() {
  return buildAuthHeaders(true);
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

/**
 * レコードの単一フィールドから文字列値を取得
 */
function fieldText(record, fieldCode) {
  return String(record?.[fieldCode]?.value ?? '').trim();
}

/**
 * 原価マスタ1件分の genka_lookup_name 生成
 */
function buildLookupName(genkaCode, genkaName) {
  return `${genkaCode}${LOOKUP_SEP}${genkaName}`;
}

/**
 * 全レコード取得（limit/offset ページング）
 */
async function fetchAllGenkaRecords() {
  const all = [];
  let offset = 0;

  while (true) {
    const query = `order by $id asc limit ${FETCH_LIMIT} offset ${offset}`;
    const url =
      `${apiUrl('records')}` +
      `?app=${encodeURIComponent(String(GENKA_MASTER_APP_ID))}` +
      `&query=${encodeURIComponent(query)}`;

    console.log(`[GET] records offset=${offset} limit=${FETCH_LIMIT}`);

    const resp = await axios.get(url, { headers: getHeaders() });
    const records = resp.data.records || [];
    all.push(...records);

    if (records.length < FETCH_LIMIT) break;
    offset += FETCH_LIMIT;
  }

  return all;
}

/**
 * 更新用ペイロードを組み立て。スキップは呼び出し側集計
 */
function planUpdates(records) {
  const updates = [];
  const skipped = { emptyCodeOrName: 0, alreadySet: 0 };

  for (const rec of records) {
    const id = String(rec?.$id?.value ?? '');
    const code = fieldText(rec, FIELDS.code);
    const name = fieldText(rec, FIELDS.name);
    const current = fieldText(rec, FIELDS.lookupName);
    const next = buildLookupName(code, name);

    if (!code || !name) {
      skipped.emptyCodeOrName += 1;
      continue;
    }
    if (current === next) {
      skipped.alreadySet += 1;
      continue;
    }

    updates.push({
      id,
      next,
      record: {
        [FIELDS.lookupName]: { value: next },
      },
    });
  }

  return { updates, skipped };
}

/**
 * 100件ずつ PUT /k/v1/records.json
 */
async function putRecordsInChunks(updates) {
  const total = updates.length;
  for (let i = 0; i < total; i += UPDATE_LIMIT) {
    const chunk = updates.slice(i, i + UPDATE_LIMIT);
    const from = i + 1;
    const to = i + chunk.length;
    const ids = chunk.map((u) => u.id).join(', ');

    console.log(
      `[PUT] ${from}-${to} / ${total} (レコード番号: ${ids})`,
    );

    try {
      const resp = await axios({
        method: 'put',
        url: apiUrl('records'),
        headers: putHeaders(),
        data: {
          app: GENKA_MASTER_APP_ID,
          records: chunk.map((u) => ({
            id: u.id,
            record: u.record,
          })),
        },
      });
      console.log(`[PUT] 成功: revision=${JSON.stringify(resp.data?.revision ?? '')}`);
    } catch (e) {
      const recNums = chunk.map((u) => u.id);
      if (e.response) {
        console.error(`[PUT] 失敗 (対象レコード番号: ${recNums.join(', ')})`);
        console.error('STATUS =', e.response.status);
        console.error('DATA =', JSON.stringify(e.response.data, null, 2));
      } else {
        console.error(
          `[PUT] 失敗 (対象レコード番号: ${recNums.join(', ')})`,
          e.message || e,
        );
      }
      throw e;
    }
  }
}

function printDryRunSummary({ updates, skipped, allCount }) {
  console.log('--- DRY-RUN (更新は行いません) ---');
  console.log(`全レコード件数: ${allCount}`);
  console.log(
    `スキップ(コード/名のいずれか空): ${skipped.emptyCodeOrName} 件`,
  );
  console.log(`スキップ(既に同じ値): ${skipped.alreadySet} 件`);
  console.log(`更新予定: ${updates.length} 件`);
  console.log('--- 更新予定の先頭 20 件 ---');
  const head = updates.slice(0, 20);
  for (const u of head) {
    console.log(`  レコード番号 ${u.id} → ${u.next}`);
  }
  if (updates.length > 20) {
    console.log(`  ... 他 ${updates.length - 20} 件`);
  }
}

async function main() {
  if (!BASE_URL) {
    throw new Error(`KINTONE_BASE_URL が未設定です (.env.${envName})`);
  }
  if (!getHeaders()) {
    throw new Error(
      `認証ができません。次のいずれかを .env.${envName} に設定してください:\n` +
        `  - KINTONE_API_TOKEN_${GENKA_MASTER_APP_ID} (推奨)\n` +
        '  - または KINTONE_USERNAME と KINTONE_PASSWORD',
    );
  }

  console.log(`env = ${envName}`);
  console.log('BASE_URL =', BASE_URL);
  console.log('GUEST_SPACE_ID =', GUEST_SPACE_ID || '(none)');
  console.log('APP_ID =', GENKA_MASTER_APP_ID, '(', 'GENKA_MASTER_APP_ID', ')');
  console.log('DRY_RUN =', DRY_RUN);

  console.log('原価マスタ レコード取得中...');
  const allRecords = await fetchAllGenkaRecords();
  const allCount = allRecords.length;
  console.log(`取得件数: ${allCount}`);

  const { updates, skipped } = planUpdates(allRecords);

  if (DRY_RUN) {
    printDryRunSummary({ updates, skipped, allCount });
    console.log('DRY-RUN 完了');
    return;
  }

  console.log('スキップ(コード/名空):', skipped.emptyCodeOrName, '件');
  console.log('スキップ(既に同じ値):', skipped.alreadySet, '件');
  console.log('更新対象:', updates.length, '件');

  if (updates.length === 0) {
    console.log('更新するレコードはありません。完了');
    return;
  }

  await putRecordsInChunks(updates);
  console.log('全件の更新が完了しました');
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
