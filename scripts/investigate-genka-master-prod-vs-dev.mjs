#!/usr/bin/env node
/**
 * 原価マスタ prod/import dry-run が「既存キー0件」になる原因の調査。
 * REST GET のみ（apply しない）。
 *
 * Usage: node scripts/investigate-genka-master-prod-vs-dev.mjs
 */
import axios from "axios";
import dotenv from "dotenv";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");

const LABEL_GENKA_CODE = "原価コード";
const IMPORT_EXPECTED_GENKA_FIELD = "genka_code";

/** import-master-data.mjs と同順で原価マスタ APP を解決 */
const COST_MASTER_APP_ENV_NAMES = [
  "KINTONE_APP_ID_GENKA_MASTER",
  "KINTONE_APP_ID_COST_MASTER",
  "KINTONE_GENKA_MASTER_APP_ID",
  "KINTONE_COST_MASTER_APP_ID",
  "GENKA_MASTER_APP_ID",
  "COST_MASTER_APP_ID",
];

/** dev 側のデフォルト（env が無いときの検証フォールバック） */
const FALLBACK_DEV_COST_APP_ID = "307";

function resolveCostMasterAppIdFromEnv(parsedEnv) {
  for (const name of COST_MASTER_APP_ENV_NAMES) {
    const value = parsedEnv[name];
    if (value) {
      return { appId: String(value).trim(), sourceEnvKey: name };
    }
  }
  return null;
}

/** import-master と同じ dev 側ローカル定義パス（参考値） */
const DEV_FIELDS_JSON = path.join(repoRoot, "apps", "dev", "307_原価マスタ", "fields.json");

function normalizeLabel(header) {
  return String(header || "").trim();
}

function loadEnvParsed(envName) {
  const p = path.join(repoRoot, `.env.${envName}`);
  const raw = readFileSync(p, "utf8");
  return dotenv.parse(raw);
}

function configFrom(parsed) {
  const baseUrl = String(parsed.KINTONE_BASE_URL || "").replace(/\/+$/, "");
  const guestSpaceId = parsed.KINTONE_GUEST_SPACE_ID || "";
  const username = parsed.KINTONE_USERNAME || "";
  const password = parsed.KINTONE_PASSWORD || "";
  return { baseUrl, guestSpaceId, username, password, parsed };
}

function apiPath(parsed, endpointName) {
  const gs = parsed.KINTONE_GUEST_SPACE_ID || "";
  if (gs) {
    return `/k/guest/${encodeURIComponent(gs)}/v1/${endpointName}.json`;
  }
  return `/k/v1/${endpointName}.json`;
}

function buildHeaders(parsed, appId, json = false) {
  const headers = { Accept: "application/json" };
  if (json) {
    headers["Content-Type"] = "application/json";
  }
  const tokenKey = `KINTONE_API_TOKEN_${appId}`;
  const apiToken = parsed[tokenKey];
  if (apiToken) {
    headers["X-Cybozu-API-Token"] = apiToken;
  } else if (parsed.KINTONE_USERNAME && parsed.KINTONE_PASSWORD) {
    headers["X-Cybozu-Authorization"] = Buffer.from(
      `${parsed.KINTONE_USERNAME}:${parsed.KINTONE_PASSWORD}`,
    ).toString("base64");
  } else {
    return null;
  }
  return headers;
}

async function fetchJson(parsed, axiosOpts) {
  const base = configFrom(parsed).baseUrl;
  const url = `${base}${apiPath(parsed, axiosOpts.endpoint)}`;
  const headers = buildHeaders(parsed, axiosOpts.appId, false);
  if (!headers) {
    throw new Error(`認証ヘッダを組み立てられませんでした (app=${axiosOpts.appId})`);
  }
  const qs = axiosOpts.params || {};
  const resp = await axios.get(url, { headers, params: qs });
  return resp.data;
}

function fieldsByProperties(data) {
  return data.properties || data || {};
}

