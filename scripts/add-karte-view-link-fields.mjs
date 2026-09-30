#!/usr/bin/env node
/**
 * 連絡帳（355 / 350 / 98）の電話ステータス右へ
 * 「閲覧用カルテ」と「閲覧用カルテID」を追加し、
 * 閲覧用カルテルックアップの取得でコピーする。
 *
 * Usage:
 *   node scripts/add-karte-view-link-fields.mjs
 *   node scripts/add-karte-view-link-fields.mjs --dry-run
 */
import dotenv from "dotenv";

const DISPLAY_CODE = "閲覧用カルテ";
const ID_CODE = "閲覧用カルテID";
const LOOKUP_CODE = "閲覧用カルテルックアップ";
const STATUS_CODE = "電話ステータス";
const KEY_FIELD = "顧客名";
const RECORD_NUMBER_FIELD = "レコード番号";

const TARGETS = [
  { env: "dev", app: 355, related: 337 },
  { env: "dev", app: 350, related: 337 },
  { env: "prod", app: 98, related: 214 },
];

const DISPLAY_FIELD = {
  type: "SINGLE_LINE_TEXT",
  code: DISPLAY_CODE,
  label: "閲覧用カルテ",
  noLabel: false,
  required: false,
  unique: false,
  defaultValue: "",
  maxLength: "",
  minLength: "",
};

const ID_FIELD = {
  type: "NUMBER",
  code: ID_CODE,
  label: "閲覧用カルテID",
  noLabel: false,
  required: false,
  minValue: "",
  maxValue: "",
  digit: false,
  unique: false,
  defaultValue: "",
  displayScale: "",
  unit: "",
  unitPosition: "BEFORE",
};

const dryRun = process.argv.includes("--dry-run");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function loadEnv(envName) {
  dotenv.config({ path: `.env.${envName}`, override: true, quiet: true });
  const baseUrl = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
  const username = process.env.KINTONE_USERNAME || "";
  const password = process.env.KINTONE_PASSWORD || "";
  if (!baseUrl || !username || !password) {
    throw new Error(`${envName} の KINTONE_BASE_URL / USERNAME / PASSWORD が必要です`);
  }
  return {
    baseUrl,
    authHeader: Buffer.from(`${username}:${password}`).toString("base64"),
  };
}

