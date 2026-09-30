#!/usr/bin/env node
/**
 * 350 の「通知見出し」から自動計算を外す。
 * 住所の「香川県」除去は customize の pc-notice-title.js 側で行う。
 *
 * Usage:
 *   node scripts/update-350-notice-title-js.mjs
 *   node scripts/update-350-notice-title-js.mjs --app=355 --env=dev
 *   node scripts/update-350-notice-title-js.mjs --app=98 --env=prod
 *   node scripts/update-350-notice-title-js.mjs --dry-run
 */
import dotenv from "dotenv";

const dryRun = process.argv.includes("--dry-run");
const envArg = process.argv.find((arg) => arg.startsWith("--env="));
const appArg = process.argv.find((arg) => arg.startsWith("--app="));
const envName = envArg ? envArg.slice("--env=".length) : "dev";
const TARGET_APP = appArg ? Number(appArg.slice("--app=".length)) : 350;

if (envName !== "dev" && envName !== "prod") {
  console.error("--env は dev または prod です");
  process.exit(1);
}
if (!Number.isInteger(TARGET_APP) || TARGET_APP <= 0) {
  console.error("--app が不正です");
  process.exit(1);
}

dotenv.config({ path: `.env.${envName}`, quiet: true });
const FIELD_CODE = "通知見出し";

const NOTICE_FIELD = {
  type: "SINGLE_LINE_TEXT",
  code: FIELD_CODE,
  label: "通知見出し",
  noLabel: true,
  required: false,
  unique: false,
  defaultValue: "",
  maxLength: "255",
  minLength: "",
  expression: "",
  hideExpression: false,
};

const baseUrl = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
const username = process.env.KINTONE_USERNAME || "";
const password = process.env.KINTONE_PASSWORD || "";

if (!baseUrl || !username || !password) {
  console.error(
    `KINTONE_BASE_URL / KINTONE_USERNAME / KINTONE_PASSWORD が必要です (.env.${envName})`,
  );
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
  console.log(
    `=== ${TARGET_APP} (${envName}) 通知見出しの自動計算解除 ${dryRun ? "(dry-run)" : ""} ===`,
  );

  const previewForm = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${TARGET_APP}`,
  );
  const existing = previewForm.properties?.[FIELD_CODE];
  if (!existing) {
    throw new Error(`${FIELD_CODE} がありません`);
  }
  console.log("現在の expression:", existing.expression || "(なし)");

  if (dryRun) {
    console.log("dry-run: PUT しません");
    return;
  }

  await api("PUT", "/k/v1/preview/app/form/fields.json", {
    app: TARGET_APP,
    properties: { [FIELD_CODE]: NOTICE_FIELD },
  });
  console.log("PUT field OK");
  await deployAndWait(TARGET_APP);

  const published = await api(
    "GET",
    `/k/v1/app/form/fields.json?app=${TARGET_APP}`,
  );
  const field = published.properties?.[FIELD_CODE];
  console.log("--- 公開確認 ---");
  console.log(
    FIELD_CODE,
    field
      ? `expr=${JSON.stringify(field.expression || "")} hide=${field.hideExpression}`
      : "MISSING",
  );
  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
