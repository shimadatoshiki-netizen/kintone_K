#!/usr/bin/env node
/**
 * 294 工事報告の テーブル_15（工事実績）右端に「作業者」を追加する。
 * 選択肢は 302 担当者マスタの 文字列__1行_（担当者名）登録一覧から生成（複数選択）。
 *
 * Usage:
 *   node scripts/add-294-work-result-workers.mjs
 *   node scripts/add-294-work-result-workers.mjs --dry-run
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.dev", quiet: true });

const TARGET_APP = 294;
const MASTER_APP = 302;
const SUBTABLE_CODE = "テーブル_15";
const FIELD_CODE = "作業者_実績";
const FIELD_LABEL = "作業者";
const MASTER_NAME_FIELD = "文字列__1行_";
const dryRun = process.argv.includes("--dry-run");

const baseUrl = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
const username = process.env.KINTONE_USERNAME || "";
const password = process.env.KINTONE_PASSWORD || "";

if (!baseUrl || !username || !password) {
  console.error("KINTONE_BASE_URL / KINTONE_USERNAME / KINTONE_PASSWORD が必要です (.env.dev)");
  process.exit(1);
}

const authHeader = Buffer.from(`${username}:${password}`).toString("base64");

async function api(method, path, body) {
  const headers = {
    "X-Cybozu-Authorization": authHeader,
    Accept: "application/json",
  };
  if (body && method !== "GET") {
    headers["Content-Type"] = "application/json";
  }

  const url = new URL(`${baseUrl}${path}`);
  const init = { method, headers };
  if (method === "GET" && body) {
    Object.entries(body).forEach(([key, value]) => {
      if (Array.isArray(value)) {
        value.forEach((v, i) => url.searchParams.set(`${key}[${i}]`, String(v)));
      } else if (value != null && typeof value === "object") {
        // skip
      } else if (value != null) {
        url.searchParams.set(key, String(value));
      }
    });
  } else if (body) {
    init.body = JSON.stringify(body);
  }

  const res = await fetch(url, init);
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

async function fetchAllWorkerNames() {
  const names = [];
  let offset = 0;
  const limit = 500;

  for (;;) {
    const res = await api("GET", "/k/v1/records.json", {
      app: MASTER_APP,
      query: `order by $id asc limit ${limit} offset ${offset}`,
      fields: [MASTER_NAME_FIELD, "$id"],
    });
    const records = res.records || [];
    records.forEach((rec) => {
      const name = String(rec[MASTER_NAME_FIELD]?.value || "").trim();
      if (name) names.push(name);
    });
    if (records.length < limit) break;
    offset += limit;
  }

  // 重複除去（表示順は登録順のまま）
  const seen = new Set();
  return names.filter((name) => {
    if (seen.has(name)) return false;
    seen.add(name);
    return true;
  });
}

function buildOptions(names) {
  const options = {};
  names.forEach((name, index) => {
    options[name] = { label: name, index: String(index) };
  });
  return options;
}

function findSubtableInLayout(layout) {
  for (let i = 0; i < (layout || []).length; i += 1) {
    const node = layout[i];
    if (node.type === "SUBTABLE" && node.code === SUBTABLE_CODE) {
      return { node, index: i, parent: layout };
    }
    if (node.layout) {
      const found = findSubtableInLayout(node.layout);
      if (found) return found;
    }
  }
  return null;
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
  console.log(`=== 294 テーブル_15 に作業者追加 ${dryRun ? "(dry-run)" : ""} ===`);

  const workerNames = await fetchAllWorkerNames();
  console.log(`302 担当者名: ${workerNames.length} 件`);
  if (workerNames.length === 0) {
    throw new Error("302 に担当者名（文字列__1行_）が1件もありません");
  }
  console.log("例:", workerNames.slice(0, 5).join(", "));

  const options = buildOptions(workerNames);
  const workerField = {
    type: "MULTI_SELECT",
    code: FIELD_CODE,
    label: FIELD_LABEL,
    noLabel: false,
    required: false,
    options,
    defaultValue: [],
  };

  const previewForm = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${TARGET_APP}`,
  );
  const subtable = previewForm.properties?.[SUBTABLE_CODE];
  if (!subtable || subtable.type !== "SUBTABLE") {
    throw new Error(`${SUBTABLE_CODE} が見つかりません`);
  }

  const existingWorker = subtable.fields?.[FIELD_CODE];
  if (existingWorker) {
    console.log("既存フィールドあり → 選択肢を更新");
    if (!dryRun) {
      await api("PUT", "/k/v1/preview/app/form/fields.json", {
        app: TARGET_APP,
        properties: {
          [SUBTABLE_CODE]: {
            type: "SUBTABLE",
            code: SUBTABLE_CODE,
            label: subtable.label || "工事実績",
            fields: {
              [FIELD_CODE]: {
                type: "MULTI_SELECT",
                code: FIELD_CODE,
                label: FIELD_LABEL,
                noLabel: false,
                required: false,
                options,
                defaultValue: existingWorker.defaultValue || [],
              },
            },
          },
        },
      });
      console.log("PUT options OK");
    }
  } else {
    console.log("新規フィールド追加");
    if (!dryRun) {
      await api("POST", "/k/v1/preview/app/form/fields.json", {
        app: TARGET_APP,
        properties: {
          [SUBTABLE_CODE]: {
            type: "SUBTABLE",
            code: SUBTABLE_CODE,
            label: subtable.label || "工事実績",
            fields: {
              [FIELD_CODE]: workerField,
            },
          },
        },
      });
      console.log("POST field OK");
    }
  }

  const layoutRes = await api(
    "GET",
    `/k/v1/preview/app/form/layout.json?app=${TARGET_APP}`,
  );
  const layout = layoutRes.layout || [];
  const found = findSubtableInLayout(layout);
  if (!found) {
    throw new Error("layout に テーブル_15 が見つかりません");
  }

  const fields = [...(found.node.fields || [])].filter(
    (f) => f.code !== FIELD_CODE,
  );
  fields.push({
    type: "MULTI_SELECT",
    code: FIELD_CODE,
    size: { width: "250" },
  });
  found.node.fields = fields;
  console.log(
    "layout 列順:",
    fields.map((f) => f.code).join(" → "),
  );

  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/layout.json", {
      app: TARGET_APP,
      layout,
    });
    console.log("PUT layout OK");
    await deployAndWait(TARGET_APP);

    const published = await api(
      "GET",
      `/k/v1/app/form/fields.json?app=${TARGET_APP}`,
    );
    const pubField = published.properties?.[SUBTABLE_CODE]?.fields?.[FIELD_CODE];
    console.log("--- 公開確認 ---");
    console.log(
      FIELD_CODE,
      pubField
        ? `${pubField.type} / ${pubField.label} / options=${Object.keys(pubField.options || {}).length}`
        : "MISSING",
    );
  } else {
    console.log("dry-run: API 書き込みなし");
  }

  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
