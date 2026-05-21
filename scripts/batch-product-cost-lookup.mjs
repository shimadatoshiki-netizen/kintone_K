/**
 * 商品マスタ: 原価内訳_T 各行の genka_lookup_name_inT = 原価コード + 全角「｜」+ 原価名
 * アプリ ID: dev → 303 / prod → 86
 * Usage: node scripts/batch-product-cost-lookup.mjs <dev|prod> [--dry-run]
 */
import path from 'node:path';
import axios from 'axios';
import dotenv from 'dotenv';

/** dev: 303 / prod: 86（見積から参照する商品マスタ） */
const PRODUCT_MASTER_APP_IDS = {
  dev: 303,
  prod: 86,
};
/** lookup 参照検証で必要になる原価マスタアプリ番号（import-master-data と同一の dev/prod） */
const COST_MASTER_APP_IDS = {
  dev: 307,
  prod: 212,
};
const SUBTABLE = '原価内訳_T';
const SUB_FIELDS = {
  code: '原価コード',
  name: '原価名',
  lookupInT: 'genka_lookup_name_inT',
};
/** サブテーブル内の計算フィールド（PUT 時に指定不可） */
const SUBTABLE_OMIT_ON_PUT = new Set(['小計']);

const FETCH_LIMIT = 500;
const UPDATE_LIMIT = 100;
const LOOKUP_SEP = '｜';

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const posArgs = args.filter((a) => a !== '--dry-run');
const envName = posArgs[0];

function printUsage() {
  console.error(
    '使い方: node scripts/batch-product-cost-lookup.mjs <dev|prod> [--dry-run]',
  );
}

if (envName !== 'dev' && envName !== 'prod') {
  printUsage();
  process.exit(1);
}

dotenv.config({ path: path.resolve(process.cwd(), `.env.${envName}`) });

const PRODUCT_MASTER_APP_ID = PRODUCT_MASTER_APP_IDS[envName];
if (PRODUCT_MASTER_APP_ID == null) {
  console.error('PRODUCT_MASTER_APP_IDS に未定義の env:', envName);
  process.exit(1);
}

const BASE_URL = String(process.env.KINTONE_BASE_URL || '').replace(/\/+$/, '');
const GUEST_SPACE_ID = process.env.KINTONE_GUEST_SPACE_ID || '';
const KINTONE_USERNAME = process.env.KINTONE_USERNAME;
const KINTONE_PASSWORD = process.env.KINTONE_PASSWORD;

const COST_MASTER_APP_ID = COST_MASTER_APP_IDS[envName];

function trimmedApiToken(appIdStr) {
  const raw = process.env[`KINTONE_API_TOKEN_${String(appIdStr)}`];
  return typeof raw === 'string' ? raw.trim() : '';
}

/**
 * ルックアップ検証が参照アプリまで読めるよう、商品マスタ・原価マスタのアプリ両方の API トークンを結合する。
 */
function commaSeparatedTokensForCostLookupWrites() {
  const productId = String(PRODUCT_MASTER_APP_ID);
  const costId =
    COST_MASTER_APP_ID != null ? String(COST_MASTER_APP_ID) : null;
  const idsOrdered = [productId];
  if (costId && costId !== productId) {
    idsOrdered.push(costId);
  }

  const uniqueTokens = [];
  const tokenSeen = new Set();
  for (const aid of idsOrdered) {
    const tok = trimmedApiToken(aid);
    if (!tok || tokenSeen.has(tok)) {
      continue;
    }
    tokenSeen.add(tok);
    uniqueTokens.push(tok);
  }

  return {
    commaTokens: uniqueTokens.join(','),
    referencedAppIds: idsOrdered,
    distinctTokenCount: uniqueTokens.length,
  };
}

function warnIfCostLookupTokenMissing() {
  const costId = COST_MASTER_APP_ID;
  if (costId == null) {
    return;
  }
  if (!trimmedApiToken(costId)) {
    console.warn(
      `参照先原価 APP_ID=${costId} の KINTONE_API_TOKEN_${costId} が未定義です。lookup 更新で GAIA_LO04 が出る可能性があります。（トークン値はログに出力しません）`,
    );
  }
}

