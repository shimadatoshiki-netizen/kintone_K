#!/usr/bin/env node
/**
 * 工事報告の全レコードを元に、カルテへ工事ID単位で upsert する手動バッチ
 *
 * Usage:
 *   node scripts/sync-karte-from-workreport.mjs dev --dry-run
 *   node scripts/sync-karte-from-workreport.mjs dev --apply
 *   node scripts/sync-karte-from-workreport.mjs prod --dry-run
 *   node scripts/sync-karte-from-workreport.mjs prod --apply
 */
import path from "node:path";
import axios from "axios";
import dotenv from "dotenv";
import readline from "node:readline/promises";

const FETCH_LIMIT = 500;
const WRITE_LIMIT = 100;

const APP_IDS = {
  dev: {
    workReport: 294,
    karte: 328,
  },
  prod: {
    workReport: 97,
    karte: 214,
  },
};

const KEY_FIELD = {
  karte: "工事ID",
  workReport: "工事ID",
};

/**
 * カルテ側へ同期するフィールド（手入力想定の 備考欄 / 顧客ID は対象外）
 * workReport: 工事報告アプリのフィールドコード
 */
const SYNC_FIELDS = [
  { karte: "工事ID", workReport: "工事ID", type: "number" },
  { karte: "顧客名", workReport: "顧客名", type: "text" },
  { karte: "フリガナ", workReport: "フリガナ", type: "text" },
  { karte: "郵便番号", workReport: "文字列__1行__7", type: "text" },
  { karte: "住所", workReport: "文字列__複数行__0", type: "text" },
  { karte: "電話番号", workReport: "電話番号", type: "text" },
];

const WORK_REPORT_FETCH_FIELDS = Array.from(
  new Set([
    "$id",
    KEY_FIELD.workReport,
    ...SYNC_FIELDS.map((item) => item.workReport),
  ]),
);

const args = process.argv.slice(2);
const envName = args[0];
const dryRun = args.includes("--dry-run");
const apply = args.includes("--apply");

function printUsage() {
  console.error("使い方: node scripts/sync-karte-from-workreport.mjs <dev|prod> --dry-run");
  console.error("        node scripts/sync-karte-from-workreport.mjs <dev|prod> --apply");
}

if ((envName !== "dev" && envName !== "prod") || dryRun === apply) {
  printUsage();
  process.exit(1);
}

dotenv.config({ path: path.resolve(process.cwd(), `.env.${envName}`), quiet: true });

const appIds = APP_IDS[envName];
if (!appIds) {
  console.error("未対応の env:", envName);
  process.exit(1);
}

const baseUrl = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
const guestSpaceId = process.env.KINTONE_GUEST_SPACE_ID || "";
const username = process.env.KINTONE_USERNAME || "";
const password = process.env.KINTONE_PASSWORD || "";

async function confirmProdApplyIfNeeded() {
  if (!apply || envName !== "prod") {
    return;
  }

  console.log("[WARNING] prod 環境へカルテ一括反映します。");
  console.log("先に --dry-run で件数・サンプルを確認済みであることを前提とします。");
  console.log("--------------------------------");

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    const answer = await rl.question('続行するには "PROD_APPLY" と入力してください:\n');
    if (answer.trim() !== "PROD_APPLY") {
      console.error("中止しました。入力が「PROD_APPLY」と一致しません。");
      process.exit(1);
    }
  } finally {
    rl.close();
  }
}

function apiPath(name) {
  if (guestSpaceId) {
    return `/k/guest/${encodeURIComponent(guestSpaceId)}/v1/${name}.json`;
  }
  return `/k/v1/${name}.json`;
}

function apiUrl(name) {
  return `${baseUrl}${apiPath(name)}`;
}

function trimmedToken(appId) {
  const raw = process.env[`KINTONE_API_TOKEN_${appId}`];
  return typeof raw === "string" ? raw.trim() : "";
}

function buildHeaders(json = false) {
  const headers = { Accept: "application/json" };
  if (json) {
    headers["Content-Type"] = "application/json";
  }

  const tokens = [appIds.karte, appIds.workReport]
    .map((appId) => trimmedToken(appId))
    .filter(Boolean);

  const uniqueTokens = [...new Set(tokens)];
  if (uniqueTokens.length) {
    headers["X-Cybozu-API-Token"] = uniqueTokens.join(",");
    return headers;
  }

  if (username && password) {
    headers["X-Cybozu-Authorization"] = Buffer.from(
      `${username}:${password}`,
    ).toString("base64");
    return headers;
  }

  return null;
}

