#!/usr/bin/env node
/**
 * 電話ステータス順（計算）を既存レコードへ反映するため、
 * 電話ステータスを同じ値で書き戻す。
 *
 * Usage:
 *   node scripts/recalc-350-355-status-sort.mjs
 *   node scripts/recalc-350-355-status-sort.mjs --dry-run
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.dev", quiet: true });

const APP_IDS = [355, 350];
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

async function fetchAll(appId) {
  const records = [];
  let offset = 0;
  while (true) {
    const query = `order by $id asc limit 100 offset ${offset}`;
    const res = await api(
      "GET",
      `/k/v1/records.json?app=${appId}&query=${encodeURIComponent(query)}&fields[0]=$id&fields[1]=電話ステータス&fields[2]=電話ステータス順`,
    );
    const chunk = res.records || [];
    records.push(...chunk);
    if (chunk.length < 100) break;
    offset += 100;
  }
  return records;
}

async function recalcApp(appId) {
  const records = await fetchAll(appId);
  const targets = records.filter((record) => record.電話ステータス?.value);
  const emptySort = targets.filter((record) => !record.電話ステータス順?.value).length;
  console.log(appId, "件", targets.length, "未計算", emptySort);
  if (dryRun || !targets.length) return;

  for (let i = 0; i < targets.length; i += 100) {
    const chunk = targets.slice(i, i + 100);
    await api("PUT", "/k/v1/records.json", {
      app: appId,
      records: chunk.map((record) => ({
        id: record.$id.value,
        record: {
          電話ステータス: { value: record.電話ステータス.value },
        },
      })),
    });
    console.log(appId, "PUT", chunk.length);
  }
}

async function main() {
  console.log(`=== 電話ステータス順 再計算 ${dryRun ? "(dry-run)" : ""} ===`);
  for (const appId of APP_IDS) {
    await recalcApp(appId);
  }
  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