function logMultiTokenCommaHeader(pack) {
  if (pack.distinctTokenCount <= 1) {
    return;
  }
  console.log(
    `X-Cybozu-API-Token: 複数アプリ権限をカンマで連結しました (APP_ID順: ${pack.referencedAppIds.join(', ')}) （トークン値はログに出力しません）`,
  );
}

function buildAuthHeaders(contentTypeJson = false) {
  const headers = { Accept: 'application/json' };
  if (contentTypeJson) {
    headers['Content-Type'] = 'application/json';
  }

  const pack = commaSeparatedTokensForCostLookupWrites();

  if (pack.commaTokens) {
    headers['X-Cybozu-API-Token'] = pack.commaTokens;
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

function fieldTextInRow(rowValue, fieldCode) {
  return String(rowValue?.[fieldCode]?.value ?? '').trim();
}

function buildLookupName(code, name) {
  return `${code}${LOOKUP_SEP}${name}`;
}

/**
 * サブテーブル1行分を PUT 用に整形（計算フィールドを除く）
 */
function rowValueForPut(rowValue) {
  const out = {};
  for (const k of Object.keys(rowValue)) {
    if (SUBTABLE_OMIT_ON_PUT.has(k)) continue;
    out[k] = rowValue[k];
  }
  return out;
}

/**
 * 1レコード分の 原価内訳_T を更新。変更なしなら null
 * @returns {{ id: string, record: object } | null }
 */
function buildOneRecordUpdate(rec) {
  const id = String(rec?.$id?.value ?? '');
  const sub = rec?.[SUBTABLE];
  const rows = sub?.value;
  if (!Array.isArray(rows) || rows.length === 0) {
    return null;
  }

  let anyRowChanged = false;
  const newRows = rows.map((row) => {
    const v = row.value || {};
    const code = fieldTextInRow(v, SUB_FIELDS.code);
    const name = fieldTextInRow(v, SUB_FIELDS.name);
    if (!code || !name) {
      return { id: row.id, value: rowValueForPut({ ...v }) };
    }
    const current = fieldTextInRow(v, SUB_FIELDS.lookupInT);
    const next = buildLookupName(code, name);
    if (current === next) {
      return { id: row.id, value: rowValueForPut({ ...v }) };
    }
    anyRowChanged = true;
    const merged = { ...v, [SUB_FIELDS.lookupInT]: { value: next } };
    return {
      id: row.id,
      value: rowValueForPut(merged),
    };
  });

  if (!anyRowChanged) {
    return null;
  }

  return {
    id,
    record: {
      [SUBTABLE]: { value: newRows },
    },
  };
}

/**
 * ドライラン表示用: 先頭数件の人間向け1行サマリ
 */
function formatRecordPreview(rec) {
  const id = String(rec?.$id?.value ?? '');
  const sub = rec?.[SUBTABLE];
  const rows = sub?.value;
  if (!Array.isArray(rows)) return [];
  const lines = [];
  for (const row of rows) {
    const v = row.value || {};
    const code = fieldTextInRow(v, SUB_FIELDS.code);
    const name = fieldTextInRow(v, SUB_FIELDS.name);
    if (!code || !name) continue;
    const current = fieldTextInRow(v, SUB_FIELDS.lookupInT);
    const next = buildLookupName(code, name);
    if (current === next) continue;
    lines.push(
      `  行 id=${row.id} … ${next}`,
    );
  }
  if (lines.length === 0) return [];
  return [`レコード ${id}:`, ...lines];
}

async function fetchAllProductRecords() {
  const all = [];
  let offset = 0;

  while (true) {
    const query = `order by $id asc limit ${FETCH_LIMIT} offset ${offset}`;
    const url =
      `${apiUrl('records')}` +
      `?app=${encodeURIComponent(String(PRODUCT_MASTER_APP_ID))}` +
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

function collectUpdates(allRecords) {
  const updates = [];
  for (const rec of allRecords) {
    const u = buildOneRecordUpdate(rec);
    if (u) {
      updates.push(u);
    }
  }
  return updates;
}

async function putRecordsInChunks(updates) {
  const total = updates.length;
  for (let i = 0; i < total; i += UPDATE_LIMIT) {
    const chunk = updates.slice(i, i + UPDATE_LIMIT);
    const from = i + 1;
    const to = i + chunk.length;
    const ids = chunk.map((u) => u.id).join(', ');

    console.log(
      `[PUT] レコード ${from}-${to} / ${total} (レコード番号: ${ids})`,
    );

    try {
      const resp = await axios({
        method: 'put',
        url: apiUrl('records'),
        headers: putHeaders(),
        data: {
          app: PRODUCT_MASTER_APP_ID,
          records: chunk.map((u) => ({
            id: u.id,
            record: u.record,
          })),
        },
      });
      console.log(
        `[PUT] 成功: revision=${JSON.stringify(resp.data?.revision ?? '')}`,
      );
    } catch (e) {
      const recNums = chunk.map((u) => u.id);
      if (e.response) {
        console.error(
          `[PUT] 失敗 (対象レコード番号: ${recNums.join(', ')})`,
        );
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

function printDryRun(updates, allRecordCount, allRecords) {
  const byId = new Map(
    allRecords.map((r) => [String(r?.$id?.value ?? ''), r]),
  );

  console.log('--- DRY-RUN (更新は行いません) ---');
  console.log(`全レコード件数: ${allRecordCount}`);
  console.log(
    `更新予定（原価内訳_T に genka_lookup_name_inT 変更のある）レコード数: ${updates.length} 件`,
  );
  console.log('--- 更新予定の先頭 20 レコード（行は各レコード最大 6 行まで、超過分は省略）---');
  const MAX_REC_IN_PREVIEW = 20;
  const MAX_ROW_LINES_PER_REC = 6;
  for (let i = 0; i < Math.min(MAX_REC_IN_PREVIEW, updates.length); i += 1) {
    const u = updates[i];
    const rec = byId.get(String(u.id));
    const block = rec ? formatRecordPreview(rec) : [
      `レコード ${u.id}: （元データ表示不可）`,
    ];
    if (block.length === 0) {
      continue;
    }
    const [head, ...rest] = block;
    const body = rest;
    const shown = body.slice(0, MAX_ROW_LINES_PER_REC);
    const restCount = body.length - shown.length;
    console.log(head);
    for (const line of shown) {
      console.log(line);
    }
    if (restCount > 0) {
      console.log(`  ... 他 ${restCount} 行（このレコード内）`);
    }
    if (i < Math.min(MAX_REC_IN_PREVIEW, updates.length) - 1) {
      console.log('');
    }
  }
  if (updates.length > 20) {
    console.log(`... 他 ${updates.length - 20} レコード`);
  }
  console.log('DRY-RUN 完了');
}

async function main() {
  if (!BASE_URL) {
    throw new Error(`KINTONE_BASE_URL が未設定です (.env.${envName})`);
  }
  if (!getHeaders()) {
    throw new Error(
      `認証ができません。次のいずれかを .env.${envName} に設定してください:\n` +
        `  - KINTONE_API_TOKEN_${PRODUCT_MASTER_APP_ID}` +
        (COST_MASTER_APP_ID != null
          ? `\n  - （lookup検証で推奨）KINTONE_API_TOKEN_${COST_MASTER_APP_ID}`
          : '') +
        '\n  - または KINTONE_USERNAME と KINTONE_PASSWORD',
    );
  }

  warnIfCostLookupTokenMissing();
  logMultiTokenCommaHeader(commaSeparatedTokensForCostLookupWrites());

  console.log(`env = ${envName}`);
  console.log('BASE_URL =', BASE_URL);
  console.log('GUEST_SPACE_ID =', GUEST_SPACE_ID || '(none)');
  console.log('APP_ID =', PRODUCT_MASTER_APP_ID);
  console.log('SUBTABLE =', SUBTABLE);
  console.log('DRY_RUN =', DRY_RUN);

  console.log('商品マスタ レコード取得中...');
  const allRecords = await fetchAllProductRecords();
  const allCount = allRecords.length;
  console.log(`取得件数: ${allCount}`);

  const updates = collectUpdates(allRecords);

  if (DRY_RUN) {
    printDryRun(updates, allCount, allRecords);
    return;
  }

  console.log('更新対象レコード数:', updates.length, '件');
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
