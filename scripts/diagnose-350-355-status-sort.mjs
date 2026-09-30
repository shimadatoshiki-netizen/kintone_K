#!/usr/bin/env node
import dotenv from "dotenv";

dotenv.config({ path: ".env.dev", quiet: true });

const APP_IDS = [355, 350];
const baseUrl = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
const username = process.env.KINTONE_USERNAME || "";
const password = process.env.KINTONE_PASSWORD || "";
const authHeader = Buffer.from(`${username}:${password}`).toString("base64");

async function api(method, path) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "X-Cybozu-Authorization": authHeader,
      Accept: "application/json",
      "X-Requested-With": "XMLHttpRequest",
    },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} ${res.status} ${JSON.stringify(json)}`);
  return json;
}

async function main() {
  for (const appId of APP_IDS) {
    const views = await api("GET", `/k/v1/app/views.json?app=${appId}`);
    console.log(`\n=== app ${appId} views ===`);
    for (const [name, view] of Object.entries(views.views || {})) {
      console.log(
        JSON.stringify({
          name,
          type: view.type,
          index: view.index,
          sort: view.sort,
          filterCond: view.filterCond,
          fields: (view.fields || []).slice(0, 8),
        }),
      );
    }
    const rec = await api(
      "GET",
      `/k/v1/records.json?app=${appId}&query=${encodeURIComponent("order by $id desc limit 15")}&fields[0]=$id&fields[1]=電話メモID&fields[2]=通話項目&fields[3]=電話ステータス&fields[4]=報告時電話ステータス&fields[5]=電話ステータス順`,
    );
    console.log(`--- app ${appId} records ---`);
    for (const record of rec.records || []) {
      console.log(
        [
          record.$id?.value,
          "call=" + (record.通話項目?.value || ""),
          "phone=" + (record.電話ステータス?.value || ""),
          "report=" + (record.報告時電話ステータス?.value || ""),
          "sort=" + (record.電話ステータス順?.value ?? "(empty)"),
        ].join(" | "),
      );
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
