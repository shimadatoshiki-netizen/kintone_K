#!/usr/bin/env node
/**
 * prod 215（現地調査）の工事ルックアップから、氏名・住所・TEL へのコピーを外す。
 * ルックアップ先になっていると編集不可になり、98からの転記も入らない。
 *
 * Usage:
 *   node scripts/unlock-215-customer-fields.mjs
 *   node scripts/unlock-215-customer-fields.mjs --dry-run
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.prod", quiet: true });

const TARGET_APP = 215;
const LOOKUP_CODE = "工事ルックアップ";
const UNLOCK_CODES = new Set(["顧客名", "顧客住所", "電話番号"]);
const dryRun = process.argv.includes("--dry-run");

const baseUrl = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
const username = process.env.KINTONE_USERNAME || "";
const password = process.env.KINTONE_PASSWORD || "";
if (!baseUrl || !username || !password) {
  console.error("KINTONE_BASE_URL / USERNAME / PASSWORD が必要です (.env.prod)");
  process.exit(1);
}
const authHeader = Buffer.from(`${username}:${password}`).toString("base64");

async function api(method, path, body) {
  const headers = {
    "X-Cybozu-Authorization": authHeader,
    Accept: "application/json",
    "X-Requested-With": "XMLHttpRequest",
  };
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${method} ${path} ${res.status} ${JSON.stringify(json)}`);
  }
  return json;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function deployAndWait(appId) {
  await api("POST", "/k/v1/preview/app/deploy.json", { apps: [{ app: appId }] });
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

async function main() {
  console.log(`=== 215 氏名/住所/TEL を編集可に ${dryRun ? "(dry-run)" : ""} ===`);
  const preview = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${TARGET_APP}`,
  );
  const field = preview.properties?.[LOOKUP_CODE];
  if (!field || !field.lookup) {
    throw new Error(`${LOOKUP_CODE} の lookup が見つかりません`);
  }

  const before = (field.lookup.fieldMappings || []).map((m) => m.field);
  const nextMappings = (field.lookup.fieldMappings || []).filter(
    (m) => !UNLOCK_CODES.has(m.field),
  );
  console.log("before:", before.join(", "));
  console.log("after:", nextMappings.map((m) => m.field).join(", "));

  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: {
        [LOOKUP_CODE]: {
          type: field.type,
          code: LOOKUP_CODE,
          lookup: {
            ...field.lookup,
            fieldMappings: nextMappings,
          },
        },
      },
    });
    console.log("PUT lookup OK");
    await deployAndWait(TARGET_APP);

    const published = await api(
      "GET",
      `/k/v1/app/form/fields.json?app=${TARGET_APP}`,
    );
    const lookup = published.properties?.[LOOKUP_CODE]?.lookup;
    const mapped = (lookup?.fieldMappings || []).map((m) => m.field);
    console.log("--- 公開確認 ---");
    console.log("mappings:", mapped.join(", "));
    for (const code of UNLOCK_CODES) {
      console.log(code, mapped.includes(code) ? "STILL LOCKED" : "editable");
    }
  }
  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