function findFieldsMatchingLabel(properties, needle) {
  const n = normalizeLabel(needle);
  const matches = [];
  for (const p of Object.values(properties)) {
    if (!p || typeof p !== "object") {
      continue;
    }
    if (normalizeLabel(p.label) === n) {
      matches.push({
        code: p.code,
        type: p.type,
        label: p.label,
        unique: p.unique,
      });
    }
  }
  return matches.sort((a, b) => a.code.localeCompare(b.code));
}

function findGenkaCodeFieldFromLocal(fieldsJsonPath) {
  try {
    const j = JSON.parse(readFileSync(fieldsJsonPath, "utf8"));
    const props = j.properties || {};
    const needle = LABEL_GENKA_CODE;
    const byLabel = [];
    for (const p of Object.values(props)) {
      if (normalizeLabel(p.label) === needle) {
        byLabel.push({ code: p.code, type: p.type, unique: p.unique });
      }
    }
    const direct = props[IMPORT_EXPECTED_GENKA_FIELD];
    return {
      path: fieldsJsonPath,
      hasGenkaCodeKey: Boolean(direct),
      genka_code_entry: direct
        ? { code: direct.code, label: direct.label, type: direct.type, unique: direct.unique }
        : null,
      labeled_原価コード: byLabel,
    };
  } catch {
    return { path: fieldsJsonPath, error: "read_or_parse_failed" };
  }
}

function fieldText(rec, code) {
  return String(rec?.[code]?.value ?? "").trim();
}

function printSection(title) {
  console.log("\n" + "=".repeat(72));
  console.log(title);
  console.log("=".repeat(72));
}

