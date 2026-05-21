#!/usr/bin/env node
import axios from "axios";
import dotenv from "dotenv";
import {
  existsSync,
  readFileSync,
} from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { TextDecoder } from "node:util";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");

const FETCH_LIMIT = 500;
const WRITE_LIMIT = 100;

const READONLY_TYPES = new Set([
  "RECORD_NUMBER",
  "CREATOR",
  "CREATED_TIME",
  "MODIFIER",
  "UPDATED_TIME",
  "STATUS",
  "STATUS_ASSIGNEE",
  "CATEGORY",
  "CALC",
]);

const targets = [
  {
    name: "原価マスタ",
    appIdEnvNames: [
      "KINTONE_APP_ID_GENKA_MASTER",
      "KINTONE_APP_ID_COST_MASTER",
      "KINTONE_GENKA_MASTER_APP_ID",
      "KINTONE_COST_MASTER_APP_ID",
      "GENKA_MASTER_APP_ID",
      "COST_MASTER_APP_ID",
    ],
    localAppDir: path.join(repoRoot, "apps", "dev", "307_原価マスタ"),
    csvPath: path.join(repoRoot, "master-data", "export", "原価マスタ_読込用_最低保証列追加.csv"),
    keyCsvColumn: "原価コード",
    keyFieldCode: "genka_code",
    pseudoColumns: new Set(),
  },
  {
    name: "商品マスタ",
    appIdEnvNames: [
      "KINTONE_APP_ID_PRODUCT_MASTER",
      "KINTONE_APP_ID_SHOHIN_MASTER",
      "KINTONE_PRODUCT_MASTER_APP_ID",
      "KINTONE_SHOHIN_MASTER_APP_ID",
      "PRODUCT_MASTER_APP_ID",
      "SHOHIN_MASTER_APP_ID",
    ],
    localAppDir: path.join(repoRoot, "apps", "dev", "303_商品マスタ"),
    csvPath: path.join(
      repoRoot,
      "master-data",
      "export",
      "商品マスタ_読込用_原価コードlookup版_最低保証列追加.csv",
    ),
    keyCsvColumn: "商品コード",
    keyFieldCode: "文字列__1行_",
    subtableCode: "原価内訳_T",
    pseudoColumns: new Set(["レコードの開始行"]),
    subtableColumnMap: {
      "原価コード": "原価コード",
      "原価名": "原価名",
      "諸雑費等分類": "諸雑費等分類",
      "単位.1": "単位",
      "原価単価": "原価単価",
      "数量": "数量",
      "小計": "小計",
      "備考.1": "備考",
    },
  },
];

function getCostMasterTarget() {

  const t = targets.find((tr) => tr.name === "原価マスタ");

  if (!t) {


    throw new Error("targets に 原価マスタ がありません（内部構成エラー）。");


  }

  return t;

}

const VALID_ENV_NAMES = new Set(["dev", "prod"]);

function printUsage() {
  console.error("使い方: node scripts/import-master-data.mjs <dev|prod> --dry-run");
  console.error("        node scripts/import-master-data.mjs <dev|prod> --apply");
}

const args = process.argv.slice(2);
const envName = args[0];
const dryRun = args.includes("--dry-run");
const apply = args.includes("--apply");

if (!VALID_ENV_NAMES.has(envName) || dryRun === apply) {
  printUsage();
  process.exit(1);
}

dotenv.config({ path: path.join(repoRoot, `.env.${envName}`), quiet: true });

const baseUrl = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
const guestSpaceId = process.env.KINTONE_GUEST_SPACE_ID || "";
const username = process.env.KINTONE_USERNAME || "";
const password = process.env.KINTONE_PASSWORD || "";

