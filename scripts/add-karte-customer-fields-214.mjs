#!/usr/bin/env node
/**
 * 95 の顧客系フィールド定義を 214 に追加して deploy する
 * Usage: node scripts/add-karte-customer-fields-214.mjs
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.prod", quiet: true });

const SOURCE_APP = 95;
const TARGET_APP = 214;
const FIELD_CODES = ["顧客名", "フリガナ", "郵便番号", "住所", "電話番号"];

const baseUrl = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
const username = process.env.KINTONE_USERNAME || "";
const password = process.env.KINTONE_PASSWORD || "";

if (!baseUrl || !username || !password) {
  console.error("KINTONE_BASE_URL / KINTONE_USERNAME / KINTONE_PASSWORD が必要です (.env.prod)");
  process.exit(1);
}

const authHeader = Buffer.from(`${username}:${password}`).toString("base64");

async function api(method, path, body) {
  const headers = {
    "X-Cybozu-Authorization": authHeader,
    Accept: "application/json",
  };
  if (body) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`${method} ${path} ${res.status} ${JSON.stringify(json)}`);
  }
  return json;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function cleanFieldForAdd(field) {
  const cleaned = {
    type: field.type,
    code: field.code,
    label: field.label,
  };

  if (typeof field.noLabel === "boolean") cleaned.noLabel = field.noLabel;
  if (typeof field.required === "boolean") cleaned.required = field.required;
  if (typeof field.unique === "boolean") cleaned.unique = field.unique;
  if (field.maxLength != null && field.maxLength !== "") {
    cleaned.maxLength = String(field.maxLength);
  }
  if (field.minLength != null && field.minLength !== "") {
    cleaned.minLength = String(field.minLength);
  }
  if (field.defaultValue != null) cleaned.defaultValue = field.defaultValue;

  return cleaned;
}

function collectLayoutCodes(layout, out = new Set()) {
  for (const node of layout || []) {
    if (node.type === "ROW") {
      for (const field of node.fields || []) {
        if (field.code) out.add(field.code);
      }
    }
    if (node.layout) collectLayoutCodes(node.layout, out);
  }
  return out;
}

async function deployAndWait(appId) {
  await api("POST", "/k/v1/preview/app/deploy.json", {
    apps: [{ app: appId }],
  });
  console.log("deploy 開始");

  for (let i = 0; i < 60; i += 1) {
    await sleep(2000);
    const statusRes = await api(
      "GET",
      `/k/v1/preview/app/deploy.json?apps[0]=${encodeURIComponent(appId)}`,
    );
    const status = statusRes.apps?.[0]?.status;
    console.log("status:", status);
    if (status === "SUCCESS") return;
    if (status === "FAIL" || status === "CANCEL") {
      throw new Error(`deploy failed: ${status}`);
    }
  }
  throw new Error("deploy timeout");
}

async function main() {
  console.log(`=== ${SOURCE_APP} → ${TARGET_APP} フィールド追加 ===`);

  const sourceForm = await api(
    "GET",
    `/k/v1/app/form/fields.json?app=${SOURCE_APP}`,
  );

  const toAdd = {};
  for (const code of FIELD_CODES) {
    const field = sourceForm.properties?.[code];
    if (!field) {
      throw new Error(`${SOURCE_APP} にフィールドがありません: ${code}`);
    }
    toAdd[code] = cleanFieldForAdd(field);
    console.log("準備:", code, field.type, field.label);
  }

  const previewForm = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${TARGET_APP}`,
  );
  const existing = new Set(Object.keys(previewForm.properties || {}));
  const missing = Object.fromEntries(
    Object.entries(toAdd).filter(([code]) => !existing.has(code)),
  );

  console.log("追加対象:", Object.keys(missing));
  if (Object.keys(missing).length > 0) {
    await api("POST", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: missing,
    });
    console.log("POST fields OK");
  } else {
    console.log("既に全フィールドあり（スキップ）");
  }

  const layoutRes = await api(
    "GET",
    `/k/v1/preview/app/form/layout.json?app=${TARGET_APP}`,
  );
  const layout = layoutRes.layout || [];
  const afterFields = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${TARGET_APP}`,
  );
  const presentInLayout = collectLayoutCodes(layout);
  const toLayout = FIELD_CODES.filter(
    (code) => afterFields.properties?.[code] && !presentInLayout.has(code),
  );

  console.log("layout未配置:", toLayout);
  if (toLayout.length > 0) {
    layout.push({
      type: "ROW",
      fields: toLayout.map((code) => {
        const field = afterFields.properties[code];
        return {
          type: field.type,
          code,
          size: {
            width: field.type === "MULTI_LINE_TEXT" ? "315" : "193",
          },
        };
      }),
    });
    await api("PUT", "/k/v1/preview/app/form/layout.json", {
      app: TARGET_APP,
      layout,
    });
    console.log("PUT layout OK");
  }

  await deployAndWait(TARGET_APP);

  const published = await api(
    "GET",
    `/k/v1/app/form/fields.json?app=${TARGET_APP}`,
  );
  console.log("--- 公開フォーム確認 ---");
  for (const code of FIELD_CODES) {
    const field = published.properties?.[code];
    console.log(code, field ? `${field.type} / ${field.label}` : "MISSING");
  }
  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
