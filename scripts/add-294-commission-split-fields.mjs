#!/usr/bin/env node
/**
 * 工事報告294のコミッション行直下に、
 * 分割入力（最大3件: 金額 + 営業担当 USER_SELECT）を追加して deploy する。
 *
 * Usage:
 *   node scripts/add-294-commission-split-fields.mjs
 *   node scripts/add-294-commission-split-fields.mjs --dry-run
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.dev", quiet: true });

const TARGET_APP = 294;
const ANCHOR_ROW_CODES = [
  "コミッション率_js",
  "コミッション",
  "コミッション_手入力",
];
const dryRun = process.argv.includes("--dry-run");

const SPLIT_FIELDS = [
  {
    amount: {
      type: "NUMBER",
      code: "コミッション_分割1",
      label: "コミッション①",
      noLabel: false,
      required: false,
      minValue: "",
      maxValue: "",
      digit: true,
      unique: false,
      defaultValue: "",
      displayScale: "",
      unit: "円",
      unitPosition: "AFTER",
    },
    user: {
      type: "USER_SELECT",
      code: "コミッション_担当1",
      label: "担当①",
      noLabel: false,
      required: false,
      entities: [],
      defaultValue: [],
    },
  },
  {
    amount: {
      type: "NUMBER",
      code: "コミッション_分割2",
      label: "コミッション②",
      noLabel: false,
      required: false,
      minValue: "",
      maxValue: "",
      digit: true,
      unique: false,
      defaultValue: "",
      displayScale: "",
      unit: "円",
      unitPosition: "AFTER",
    },
    user: {
      type: "USER_SELECT",
      code: "コミッション_担当2",
      label: "担当②",
      noLabel: false,
      required: false,
      entities: [],
      defaultValue: [],
    },
  },
  {
    amount: {
      type: "NUMBER",
      code: "コミッション_分割3",
      label: "コミッション③",
      noLabel: false,
      required: false,
      minValue: "",
      maxValue: "",
      digit: true,
      unique: false,
      defaultValue: "",
      displayScale: "",
      unit: "円",
      unitPosition: "AFTER",
    },
    user: {
      type: "USER_SELECT",
      code: "コミッション_担当3",
      label: "担当③",
      noLabel: false,
      required: false,
      entities: [],
      defaultValue: [],
    },
  },
];

const baseUrl = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
const username = process.env.KINTONE_USERNAME || "";
const password = process.env.KINTONE_PASSWORD || "";

if (!baseUrl || !username || !password) {
  console.error(
    "KINTONE_BASE_URL / KINTONE_USERNAME / KINTONE_PASSWORD が必要です (.env.dev)",
  );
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
      if (value != null) url.searchParams.set(key, String(value));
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

function findCommissionRowIndex(layout) {
  for (let i = 0; i < (layout || []).length; i += 1) {
    const row = layout[i];
    if (row.type !== "ROW") continue;
    const codes = (row.fields || []).map((f) => f.code);
    const hit = ANCHOR_ROW_CODES.every((code) => codes.includes(code));
    if (hit) return i;
  }
  return -1;
}

function buildLayoutRows() {
  return SPLIT_FIELDS.map((pair) => ({
    type: "ROW",
    fields: [
      {
        type: "NUMBER",
        code: pair.amount.code,
        size: { width: "160" },
      },
      {
        type: "USER_SELECT",
        code: pair.user.code,
        size: { width: "280" },
      },
    ],
  }));
}

async function main() {
  console.log(
    `=== 294 コミッション分割フィールド追加 ${dryRun ? "(dry-run)" : ""} ===`,
  );

  const previewForm = await api("GET", "/k/v1/preview/app/form/fields.json", {
    app: TARGET_APP,
  });
  const props = previewForm.properties || {};

  const toCreate = {};
  for (const pair of SPLIT_FIELDS) {
    if (!props[pair.amount.code]) toCreate[pair.amount.code] = pair.amount;
    else console.log("既存:", pair.amount.code);
    if (!props[pair.user.code]) toCreate[pair.user.code] = pair.user;
    else console.log("既存:", pair.user.code);
  }

  if (Object.keys(toCreate).length) {
    console.log("追加フィールド:", Object.keys(toCreate).join(", "));
    if (!dryRun) {
      await api("POST", "/k/v1/preview/app/form/fields.json", {
        app: TARGET_APP,
        properties: toCreate,
      });
      console.log("POST fields OK");
    }
  } else {
    console.log("追加する新規フィールドなし（すべて既存）");
  }

  const layoutRes = await api("GET", "/k/v1/preview/app/form/layout.json", {
    app: TARGET_APP,
  });
  const layout = layoutRes.layout || [];
  const anchorIndex = findCommissionRowIndex(layout);
  if (anchorIndex < 0) {
    throw new Error("コミッション行（率/コミッション/手入力）が見つかりません");
  }
  console.log("アンカー行 index:", anchorIndex);

  const splitCodes = new Set(
    SPLIT_FIELDS.flatMap((p) => [p.amount.code, p.user.code]),
  );

  // 既存の分割行を除去してから、アンカー直下へ再配置
  const cleaned = layout.filter((row) => {
    if (row.type !== "ROW") return true;
    const codes = (row.fields || []).map((f) => f.code);
    return !codes.some((code) => splitCodes.has(code));
  });

  const newAnchorIndex = findCommissionRowIndex(cleaned);
  if (newAnchorIndex < 0) {
    throw new Error("クリーン後にコミッション行が見つかりません");
  }

  const insertRows = buildLayoutRows();
  cleaned.splice(newAnchorIndex + 1, 0, ...insertRows);

  console.log(
    "レイアウト挿入:",
    insertRows
      .map((r) => (r.fields || []).map((f) => f.code).join(" + "))
      .join(" / "),
  );

  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/layout.json", {
      app: TARGET_APP,
      layout: cleaned,
    });
    console.log("PUT layout OK");
    await deployAndWait(TARGET_APP);
    console.log("deploy 完了");
  } else {
    console.log("dry-run: 変更なし");
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