function createApi(creds) {
  return async function api(method, path, body) {
    const headers = {
      "X-Cybozu-Authorization": creds.authHeader,
      Accept: "application/json",
    };
    if (body) headers["Content-Type"] = "application/json";
    const res = await fetch(`${creds.baseUrl}${path}`, {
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
  };
}

function removeCodesFromLayout(layout, codesToRemove) {
  const removeSet = new Set(codesToRemove);
  return (layout || [])
    .map((node) => {
      if (node.type === "ROW") {
        const fields = (node.fields || []).filter((field) => !removeSet.has(field.code));
        if (fields.length === 0) return null;
        return { ...node, fields };
      }
      if (node.layout) {
        return { ...node, layout: removeCodesFromLayout(node.layout, codesToRemove) };
      }
      return node;
    })
    .filter(Boolean);
}

function placeFields(layout) {
  let placed = false;
  const next = (layout || []).map((node) => {
    if (node.type === "ROW") {
      const codes = (node.fields || []).map((field) => field.code);
      if (!codes.includes(STATUS_CODE)) return node;
      const fields = (node.fields || []).filter(
        (field) => field.code !== DISPLAY_CODE && field.code !== ID_CODE,
      );
      fields.push({
        type: "SINGLE_LINE_TEXT",
        code: DISPLAY_CODE,
        size: { width: "220" },
      });
      fields.push({
        type: "NUMBER",
        code: ID_CODE,
        size: { width: "120" },
      });
      placed = true;
      return { ...node, fields };
    }
    if (node.layout) {
      const inner = placeFields(node.layout);
      if (inner.placed) placed = true;
      return { ...node, layout: inner.layout };
    }
    return node;
  });
  return { layout: next, placed };
}

function lookupPayload(existing, mappings) {
  const lookup = existing.lookup || {};
  const relatedApp = lookup.relatedApp || {};
  return {
    type: "SINGLE_LINE_TEXT",
    code: existing.code || LOOKUP_CODE,
    label: existing.label || LOOKUP_CODE,
    noLabel: Boolean(existing.noLabel),
    required: Boolean(existing.required),
    unique: Boolean(existing.unique),
    defaultValue: existing.defaultValue || "",
    maxLength: existing.maxLength || "",
    minLength: existing.minLength || "",
    lookup: {
      relatedApp: { app: relatedApp.app },
      relatedKeyField: lookup.relatedKeyField,
      fieldMappings: mappings,
      lookupPickerFields: lookup.lookupPickerFields || [KEY_FIELD],
      filterCond: lookup.filterCond || "",
      sort: lookup.sort || "$id desc",
    },
  };
}

async function deployAndWait(api, appId) {
  await api("POST", "/k/v1/preview/app/deploy.json", {
    apps: [{ app: appId }],
  });
  console.log("deploy 開始 app=", appId);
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

async function updateApp(target) {
  console.log(`\n=== app ${target.app} (${target.env}) related ${target.related} ${dryRun ? "(dry-run)" : ""} ===`);
  const api = createApi(loadEnv(target.env));

  const relatedFields = await api(
    "GET",
    `/k/v1/app/form/fields.json?app=${target.related}`,
  );
  const relatedProps = relatedFields.properties || {};
  if (!relatedProps[KEY_FIELD] || !relatedProps[RECORD_NUMBER_FIELD]) {
    throw new Error(
      `関連アプリ ${target.related} に ${KEY_FIELD} または ${RECORD_NUMBER_FIELD} がありません`,
    );
  }

  const preview = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${target.app}`,
  );
  const properties = preview.properties || {};
  const lookup = properties[LOOKUP_CODE];
  if (!lookup || !lookup.lookup) {
    throw new Error(`${target.app} に ${LOOKUP_CODE} がありません`);
  }

  const toAdd = {};
  if (!properties[DISPLAY_CODE]) toAdd[DISPLAY_CODE] = DISPLAY_FIELD;
  if (!properties[ID_CODE]) toAdd[ID_CODE] = ID_FIELD;
  if (Object.keys(toAdd).length) {
    console.log("追加:", Object.keys(toAdd).join(", "));
    if (!dryRun) {
      await api("POST", "/k/v1/preview/app/form/fields.json", {
        app: target.app,
        properties: toAdd,
      });
    }
  } else {
    console.log("表示フィールドは既存");
  }

  const layoutRes = await api(
    "GET",
    `/k/v1/preview/app/form/layout.json?app=${target.app}`,
  );
  let layout = removeCodesFromLayout(layoutRes.layout || [], [DISPLAY_CODE, ID_CODE]);
  const placed = placeFields(layout);
  if (!placed.placed) {
    throw new Error(`${target.app} の ${STATUS_CODE} 行が見つかりません`);
  }
  layout = placed.layout;
  console.log(`${STATUS_CODE} の右へ配置`);

  const mappings = [];
  const pickerFields = Array.isArray(lookup.lookup.lookupPickerFields)
    ? lookup.lookup.lookupPickerFields.slice()
    : [KEY_FIELD];
  if (relatedProps["工事ID"] && !pickerFields.includes("工事ID")) {
    pickerFields.push("工事ID");
  }
  lookup.lookup.lookupPickerFields = pickerFields;
  console.log("lookup mappings:", JSON.stringify(mappings));
  console.log("picker fields:", pickerFields.join(", "));

  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/layout.json", {
      app: target.app,
      layout,
      revision: layoutRes.revision,
    });
    await api("PUT", "/k/v1/preview/app/form/fields.json", {
      app: target.app,
      properties: { [LOOKUP_CODE]: lookupPayload(lookup, mappings) },
    });
    console.log("layout と lookup mappings 更新 OK");
    await deployAndWait(api, target.app);
    const published = await api("GET", `/k/v1/app/form/fields.json?app=${target.app}`);
    const publishedProps = published.properties || {};
    console.log(
      "公開確認:",
      DISPLAY_CODE,
      Boolean(publishedProps[DISPLAY_CODE]),
      ID_CODE,
      Boolean(publishedProps[ID_CODE]),
      "mappings",
      JSON.stringify(publishedProps[LOOKUP_CODE]?.lookup?.fieldMappings || []),
    );
  }
}

async function main() {
  for (const target of TARGETS) {
    await updateApp(target);
  }
  console.log("\n完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
