#!/usr/bin/env node
/**
 * 355 / 350 に一覧用の並び順フィールドを追加する。
 * 表示上のステータス順:
 *   未処理 → 処理中 → 現地調査アプリへ → 見積りアプリへ
 *   → 電話対応のみ（完了） → 確認済み（完了）
 *
 * Usage:
 *   node scripts/add-350-355-status-sort.mjs
 *   node scripts/add-350-355-status-sort.mjs --dry-run
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.dev", quiet: true });

const APP_IDS = [355, 350];
const SORT_CODE = "電話ステータス順";
const dryRun = process.argv.includes("--dry-run");

const SORT_FIELD = {
  type: "CALC",
  code: SORT_CODE,
  label: "電話ステータス順",
  noLabel: true,
  required: false,
  expression:
    'IF(AND(通話項目 = "報告", 報告時電話ステータス = "確認済み（完了）"), 6,' +
    'IF(電話ステータス = "未処理", 1,' +
    'IF(電話ステータス = "処理中", 2,' +
    'IF(電話ステータス = "現地調査アプリへ", 3,' +
    'IF(電話ステータス = "見積りアプリへ", 4,' +
    'IF(電話ステータス = "電話対応のみ（完了）", 5, 0))))))',
  hideExpression: true,
  format: "NUMBER",
  displayScale: "0",
};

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

function insertSortField(layout) {
  const sortRow = {
    type: "ROW",
    fields: [{ type: "CALC", code: SORT_CODE, size: { width: "193" } }],
  };
  let placed = false;
  const next = removeCodesFromLayout(layout, [SORT_CODE]).map((node) => {
    if (node.type === "GROUP" && node.code === "共通項目") {
      placed = true;
      return { ...node, layout: [...(node.layout || []), sortRow] };
    }
    return node;
  });
  if (!placed) next.push(sortRow);
  return next;
}

function withStatusSort(sort) {
  const parts = String(sort || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .filter((item) => !item.startsWith(SORT_CODE) && !/^電話ステータス\s+(asc|desc)$/i.test(item));
  return [SORT_CODE + " asc", ...parts].join(", ");
}

function cleanViewForPut(view) {
  const out = {
    type: view.type,
    name: view.name,
    index: String(view.index),
  };
  if (view.filterCond != null) out.filterCond = view.filterCond;
  if (view.sort != null) out.sort = view.sort;
  if (view.type === "LIST") {
    out.fields = (view.fields || []).filter((code) => code !== SORT_CODE);
    out.sort = withStatusSort(view.sort);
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

async function addSortField(appId) {
  console.log(`\n--- app ${appId} ---`);
  const preview = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${appId}`,
  );
  const existing = preview.properties?.[SORT_CODE];
  if (existing) {
    console.log("既存あり", existing.type);
    if (!dryRun) {
      await api("PUT", "/k/v1/preview/app/form/fields.json", {
        app: appId,
        properties: { [SORT_CODE]: SORT_FIELD },
      });
      console.log("PUT", SORT_CODE, "OK");
    }
  } else if (!dryRun) {
    await api("POST", "/k/v1/preview/app/form/fields.json", {
      app: appId,
      properties: { [SORT_CODE]: SORT_FIELD },
    });
    console.log("POST", SORT_CODE, "OK");
  } else {
    console.log("dry-run: POST", SORT_CODE);
  }

  const layoutRes = await api(
    "GET",
    `/k/v1/preview/app/form/layout.json?app=${appId}`,
  );
  const nextLayout = insertSortField(layoutRes.layout || []);
  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/layout.json", {
      app: appId,
      layout: nextLayout,
    });
    console.log("PUT layout OK");
  }

  const viewsRes = await api(
    "GET",
    `/k/v1/preview/app/views.json?app=${appId}`,
  );
  const nextViews = {};
  for (const [name, view] of Object.entries(viewsRes.views || {})) {
    const next = cleanViewForPut(view);
    nextViews[name] = next;
    if (view.type === "LIST") {
      console.log(`view「${name}」sort: ${view.sort || "(なし)"} → ${next.sort}`);
    }
  }
  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/views.json", {
      app: appId,
      views: nextViews,
    });
    console.log("PUT views OK");
  }
}

async function main() {
  console.log(`=== 電話ステータス順 ${dryRun ? "(dry-run)" : ""} ===`);
  for (const appId of APP_IDS) {
    await addSortField(appId);
  }
  if (!dryRun) await deployAndWait(APP_IDS);
  if (!dryRun) {
    for (const appId of APP_IDS) {
      const published = await api(
        "GET",
        `/k/v1/app/form/fields.json?app=${appId}`,
      );
      const field = published.properties?.[SORT_CODE];
      console.log(appId, SORT_CODE, field?.type || "MISSING", field?.expression || "");
    }
  }
  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
