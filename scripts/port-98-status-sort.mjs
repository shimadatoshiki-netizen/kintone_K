#!/usr/bin/env node
/**
 * prod 98 に 350 と同じ電話ステータス並び構成を入れる。
 * - 電話ステータスから「確認済み（完了）」を外す（あれば）
 * - 計算フィールド 電話ステータス順
 * - 一覧ビューをその順でソート
 * - 既存レコードの計算値を再計算
 *
 * Usage:
 *   node scripts/port-98-status-sort.mjs
 *   node scripts/port-98-status-sort.mjs --dry-run
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.prod", quiet: true });

const APP_ID = 98;
const SORT_CODE = "電話ステータス順";
const CONFIRMED = "確認済み（完了）";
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
    'IF(OR(電話ステータス = "電話対応のみ（完了）", 電話ステータス = "完了"), 5, 0))))))',
  hideExpression: true,
  format: "NUMBER",
  displayScale: "0",
};

const REPORT_STATUS = {
  type: "DROP_DOWN",
  code: "報告時電話ステータス",
  label: "電話ステータス",
  noLabel: false,
  required: false,
  options: {
    未処理: { label: "未処理", index: "0" },
    "確認済み（完了）": { label: "確認済み（完了）", index: "1" },
  },
  defaultValue: "未処理",
};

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
  console.log("deploy 開始", appId);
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

async function inspect() {
  const published = await api("GET", `/k/v1/app/form/fields.json?app=${APP_ID}`);
  const props = published.properties || {};
  console.log(
    "電話ステータス",
    Object.keys(props.電話ステータス?.options || {}),
  );
  console.log(
    "報告時電話ステータス",
    Object.keys(props.報告時電話ステータス?.options || {}),
    props.報告時電話ステータス ? "" : "MISSING",
  );
  console.log("電話ステータス順", props[SORT_CODE]?.type || "MISSING");
  const countRes = await api(
    "GET",
    `/k/v1/records.json?app=${APP_ID}&query=${encodeURIComponent("limit 1")}&totalCount=true`,
  );
  console.log("records", countRes.totalCount);
}

async function stripConfirmedOption(preview) {
  const field = preview.properties?.電話ステータス;
  if (!field?.options?.[CONFIRMED]) {
    console.log("電話ステータスに確認済みなし");
    return false;
  }
  const options = { ...field.options };
  delete options[CONFIRMED];
  const next = dropdownForPut({ ...field, options });
  if (next.defaultValue === CONFIRMED) next.defaultValue = "未処理";
  if (dryRun) {
    console.log("dry-run: remove 確認済み from 電話ステータス", Object.keys(options));
    return true;
  }
  await api("PUT", "/k/v1/preview/app/form/fields.json", {
    app: APP_ID,
    properties: { 電話ステータス: next },
  });
  console.log("PUT 電話ステータス 確認済み削除 OK");
  return true;
}

async function ensureReportStatus(preview) {
  const existing = preview.properties?.報告時電話ステータス;
  if (!existing) {
    if (dryRun) {
      console.log("dry-run: POST 報告時電話ステータス");
      return;
    }
    await api("POST", "/k/v1/preview/app/form/fields.json", {
      app: APP_ID,
      properties: { 報告時電話ステータス: REPORT_STATUS },
    });
    console.log("POST 報告時電話ステータス OK");
    return;
  }
  if (dryRun) {
    console.log("報告時電話ステータス既存", Object.keys(existing.options || {}));
    return;
  }
  await api("PUT", "/k/v1/preview/app/form/fields.json", {
    app: APP_ID,
    properties: { 報告時電話ステータス: REPORT_STATUS },
  });
  console.log("PUT 報告時電話ステータス OK");
}

async function addSortField(preview) {
  const existing = preview.properties?.[SORT_CODE];
  if (existing) {
    console.log("電話ステータス順 既存", existing.type);
    if (!dryRun) {
      await api("PUT", "/k/v1/preview/app/form/fields.json", {
        app: APP_ID,
        properties: { [SORT_CODE]: SORT_FIELD },
      });
      console.log("PUT", SORT_CODE, "OK");
    }
  } else if (!dryRun) {
    await api("POST", "/k/v1/preview/app/form/fields.json", {
      app: APP_ID,
      properties: { [SORT_CODE]: SORT_FIELD },
    });
    console.log("POST", SORT_CODE, "OK");
  } else {
    console.log("dry-run: POST", SORT_CODE);
  }
}

async function updateLayoutAndViews() {
  const layoutRes = await api(
    "GET",
    `/k/v1/preview/app/form/layout.json?app=${APP_ID}`,
  );
  const nextLayout = insertSortField(layoutRes.layout || []);
  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/layout.json", {
      app: APP_ID,
      layout: nextLayout,
    });
    console.log("PUT layout OK");
  }

  const viewsRes = await api(
    "GET",
    `/k/v1/preview/app/views.json?app=${APP_ID}`,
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
      app: APP_ID,
      views: nextViews,
    });
    console.log("PUT views OK");
  }
}

async function setSiteNameRequired(required) {
  const preview = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${APP_ID}`,
  );
  const field = preview.properties?.現場名;
  if (!field) throw new Error("現場名が見つかりません");
  const next = {
    type: field.type,
    code: field.code,
    label: field.label,
    noLabel: field.noLabel,
    required,
    minLength: field.minLength ?? "",
    maxLength: field.maxLength ?? "",
    expression: field.expression ?? "",
    hideExpression: field.hideExpression ?? false,
    unique: field.unique ?? false,
    defaultValue: field.defaultValue ?? "",
  };
  if (dryRun) {
    console.log("dry-run: 現場名 required", required);
    return;
  }
  await api("PUT", "/k/v1/preview/app/form/fields.json", {
    app: APP_ID,
    properties: { 現場名: next },
  });
  await deployAndWait(APP_ID);
  console.log("現場名 required", required);
}

async function recalcRecords() {
  await setSiteNameRequired(false);
  let total = 0;
  try {
    const cursor = await api("POST", "/k/v1/records/cursor.json", {
      app: APP_ID,
      fields: ["$id", "電話ステータス"],
      size: 500,
    });
    try {
      while (true) {
        const page = await api(
          "GET",
          `/k/v1/records/cursor.json?id=${encodeURIComponent(cursor.id)}`,
        );
        const records = (page.records || []).filter((record) => record.電話ステータス?.value);
        if (records.length && !dryRun) {
          for (let i = 0; i < records.length; i += 100) {
            const chunk = records.slice(i, i + 100);
            await api("PUT", "/k/v1/records.json", {
              app: APP_ID,
              records: chunk.map((record) => ({
                id: record.$id.value,
                record: {
                  電話ステータス: { value: record.電話ステータス.value },
                },
              })),
            });
          }
        }
        total += records.length;
        console.log("recalc", total);
        if (!page.next) break;
      }
    } finally {
      try {
        await api("DELETE", "/k/v1/records/cursor.json", { id: cursor.id });
      } catch {
        // already consumed
      }
    }
    console.log("recalc done", total);
  } finally {
    await setSiteNameRequired(true);
  }
}

async function main() {
  console.log(`=== 98 電話ステータス並び ${dryRun ? "(dry-run)" : ""} ===`);
  await inspect();
  const preview = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${APP_ID}`,
  );
  await stripConfirmedOption(preview);
  await ensureReportStatus(preview);
  await addSortField(preview);
  await updateLayoutAndViews();
  if (!dryRun) await deployAndWait(APP_ID);
  if (!dryRun) await recalcRecords();
  if (!dryRun) {
    const published = await api("GET", `/k/v1/app/form/fields.json?app=${APP_ID}`);
    console.log(
      "電話ステータス",
      Object.keys(published.properties?.電話ステータス?.options || {}),
    );
    console.log(
      "報告時",
      Object.keys(published.properties?.報告時電話ステータス?.options || {}),
    );
    console.log(SORT_CODE, published.properties?.[SORT_CODE]?.type || "MISSING");
  }
  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
