#!/usr/bin/env node
/**
 * prod 98 から旧フィールドを削除する。
 *   工務店名_店舗名 / 担当者名 / 住所 / フリガナ
 *
 * Usage:
 *   node scripts/delete-98-legacy-fields.mjs
 *   node scripts/delete-98-legacy-fields.mjs --dry-run
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.prod", quiet: true });

const TARGET_APP = 98;
const DELETE_CODES = ["工務店名_店舗名", "担当者名", "住所", "フリガナ"];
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

function removeCodesFromLayout(layout, codes) {
  const removeSet = new Set(codes);
  return (layout || [])
    .map((node) => {
      if (node.type === "ROW") {
        const fields = (node.fields || []).filter((field) => !removeSet.has(field.code));
        if (!fields.length) return null;
        return { ...node, fields };
      }
      if (node.layout) {
        return { ...node, layout: removeCodesFromLayout(node.layout, codes) };
      }
      return node;
    })
    .filter(Boolean);
}

function cleanViewForPut(view, removeCodes) {
  const out = {
    type: view.type,
    name: view.name,
    index: String(view.index),
  };
  if (view.filterCond != null) out.filterCond = view.filterCond;
  if (view.sort != null) out.sort = view.sort;
  if (view.type === "LIST") {
    out.fields = (view.fields || []).filter((code) => !removeCodes.includes(code));
  } else if (view.type === "CALENDAR") {
    if (view.date != null) out.date = view.date;
    if (view.title != null) out.title = view.title;
  } else if (view.type === "CUSTOM") {
    if (view.html != null) out.html = view.html;
    if (view.pager != null) out.pager = view.pager;
    if (view.device != null) out.device = view.device;
  }
  return out;
}

async function main() {
  console.log(`=== 98 旧フィールド削除 ${dryRun ? "(dry-run)" : ""} ===`);
  console.log("対象:", DELETE_CODES.join(", "));

  const form = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${TARGET_APP}`,
  );
  const existing = form.properties || {};
  const present = DELETE_CODES.filter((code) => existing[code]);
  const missing = DELETE_CODES.filter((code) => !existing[code]);
  if (missing.length) console.log("既に無い:", missing.join(", "));
  if (!present.length) {
    console.log("削除対象なし");
    return;
  }

  const layoutRes = await api(
    "GET",
    `/k/v1/preview/app/form/layout.json?app=${TARGET_APP}`,
  );
  const nextLayout = removeCodesFromLayout(layoutRes.layout || [], present);

  const viewsRes = await api(
    "GET",
    `/k/v1/preview/app/views.json?app=${TARGET_APP}`,
  );
  const views = viewsRes.views || {};
  const nextViews = {};
  let viewsChanged = false;
  for (const [name, view] of Object.entries(views)) {
    const next = cleanViewForPut(view, present);
    if (
      view.type === "LIST" &&
      JSON.stringify(view.fields || []) !== JSON.stringify(next.fields || [])
    ) {
      viewsChanged = true;
      console.log("view fields から除外:", name);
    }
    for (const key of ["filterCond", "sort"]) {
      if (present.some((code) => String(next[key] || "").includes(code))) {
        throw new Error(`一覧「${name}」の ${key} が ${present.join("/")} を参照しています`);
      }
    }
    nextViews[name] = next;
  }

  const notice = await api(
    "GET",
    `/k/v1/preview/app/notifications/perRecord.json?app=${TARGET_APP}`,
  );
  for (const item of notice.notifications || []) {
    if (present.some((code) => String(item.filterCond || "").includes(code) || String(item.title || "").includes(code))) {
      throw new Error("レコード通知が削除対象フィールドを参照しています");
    }
  }

  if (dryRun) {
    console.log("dry-run: 削除予定", present.join(", "));
    return;
  }

  if (viewsChanged) {
    await api("PUT", "/k/v1/preview/app/views.json", {
      app: TARGET_APP,
      views: nextViews,
    });
    console.log("PUT views OK");
  }

  await api("DELETE", "/k/v1/preview/app/form/fields.json", {
    app: TARGET_APP,
    fields: present,
  });
  console.log("DELETE fields OK");

  await deployAndWait(TARGET_APP);

  const published = await api(
    "GET",
    `/k/v1/app/form/fields.json?app=${TARGET_APP}`,
  );
  console.log("--- 公開確認 ---");
  for (const code of DELETE_CODES) {
    console.log(code, published.properties?.[code] ? "STILL PRESENT" : "deleted");
  }
  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
