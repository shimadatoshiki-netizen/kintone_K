#!/usr/bin/env node
/**
 * 連絡帳の閲覧用カルテルックアップからコピー先を外す。
 * 閲覧用カルテ / 閲覧用カルテID は検索ダイアログから直接保存する。
 *
 * Usage:
 *   node scripts/detach-350-karte-lookup.mjs --env=dev --app=355
 *   node scripts/detach-350-karte-lookup.mjs --env=prod --app=98
 */
import dotenv from "dotenv";

const envArg = process.argv.find((arg) => arg.startsWith("--env="));
const appArg = process.argv.find((arg) => arg.startsWith("--app="));
const ENV_NAME = envArg ? envArg.slice("--env=".length) : "dev";
const APP_ID = Number(appArg ? appArg.slice("--app=".length) : 350);
const LOOKUP_CODE = "閲覧用カルテルックアップ";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function loadEnv() {
  dotenv.config({ path: `.env.${ENV_NAME}`, override: true, quiet: true });
  const baseUrl = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
  const username = process.env.KINTONE_USERNAME || "";
  const password = process.env.KINTONE_PASSWORD || "";
  if (!baseUrl || !username || !password) {
    throw new Error(`${ENV_NAME} の KINTONE_BASE_URL / USERNAME / PASSWORD が必要です`);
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

function lookupPayload(existing) {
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
      fieldMappings: [],
      lookupPickerFields: lookup.lookupPickerFields || ["顧客名"],
      filterCond: lookup.filterCond || "",
      sort: lookup.sort || "$id desc",
    },
  };
}

async function deployAndWait(api) {
  await api("POST", "/k/v1/preview/app/deploy.json", {
    apps: [{ app: APP_ID }],
  });
  console.log("deploy 開始 app=", APP_ID);
  for (let i = 0; i < 60; i += 1) {
    await sleep(2000);
    const statusRes = await api(
      "GET",
      `/k/v1/preview/app/deploy.json?apps[0]=${APP_ID}`,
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
  const api = createApi(loadEnv());
  const preview = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${APP_ID}`,
  );
  const lookup = preview.properties?.[LOOKUP_CODE];
  if (!lookup || !lookup.lookup) {
    throw new Error(`${APP_ID} に ${LOOKUP_CODE} がありません`);
  }
  console.log(
    "現在の mappings:",
    JSON.stringify(lookup.lookup.fieldMappings || []),
  );
  await api("PUT", "/k/v1/preview/app/form/fields.json", {
    app: APP_ID,
    properties: { [LOOKUP_CODE]: lookupPayload(lookup) },
  });
  console.log("mappings を空に更新");
  await deployAndWait(api);
  const published = await api("GET", `/k/v1/app/form/fields.json?app=${APP_ID}`);
  console.log(
    "公開確認 mappings:",
    JSON.stringify(published.properties?.[LOOKUP_CODE]?.lookup?.fieldMappings || []),
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