/** prod + --apply のときのみユーザー確認（一致しなければ反映しない）。 */
async function confirmProdApplyIfNeeded() {
  if (!apply || envName !== "prod") {
    return;
  }

  console.log("[推奨] prod へ反映する前に次を確認してください。");
  console.log("- master-data / export の状態を記録・アーカイブしておく（例: npm run build:master で archive が取れる場合は事前に実行）");
  console.log("- 反映対象との差分が意図どおりか（例: npm run diff:master）");
  console.log("- 障害時の復旧・ロールバック手段（CSV 復元、kintone バックアップ等）が用意できているか");
  console.log("--------------------------------");
  console.log("[WARNING]");
  console.log("prod環境へ反映します。");

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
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

function displayPath(filePath) {
  return path.relative(repoRoot, filePath).split(path.sep).join("/");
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

function trimmedApiTokenForApp(appIdStr) {

  const raw = process.env[`KINTONE_API_TOKEN_${String(appIdStr)}`];

  return typeof raw === "string" ? raw.trim() : "";
}

/**
 * 商品マスタの lookup 検証などのため、関連アプリの API トークンをメインのアプリトークンに結合できる。
 */


function commaSeparatedTokensForLookupSupport(importTarget, primaryAppId) {

  const primary = String(primaryAppId);

  const appIdsOrdered = [primary];

  if (importTarget.name === "商品マスタ") {

    const costAppIdStr = String(resolveAppId(getCostMasterTarget()).appId);

    if (costAppIdStr !== primary) {


      appIdsOrdered.push(costAppIdStr);


    }


  }



  const uniqueTokens = [];

  const tokenSeen = new Set();


  for (const aid of appIdsOrdered) {

    const tok = trimmedApiTokenForApp(aid);

    if (!tok || tokenSeen.has(tok)) {


      continue;


    }

    tokenSeen.add(tok);


    uniqueTokens.push(tok);


  }



  return {

    commaTokens: uniqueTokens.join(","),

    referencedAppIds: appIdsOrdered,

    lookupReferencedAppIds: importTarget.name === "商品マスタ" ? appIdsOrdered.slice(1) : [],


  };

}

function warnIfProductLookupTokensMissing(importTarget, primaryAppId) {

  if (importTarget.name !== "商品マスタ") {


    return;


  }

  for (const refId of commaSeparatedTokensForLookupSupport(importTarget, primaryAppId).lookupReferencedAppIds) {


    if (!trimmedApiTokenForApp(refId)) {


      console.warn(


        `${importTarget.name}: 参照先原価 APP_ID=${refId} の ` +


          `KINTONE_API_TOKEN_${refId} が未定義です。lookup 検証で GAIA_LO04 となる場合がありますが、トークン値はログに出力しません。`,
      );


    }


  }

}

function noteProductMultiApiToken(importTarget, primaryAppId, commaSeparated) {

  if (importTarget.name !== "商品マスタ" || !commaSeparated.includes(",")) {


    return;


  }



  const ids = commaSeparatedTokensForLookupSupport(importTarget, primaryAppId).referencedAppIds;



  console.log(


    `${importTarget.name}: X-Cybozu-API-Token に複数アプリ権限をカンマで連結しました (APP_ID順: ${ids.join(", ")}) （トークン値はログに出力しません）`,
  );


}

function buildHeaders(appId, json = false, importTarget = null) {

  const headers = { Accept: "application/json" };

  if (json) {

    headers["Content-Type"] = "application/json";

  }



  const importTgt = importTarget || { name: "" };

  const pack = commaSeparatedTokensForLookupSupport(importTgt, appId);



  if (pack.commaTokens) {

    headers["X-Cybozu-API-Token"] = pack.commaTokens;


  }


 else if (username && password) {

    headers["X-Cybozu-Authorization"] = Buffer.from(`${username}:${password}`).toString("base64");

  } else {

    return null;

  }



  return headers;

}



function decodeCsv(buffer) {
  const candidates = ["utf-8", "shift_jis"];
  let best = null;

  for (const encoding of candidates) {
    try {
      const text = new TextDecoder(encoding).decode(buffer);
      const replacementCount = [...text].filter((char) => char === "\uFFFD").length;
      if (!best || replacementCount < best.replacementCount) {
        best = { text, replacementCount };
      }
    } catch {
      // Some Node builds may not expose every encoding label.
    }
  }

  return (best?.text ?? buffer.toString("utf8")).replace(/^\uFEFF/, "");
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (inQuotes) {
      if (char === "\"") {
        if (text[i + 1] === "\"") {
          cell += "\"";
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
      continue;
    }

    if (char === "\"") {
      inQuotes = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\r" || char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      if (char === "\r" && text[i + 1] === "\n") {
        i += 1;
      }
    } else {
      cell += char;
    }
  }

  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

function makeUniqueHeaders(rawHeaders) {
  const counts = new Map();
  return rawHeaders.map((header, index) => {
    const base = header.replace(/^\uFEFF/, "").trim() || `__empty_header_${index + 1}`;
    const count = (counts.get(base) ?? 0) + 1;
    counts.set(base, count);
    return count === 1 ? base : `${base}__${count}`;
  });
}

function readCsv(filePath) {
  const text = decodeCsv(readFileSync(filePath));
  const rows = parseCsvRows(text).filter((row) => row.some((cell) => cell !== ""));
  const headers = makeUniqueHeaders(rows.shift() ?? []);
  const records = rows.map((cells) => {
    const record = {};
    for (const [index, header] of headers.entries()) {
      record[header] = cells[index] ?? "";
    }
    return record;
  });
  return { headers, records };
}

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function resolveAppId(target) {
  for (const envNameCandidate of target.appIdEnvNames) {
    const value = process.env[envNameCandidate];
    if (value) {
      return { appId: value, source: envNameCandidate };
    }
  }

  throw new Error(
    `${target.name} のAPP IDが未定義です。.env.${envName} に ${target.appIdEnvNames.join(" または ")} を設定してください。`,
  );
}

function loadFields(target) {
  const fieldsPath = path.join(target.localAppDir, "fields.json");
  if (!existsSync(fieldsPath)) {
    throw new Error(`${target.name} のfields.jsonが見つかりません: ${displayPath(fieldsPath)}`);
  }
  return readJson(fieldsPath).properties || {};
}

function normalizeLabel(header) {
  return header.replace(/\[[^\]]+\]$/, "");
}

function splitMultiValue(value) {
  return String(value || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

function isTruthyCsvValue(value) {
  const text = String(value || "").trim().toLowerCase();
  return text === "true" || text === "1" || text === "yes" || text === "有効";
}

function normalizeNumber(value) {
  return String(value || "")
    .trim()
    .replace(/[,\s￥¥]/g, "");
}

function valueForField(field, rawValue, special = {}) {
  const value = String(rawValue ?? "").trim();

  if (field.type === "NUMBER") {
    return { value: normalizeNumber(value) };
  }
  if (field.type === "CHECK_BOX") {
    if (special.option) {
      return { value: isTruthyCsvValue(value) ? [special.option] : [] };
    }
    return { value: splitMultiValue(value) };
  }
  if (field.type === "MULTI_SELECT") {
    return { value: splitMultiValue(value) };
  }

  return { value };
}

function fieldLabelMap(fields) {
  const map = new Map();
  for (const field of Object.values(fields)) {
    if (!map.has(field.label)) {
      map.set(field.label, field);
    }
    if (!map.has(field.code)) {
      map.set(field.code, field);
    }
  }
  return map;
}

function logExcludedColumns(target, excluded) {
  if (excluded.length === 0) {
    return;
  }
  console.log(`${target.name}: 更新対象外列`);
  for (const item of excluded) {
    console.log(`- ${item.column}: ${item.reason}`);
  }
}

function buildFlatColumnMappings(target, headers, fields) {
  const labels = fieldLabelMap(fields);
  const excluded = [];
  const mappings = [];
  const subtableCsvColumns = new Set(Object.keys(target.subtableColumnMap || {}));

  for (const column of headers) {
    if (target.pseudoColumns.has(column)) {
      excluded.push({ column, reason: "CSV制御列のため除外" });
      continue;
    }
    if (subtableCsvColumns.has(column)) {
      continue;
    }

    const normalized = normalizeLabel(column);
    const field = labels.get(column) || labels.get(normalized);
    if (!field) {
      excluded.push({ column, reason: "対応するkintoneフィールドがありません" });
      continue;
    }
    if (field.type === "SUBTABLE") {
      excluded.push({ column, reason: "サブテーブル本体列のため除外" });
      continue;
    }
    if (READONLY_TYPES.has(field.type)) {
      excluded.push({ column, reason: `${field.type} はREST APIで直接更新しません` });
      continue;
    }

    const checkboxOptionMatch = column.match(/\[([^\]]+)\]$/);
    mappings.push({
      column,
      field,
      special: checkboxOptionMatch ? { option: checkboxOptionMatch[1] } : {},
    });
  }

  return { mappings, excluded };
}

function buildSubtableMappings(target, fields) {
  const excluded = [];
  const mappings = [];

  if (!target.subtableCode) {
    return { mappings, excluded, subtableField: null };
  }

  const subtableField = fields[target.subtableCode];
  if (!subtableField || subtableField.type !== "SUBTABLE") {
    throw new Error(`${target.name}: サブテーブル ${target.subtableCode} が見つかりません。`);
  }

  const subFields = subtableField.fields || {};
  for (const [column, subFieldCode] of Object.entries(target.subtableColumnMap)) {
    const field = subFields[subFieldCode];
    if (!field) {
      excluded.push({ column, reason: `サブテーブルフィールド ${subFieldCode} が見つかりません` });
      continue;
    }
    if (READONLY_TYPES.has(field.type)) {
      excluded.push({ column, reason: `${field.type} はREST APIで直接更新しません` });
      continue;
    }
    mappings.push({ column, field });
  }

  return { mappings, excluded, subtableField };
}

function groupCostRows(rows, target) {
  const seen = new Set();
  const records = [];
  const skipped = [];

  for (const row of rows) {
    const keyValue = String(row[target.keyCsvColumn] || "").trim();
    if (!keyValue) {
      skipped.push({ reason: "更新キーが空です" });
      continue;
    }
    if (seen.has(keyValue)) {
      skipped.push({ keyValue, reason: "CSV内でキーが重複しています" });
      continue;
    }
    seen.add(keyValue);
    records.push({ keyValue, rows: [row], mainRow: row });
  }

  return { records, skipped };
}

function groupProductRows(rows, target) {
  const groups = new Map();
  const skipped = [];
  let lastKey = "";

  for (const row of rows) {
    const ownKey = String(row[target.keyCsvColumn] || "").trim();
    const keyValue = ownKey || lastKey;
    if (!keyValue) {
      skipped.push({ reason: "更新キーが空です" });
      continue;
    }
    lastKey = keyValue;
    if (!groups.has(keyValue)) {
      groups.set(keyValue, { keyValue, rows: [], mainRow: row });
    }
    groups.get(keyValue).rows.push(row);
  }

  return { records: [...groups.values()], skipped };
}

function buildCostPayload(csvRecord, mappings, target, forUpdate) {
  const record = {};
  for (const { column, field, special } of mappings) {
    if (forUpdate && field.code === target.keyFieldCode) {
      continue;
    }
    record[field.code] = valueForField(field, csvRecord.mainRow[column], special);
  }
  return record;
}

function buildProductPayload(csvRecord, flatMappings, subtableMappings, target, forUpdate) {
  const record = {};

  for (const { column, field, special } of flatMappings) {
    if (forUpdate && field.code === target.keyFieldCode) {
      continue;
    }
    record[field.code] = valueForField(field, csvRecord.mainRow[column], special);
  }

  if (target.subtableCode && subtableMappings.length > 0) {
    const rows = [];
    for (const csvRow of csvRecord.rows) {
      const subRecord = {};
      for (const { column, field } of subtableMappings) {
        subRecord[field.code] = valueForField(field, csvRow[column]);
      }

      const hasValue = Object.values(subRecord).some((fieldValue) => String(fieldValue.value ?? "").trim() !== "");
      if (hasValue) {
        rows.push({ value: subRecord });
      }
    }

    if (rows.length > 0) {
      record[target.subtableCode] = { value: rows };
    }
  }

  return record;
}

function isEmptyPayload(record) {
  return Object.keys(record).length === 0;
}

function fieldText(record, fieldCode) {
  return String(record?.[fieldCode]?.value ?? "").trim();
}

/** 更新キー値 → kintone レコードID ($id) */
async function fetchKeyToRecordIdMap(target, appId, headers) {
  const keyToId = new Map();
  let offset = 0;

  while (true) {
    const query = `order by $id asc limit ${FETCH_LIMIT} offset ${offset}`;
    const params = new URLSearchParams();
    params.set("app", String(appId));
    params.set("query", query);
    params.set("fields[0]", "$id");
    params.set("fields[1]", target.keyFieldCode);

    console.log(`${target.name}: kintone既存レコード取得 offset=${offset}`);
    const resp = await axios.get(`${apiUrl("records")}?${params.toString()}`, { headers });
    const records = resp.data.records || [];

    for (const record of records) {
      const keyValue = fieldText(record, target.keyFieldCode);
      const id = String(record.$id?.value || "").trim();
      if (keyValue && id && !keyToId.has(keyValue)) {
        keyToId.set(keyValue, id);
      }
    }

    if (records.length < FETCH_LIMIT) {
      break;
    }
    offset += FETCH_LIMIT;
  }

  return keyToId;
}

function planImport({ target, csvRecords, csvSkipped, keyToRecordId, flatMappings, subtableMappings }) {
  const additions = [];
  const updates = [];
  const skipped = [...csvSkipped];

  for (const csvRecord of csvRecords) {
    const recordId = keyToRecordId.get(csvRecord.keyValue);
    const exists = Boolean(recordId);
    const record = target.subtableCode
      ? buildProductPayload(csvRecord, flatMappings, subtableMappings, target, exists)
      : buildCostPayload(csvRecord, flatMappings, target, exists);

    if (isEmptyPayload(record)) {
      skipped.push({ keyValue: csvRecord.keyValue, reason: "更新対象フィールドがありません" });
      continue;
    }

    if (exists) {
      updates.push({ keyValue: csvRecord.keyValue, id: recordId, record });
    } else {
      additions.push({ keyValue: csvRecord.keyValue, record });
    }
  }

  return { additions, updates, skipped };
}

async function postRecordsInChunks(target, appId, additions, headers) {
  for (let i = 0; i < additions.length; i += WRITE_LIMIT) {
    const chunk = additions.slice(i, i + WRITE_LIMIT);
    console.log(`${target.name}: [POST] ${i + 1}-${i + chunk.length} / ${additions.length}`);
    await axios.post(
      apiUrl("records"),
      {
        app: appId,
        records: chunk.map((item) => item.record),
      },
      { headers },
    );
  }
}

async function putRecordsInChunks(target, appId, updates, headers) {
  for (let i = 0; i < updates.length; i += WRITE_LIMIT) {
    const chunk = updates.slice(i, i + WRITE_LIMIT);
    console.log(`${target.name}: [PUT] ${i + 1}-${i + chunk.length} / ${updates.length}`);
    await axios.put(
      apiUrl("records"),
      {
        app: appId,
        records: chunk.map((item) => ({
          id: item.id,
          record: item.record,
        })),
      },
      { headers },
    );
  }
}

function printSummary(target, csvRowCount, csvRecordCount, keyToRecordIdSize, plan) {
  console.log(`--- ${target.name} ---`);
  console.log(`CSV件数: ${csvRowCount}`);
  console.log(`処理対象レコード件数: ${csvRecordCount}`);
  console.log(`kintone既存キー件数: ${keyToRecordIdSize}`);
  console.log(`追加予定件数: ${plan.additions.length}`);
  console.log(`更新予定件数: ${plan.updates.length}`);
  console.log(`スキップ件数: ${plan.skipped.length}`);
}

async function processTarget(target) {
  const { appId, source } = resolveAppId(target);
  const fields = loadFields(target);

  warnIfProductLookupTokensMissing(target, appId);
  const lookupAuthPack = commaSeparatedTokensForLookupSupport(target, appId);

  const getHeaders = buildHeaders(appId, false, target);
  const writeHeaders = buildHeaders(appId, true, target);

  if (!getHeaders || !writeHeaders) {
    throw new Error(
      `${target.name}: 認証情報が不足しています。KINTONE_API_TOKEN_${appId} または KINTONE_USERNAME / KINTONE_PASSWORD を .env.${envName} に設定してください。`,
    );
  }

  if (!existsSync(target.csvPath)) {
    throw new Error(`${target.name}: CSVが見つかりません: ${displayPath(target.csvPath)}`);
  }

  console.log(`${target.name}: APP_ID=${appId} (${source})`);
  noteProductMultiApiToken(target, appId, lookupAuthPack.commaTokens);
  console.log(`${target.name}: CSV=${displayPath(target.csvPath)}`);

  const csv = readCsv(target.csvPath);
  const { mappings: flatMappings, excluded: flatExcluded } = buildFlatColumnMappings(
    target,
    csv.headers,
    fields,
  );
  const {
    mappings: subtableMappings,
    excluded: subtableExcluded,
  } = buildSubtableMappings(target, fields);

  logExcludedColumns(target, [...flatExcluded, ...subtableExcluded]);

  const grouped = target.subtableCode
    ? groupProductRows(csv.records, target)
    : groupCostRows(csv.records, target);

  const keyToRecordId = await fetchKeyToRecordIdMap(target, appId, getHeaders);
  const plan = planImport({
    target,
    csvRecords: grouped.records,
    csvSkipped: grouped.skipped,
    keyToRecordId,
    flatMappings,
    subtableMappings,
  });

  printSummary(target, csv.records.length, grouped.records.length, keyToRecordId.size, plan);

  if (dryRun) {
    return plan;
  }

  await postRecordsInChunks(target, appId, plan.additions, writeHeaders);
  await putRecordsInChunks(target, appId, plan.updates, writeHeaders);
  return plan;
}

async function main() {
  if (!baseUrl) {
    throw new Error(`KINTONE_BASE_URL が未設定です (.env.${envName})`);
  }

  await confirmProdApplyIfNeeded();

  console.log(`環境: ${envName}`);
  console.log(`モード: ${dryRun ? "dry-run (更新しません)" : "apply (kintoneへ反映します)"}`);
  console.log("既存レコード削除: 実行しません");

  for (const target of targets) {
    await processTarget(target);
  }

  console.log(dryRun ? "dry-run 完了" : "import 完了");
}

main().catch((error) => {
  if (error.response) {
    console.error("kintone APIエラー:", error.response.status);
    console.error(JSON.stringify(error.response.data, null, 2));
  } else if (error.isAxiosError) {
    console.error("kintone API通信エラー:", error.code || "UNKNOWN");
    console.error(error.message || "通信に失敗しました");
  } else {
    console.error(error.message || error);
  }
  process.exit(1);
});