async function main() {
  const prodParsed = loadEnvParsed("prod");
  const devParsed = loadEnvParsed("dev");
  const prodCfg = configFrom(prodParsed);
  const devCfg = configFrom(devParsed);

  if (!prodCfg.baseUrl) {
    throw new Error("prod .env で KINTONE_BASE_URL が空です");
  }
  if (!devCfg.baseUrl) {
    throw new Error("dev .env で KINTONE_BASE_URL が空です");
  }

  const prodResolved = resolveCostMasterAppIdFromEnv(prodParsed);
  const devResolved = resolveCostMasterAppIdFromEnv(devParsed);

  if (!prodResolved) {
    throw new Error(".env.prod に COST_MASTER_APP_ENV_NAMES のいずれも APP ID が未定義です。");
  }

  const prodAppId = prodResolved.appId;
  const prodResolveSource = prodResolved.sourceEnvKey;
  const devAppId = devResolved?.appId || FALLBACK_DEV_COST_APP_ID;
  const devResolveSource = devResolved?.sourceEnvKey || `(未定義時フォールバック ${FALLBACK_DEV_COST_APP_ID})`;

  printSection(".env.prod の APP_ID 変数確認（公開メタのみ／トークンは出しません）");
  const keysToShow = [
    "KINTONE_APP_ID_GENKA_MASTER",
    "KINTONE_APP_ID_COST_MASTER",
    "KINTONE_APP_ID_CUSTOMER",
  ];
  for (const key of keysToShow) {
    const v = prodParsed[key];
    console.log(`${key}=`, v || "(未定義)");
  }
  const customer = prodParsed.KINTONE_APP_ID_CUSTOMER;
  const genkaCfg = prodParsed.KINTONE_APP_ID_GENKA_MASTER || prodParsed.KINTONE_APP_ID_COST_MASTER;
  if (customer && genkaCfg && customer === genkaCfg) {
    console.log(
      "\n[問題の可能性が高い] KINTONE_APP_ID_CUSTOMER と 原価マスタ側 APP ID が同一です。resolveAppId が該当 env を参照すると原価 import が顧客アプリへ向かいます。\n" +
        "(repo の deploy で prod 原価マスタは app 212 と整合しています。.env で KINTONE_APP_ID_GENKA_MASTER を正しいアプリ番号へ修正してください。)",
    );
  }

  printSection("調査コンテキスト");
  console.log("- import が原価マスタで読むフィールドコード (期待): %s (=列「%s」)", IMPORT_EXPECTED_GENKA_FIELD, LABEL_GENKA_CODE);
  console.log("- import が dry-run で参照している prod アプリ APP_ID (=env 優先順): %s （%s）", prodAppId, prodResolveSource);

  console.log("- import が参照している dev 原価 APP_ID (=env 優先順): %s （%s）", devAppId, devResolveSource);
  console.log("- prod BASE_URL:", prodCfg.baseUrl);
  console.log("- dev  BASE_URL:", devCfg.baseUrl);

  /** --- (5) アプリ種別・アプリ情報 --- */
  for (const { name, id, parsed } of [
    { name: "prod", id: prodAppId, parsed: prodParsed },
    { name: "dev", id: devAppId, parsed: devParsed },
  ]) {
    printSection(`${name}: GET app.json (${id}) でアプリ確認`);
    let appMeta;
    try {
      appMeta = await fetchJson(parsed, {
        endpoint: "app",
        appId: id,
        params: { id },
      });
    } catch (e) {
      console.error("失敗:", e.response?.status, e.response?.data || e.message);
      continue;
    }
    console.log(JSON.stringify(appMeta, null, 2));
  }

  /** --- (1)(2)(3): フィールド一覧と「原価コード」のフィールドコード --- */
  /** dev: API + ローカル fields.json 差分確認用 */

  printSection(`dev (${devAppId}): GET form/fields (API)`);
  let devFieldsData;
  try {
    devFieldsData = await fetchJson(devParsed, {
      endpoint: "app/form/fields",
      appId: devAppId,
      params: { app: devAppId },
    });
  } catch (e) {
    console.error("失敗:", e.response?.status, e.response?.data || e.message);
    devFieldsData = { properties: {} };
  }

  const devProps = fieldsByProperties(devFieldsData);
  const devMatching = findFieldsMatchingLabel(devProps, LABEL_GENKA_CODE);
  console.log('"原価コード" ラベルに一致:', devMatching.length ? devMatching : "(なし)");

  console.log('\n[SIDE] apps/dev/local fields.json で「原価コード」');
  console.log(JSON.stringify(findGenkaCodeFieldFromLocal(DEV_FIELDS_JSON), null, 2));

  printSection(`prod (${prodAppId}): GET form/fields (API)`);
  let prodFieldsData;
  try {
    prodFieldsData = await fetchJson(prodParsed, {
      endpoint: "app/form/fields",
      appId: prodAppId,
      params: { app: prodAppId },
    });
  } catch (e) {
    console.error("失敗:", e.response?.status, e.response?.data || e.message);
    prodFieldsData = { properties: {} };
  }

  const prodProps = fieldsByProperties(prodFieldsData);
  const prodMatching = findFieldsMatchingLabel(prodProps, LABEL_GENKA_CODE);
  console.log('"原価コード" ラベルに一致:', prodMatching.length ? prodMatching : "(なし)");

  printSection("フィールドコード差分（サマリ）");
  const devCodes = new Set(Object.keys(devProps));
  const prodCodes = new Set(Object.keys(prodProps));
  const onlyDev = [...devCodes].filter((c) => !prodCodes.has(c)).sort();
  const onlyProd = [...prodCodes].filter((c) => !devCodes.has(c)).sort();

  console.log("- import が GET records で要求するコード genka が prod に存在:", prodCodes.has(IMPORT_EXPECTED_GENKA_FIELD));
  console.log("- dev側にしかないコード件数:", onlyDev.length, onlyDev.length <= 40 ? onlyDev.join(", ") : "(40件超・省略)");

  console.log("- prod側にしかないコード件数:", onlyProd.length, onlyProd.length <= 40 ? onlyProd.join(", ") : "(40件超・省略)");

  const devGc = devProps[IMPORT_EXPECTED_GENKA_FIELD];
  const prodGc = prodProps[IMPORT_EXPECTED_GENKA_FIELD];

  console.log("\nコード %s が dev API にあり / label=%s:", IMPORT_EXPECTED_GENKA_FIELD, devGc ? `"${normalizeLabel(devGc.label)}"` : "(未定義)");

  console.log(
    "コード %s が prod API にあり / label=%s:",
    IMPORT_EXPECTED_GENKA_FIELD,
    prodGc ? `"${normalizeLabel(prodGc.label)}"` : "(未定義)",
  );

  console.log('\n→ dry-run が既存キー0の典型原因: prod にコード「genka_code」が無く、records GET の fields[1]="genka_code" が空になり key を拾えない。');

  /** --- (4): prod で先頭レコード --- */
  printSection(`prod (${prodAppId}): GET records 先頭〜5件（$id と候補フィールドで値確認）`);

  const candidateCodesForSample = [];
  candidateCodesForSample.push("$id");
  candidateCodesForSample.push(IMPORT_EXPECTED_GENKA_FIELD);
  for (const m of prodMatching) {
    if (!candidateCodesForSample.includes(m.code)) {
      candidateCodesForSample.push(m.code);
    }
  }
  /** 名前に code を含む文字列単一大文字列コードの事故回避 */
  const paramsRecords = new URLSearchParams();
  paramsRecords.set("app", prodAppId);
  paramsRecords.set("query", "order by $id asc limit 5 offset 0");
  candidateCodesForSample.forEach((code, idx) => {
    paramsRecords.set(`fields[${idx}]`, code);
  });

  try {
    const base = prodCfg.baseUrl + apiPath(prodParsed, "records");
    const headers = buildHeaders(prodParsed, prodAppId, false);
    const resp = await axios.get(`${base}?${paramsRecords.toString()}`, { headers });
    const rows = resp.data.records || [];
    console.log("取得件数:", rows.length);
    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      console.log("\n--- レコード", i + 1, "---");
      console.log("  $id:", fieldText(r, "$id"));

      console.log(`  ${IMPORT_EXPECTED_GENKA_FIELD} (import が読む):`, `"${fieldText(r, IMPORT_EXPECTED_GENKA_FIELD)}"`);

      for (const m of prodMatching) {
        if (m.code === IMPORT_EXPECTED_GENKA_FIELD) {
          continue;
        }
        console.log(`  ${m.code} (ラベル「${m.label}」):`, `"${fieldText(r, m.code)}"`);
      }
    }
    if (!rows.length) {
      console.log("(レコードが0件。このアプリは空か、一覧権限/ゲストスペースURLの不一致の可能性があります。)");
    }
  } catch (e) {
    console.error("失敗:", e.response?.status, e.response?.data || e.message);
  }

  const probe212 = prodParsed.KINTONE_API_TOKEN_212?.trim?.();
  if (probe212 && prodAppId !== "212") {
    printSection("参考: .env に KINTONE_API_TOKEN_212 のとき app 212（deploy 経路の prod 原価）の名前");
    try {
      const refMeta = await fetchJson(prodParsed, {
        endpoint: "app",
        appId: "212",
        params: { id: "212" },
      });

      console.log(JSON.stringify(refMeta, null, 2));
      console.log(
        `\n(import が現在指している prod APP は ${prodAppId} で、これと 212 が違えば環境変数の誤りが原因の可能性があります。)\n`,
      );
    } catch (e) {
      console.error("失敗:", e.response?.status, e.response?.data || e.message);
    }
  }

  printSection("結論チェックリスト");
  console.log("[ ] app.json の名前・アプリコードが運用上の prod 原価マスタと一致しているか");

  console.log('[ ] 「原価コード」ラベルの実フィールドコードが prod で import の "%s" と一致しているか', IMPORT_EXPECTED_GENKA_FIELD);
  console.log("[ ] prod から取得した実レコードで、キーとなる値が入っているか");

  console.log("(このスクリプトはログのみ出力。import-master-data.mjs は変更していません。)\n");

}

main().catch((e) => {
  console.error(e.response?.status, e.response?.data || e.message || e);

  process.exit(1);

});