function fieldText(record, fieldCode) {
  return String(record?.[fieldCode]?.value ?? "").trim();
}

function normalizeConstructionId(value) {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (!/^\d+(\.\d+)?$/.test(text)) return "";
  return text;
}

function toKintoneFieldValue(type, value) {
  if (type === "number") {
    return { value: String(value) };
  }
  return { value: String(value) };
}

function buildKarteRecordFromWorkReport(workReportRecord) {
  const record = {};

  for (const mapping of SYNC_FIELDS) {
    const rawValue = fieldText(workReportRecord, mapping.workReport);
    if (!rawValue) continue;
    record[mapping.karte] = toKintoneFieldValue(mapping.type, rawValue);
  }

  return record;
}

async function fetchAllRecords(appId, fields, label) {
  const all = [];
  let offset = 0;

  while (true) {
    const query = `order by $id asc limit ${FETCH_LIMIT} offset ${offset}`;
    const params = new URLSearchParams();
    params.set("app", String(appId));
    params.set("query", query);
    fields.forEach((fieldCode, index) => {
      params.set(`fields[${index}]`, fieldCode);
    });

    console.log(`${label}: 取得 offset=${offset}`);
    const resp = await axios.get(`${apiUrl("records")}?${params.toString()}`, {
      headers: buildHeaders(false),
    });

    const records = resp.data.records || [];
    all.push(...records);

    if (records.length < FETCH_LIMIT) {
      break;
    }
    offset += FETCH_LIMIT;
  }

  return all;
}

function groupWorkReportsByConstructionId(workReportRecords) {
  const grouped = new Map();
  const skipped = [];

  for (const record of workReportRecords) {
    const constructionId = normalizeConstructionId(
      fieldText(record, KEY_FIELD.workReport),
    );

    if (!constructionId) {
      skipped.push({
        workReportId: fieldText(record, "$id"),
        reason: "工事IDが空または不正",
      });
      continue;
    }

    if (grouped.has(constructionId)) {
      const prev = grouped.get(constructionId);
      skipped.push({
        workReportId: fieldText(record, "$id"),
        constructionId,
        reason: `工事ID重複（先勝ち: 294/$id=${prev.workReportId}）`,
      });
      continue;
    }

    grouped.set(constructionId, {
      constructionId,
      workReportId: fieldText(record, "$id"),
      record,
    });
  }

  return { grouped, skipped };
}

function buildKarteKeyMap(karteRecords) {
  const keyToId = new Map();
  const duplicateKeys = [];

  for (const record of karteRecords) {
    const constructionId = normalizeConstructionId(
      fieldText(record, KEY_FIELD.karte),
    );
    const recordId = fieldText(record, "$id");
    if (!constructionId || !recordId) continue;

    if (keyToId.has(constructionId)) {
      duplicateKeys.push({
        constructionId,
        recordIds: [keyToId.get(constructionId), recordId],
      });
      continue;
    }

    keyToId.set(constructionId, recordId);
  }

  return { keyToId, duplicateKeys };
}

function planSync(workReportGroups, keyToId) {
  const additions = [];
  const updates = [];
  const skipped = [];

  for (const item of workReportGroups.values()) {
    const payload = buildKarteRecordFromWorkReport(item.record);
    if (!payload[KEY_FIELD.karte]) {
      skipped.push({
        constructionId: item.constructionId,
        workReportId: item.workReportId,
        reason: "328投入用フィールドが空",
      });
      continue;
    }

    const existingId = keyToId.get(item.constructionId);
    if (existingId) {
      updates.push({
        constructionId: item.constructionId,
        workReportId: item.workReportId,
        id: existingId,
        record: payload,
      });
    } else {
      additions.push({
        constructionId: item.constructionId,
        workReportId: item.workReportId,
        record: payload,
      });
    }
  }

  return { additions, updates, skipped };
}

async function postRecordsInChunks(records) {
  for (let i = 0; i < records.length; i += WRITE_LIMIT) {
    const chunk = records.slice(i, i + WRITE_LIMIT);
    console.log(`[POST] ${i + 1}-${i + chunk.length} / ${records.length}`);
    await axios.post(
      apiUrl("records"),
      {
        app: appIds.karte,
        records: chunk.map((item) => item.record),
      },
      { headers: buildHeaders(true) },
    );
  }
}

