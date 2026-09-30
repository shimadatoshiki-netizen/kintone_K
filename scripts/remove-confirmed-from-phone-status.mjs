#!/usr/bin/env node
/**
 * 355 / 350 の電話ステータスから「確認済み（完了）」を外す。
 * 確認済みは報告時電話ステータス専用にする。
 *
 * Usage:
 *   node scripts/remove-confirmed-from-phone-status.mjs
 *   node scripts/remove-confirmed-from-phone-status.mjs --dry-run
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.dev", quiet: true });

const APP_IDS = [355, 350];
const CONFIRMED = "確認済み（完了）";
const UNPROCESSED = "未処理";
const dryRun = process.argv.includes("--dry-run");

const baseUrl = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
const username = process.env.KINTONE_USERNAME || "";
const password = process.env.KINTONE_PASSWORD || "";
if (!baseUrl || !username || !password) {
  console.error("KINTONE_BASE_URL / USERNAME / PASSWORD が必要です (.env.dev)");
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

async function deployAndWait(appIds) {
  await api("POST", "/k/v1/preview/app/deploy.json", {
    apps: appIds.map((app) => ({ app })),
  });
  console.log("deploy 開始", appIds.join(", "));
  for (let i = 0; i < 60; i += 1) {
    await sleep(2000);
    const params = appIds
      .map((id, index) => `apps[${index}]=${encodeURIComponent(id)}`)
      .join("&");
    const statusRes = await api("GET", `/k/v1/preview/app/deploy.json?${params}`);
    const statuses = (statusRes.apps || []).map((item) => `${item.app}:${item.status}`);
    console.log("status:", statuses.join(" "));
    const allDone = (statusRes.apps || []).every((item) => item.status === "SUCCESS");
    if (allDone) return;
    const failed = (statusRes.apps || []).find(
      (item) => item.status === "FAIL" || item.status === "CANCEL",
    );
    if (failed) throw new Error(`deploy failed: ${JSON.stringify(failed)}`);
  }
  throw new Error("deploy timeout");
}

function dropdownForPut(field) {
  return {
    type: "DROP_DOWN",
    code: field.code,
    label: field.label,
    noLabel: field.noLabel,
    required: field.required,
    options: field.options,
    defaultValue: field.defaultValue || "",
  };
}

async function revertConfirmedRecords(appId) {
  const query = `電話ステータス in ("${CONFIRMED}")`;
  const ids = [];
  let offset = 0;
  while (true) {
    const res = await api(
      "GET",
      `/k/v1/records.json?app=${appId}&query=${encodeURIComponent(`${query} limit 100 offset ${offset}`)}&fields[0]=$id&fields[1]=電話ステータス`,
    );
    const records = res.records || [];
    records.forEach((record) => ids.push(record.$id.value));
    if (records.length < 100) break;
    offset += 100;
  }
  console.log(appId, "電話ステータス=確認済み", ids.length);
  if (!ids.length || dryRun) return;
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    await api("PUT", "/k/v1/records.json", {
      app: appId,
      records: chunk.map((id) => ({
        id,
        record: { 電話ステータス: { value: UNPROCESSED } },
      })),
    });
    console.log(appId, "PUT 未処理", chunk.length);
  }
}

async function removeConfirmedOption(appId) {
  const preview = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${appId}`,
  );
  const field = preview.properties?.電話ステータス;
  if (!field || field.type !== "DROP_DOWN") {
    throw new Error(`${appId}: 電話ステータスが見つかりません`);
  }
  const options = { ...(field.options || {}) };
  if (!options[CONFIRMED]) {
    console.log(appId, "確認済みは電話ステータスに無し");
    return false;
  }
  delete options[CONFIRMED];
  const next = dropdownForPut({ ...field, options });
  if (next.defaultValue === CONFIRMED) next.defaultValue = UNPROCESSED;
  if (dryRun) {
    console.log(appId, "dry-run: remove", CONFIRMED, Object.keys(options));
    return true;
  }
  await api("PUT", "/k/v1/preview/app/form/fields.json", {
    app: appId,
    properties: { 電話ステータス: next },
  });
  console.log(appId, "PUT 電話ステータス 確認済み削除 OK");
  return true;
}

async function main() {
  console.log(`=== 電話ステータスから確認済みを外す ${dryRun ? "(dry-run)" : ""} ===`);
  for (const appId of APP_IDS) {
    await revertConfirmedRecords(appId);
  }
  let changed = false;
  for (const appId of APP_IDS) {
    const removed = await removeConfirmedOption(appId);
    if (removed) changed = true;
  }
  if (changed && !dryRun) await deployAndWait(APP_IDS);
  if (!dryRun) {
    for (const appId of APP_IDS) {
      const published = await api(
        "GET",
        `/k/v1/app/form/fields.json?app=${appId}`,
      );
      console.log(
        appId,
        "電話ステータス",
        Object.keys(published.properties?.電話ステータス?.options || {}),
      );
      console.log(
        appId,
        "報告時電話ステータス",
        Object.keys(published.properties?.報告時電話ステータス?.options || {}),
      );
    }
  }
  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