async function putRecordsInChunks(records) {
  for (let i = 0; i < records.length; i += WRITE_LIMIT) {
    const chunk = records.slice(i, i + WRITE_LIMIT);
    console.log(`[PUT] ${i + 1}-${i + chunk.length} / ${records.length}`);
    await axios.put(
      apiUrl("records"),
      {
        app: appIds.karte,
        records: chunk.map((item) => ({
          id: item.id,
          record: item.record,
        })),
      },
      { headers: buildHeaders(true) },
    );
  }
}

function printSamples(plan) {
  const sampleCount = 3;
  console.log("--- 新規作成サンプル ---");
  plan.additions.slice(0, sampleCount).forEach((item) => {
    console.log(
      JSON.stringify(
        {
          constructionId: item.constructionId,
          workReportId: item.workReportId,
          record: item.record,
        },
        null,
        2,
      ),
    );
  });

  console.log("--- 更新サンプル ---");
  plan.updates.slice(0, sampleCount).forEach((item) => {
    console.log(
      JSON.stringify(
        {
          constructionId: item.constructionId,
          workReportId: item.workReportId,
          karteId: item.id,
          record: item.record,
        },
        null,
        2,
      ),
    );
  });
}

async function main() {
  const headers = buildHeaders(false);
  if (!headers) {
    console.error(
      `認証情報がありません。KINTONE_API_TOKEN_${appIds.workReport} / KINTONE_API_TOKEN_${appIds.karte} または KINTONE_USERNAME / KINTONE_PASSWORD を設定してください。`,
    );
    process.exit(1);
  }

  if (!baseUrl) {
    console.error("KINTONE_BASE_URL が未設定です");
    process.exit(1);
  }

  await confirmProdApplyIfNeeded();

  console.log(
    `=== カルテ一括生成（${appIds.workReport} -> ${appIds.karte}） ===`,
  );
  console.log("env:", envName);
  console.log("mode:", dryRun ? "dry-run" : "apply");
  console.log("workReport app:", appIds.workReport);
  console.log("karte app:", appIds.karte);

  if (envName === "prod" && dryRun) {
    console.log("[推奨] prod は必ず dry-run で件数・サンプルを確認してから --apply してください。");
  }

  const workReportRecords = await fetchAllRecords(
    appIds.workReport,
    WORK_REPORT_FETCH_FIELDS,
    `${appIds.workReport}工事報告`,
  );
  const karteRecords = await fetchAllRecords(
    appIds.karte,
    ["$id", KEY_FIELD.karte],
    `${appIds.karte}カルテ`,
  );

  const { grouped, skipped: workReportSkipped } =
    groupWorkReportsByConstructionId(workReportRecords);
  const { keyToId, duplicateKeys } = buildKarteKeyMap(karteRecords);
  const plan = planSync(grouped, keyToId);

  console.log("--- 集計 ---");
  console.log(`${appIds.workReport} 総件数:`, workReportRecords.length);
  console.log(`${appIds.workReport} 有効工事ID件数:`, grouped.size);
  console.log(`${appIds.workReport} スキップ件数:`, workReportSkipped.length);
  console.log(`${appIds.karte} 既存件数:`, karteRecords.length);
  console.log(`${appIds.karte} 工事ID重複件数:`, duplicateKeys.length);
  console.log("新規作成予定:", plan.additions.length);
  console.log("更新予定:", plan.updates.length);
  console.log("投入スキップ:", plan.skipped.length);

  if (workReportSkipped.length) {
    console.log(`--- ${appIds.workReport} スキップ例 ---`);
    workReportSkipped.slice(0, 5).forEach((item) => console.log(item));
  }

  if (duplicateKeys.length) {
    console.warn(`--- ${appIds.karte} 工事ID重複（要手動確認） ---`);
    duplicateKeys.slice(0, 5).forEach((item) => console.warn(item));
  }

  printSamples(plan);

  if (dryRun) {
    console.log("dry-run のため更新は行いません。");
    return;
  }

  if (plan.additions.length) {
    await postRecordsInChunks(plan.additions);
  }
  if (plan.updates.length) {
    await putRecordsInChunks(plan.updates);
  }

  console.log("apply 完了");
}

main().catch((error) => {
  const data = error?.response?.data;
  console.error("実行失敗:", data || error.message || error);
  process.exit(1);
});
