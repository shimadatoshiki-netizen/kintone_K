#!/usr/bin/env node
/**
 * 294 建物詳細フィールドの番号ずれを修正する。
 *
 * - 他社: 番号なし（コード `他社` / ラベル `他社〇年前`）
 * - 床下を _10_ に、以降を1つずつ繰り上げ
 *
 * Usage: node scripts/fix-294-building-detail-field-numbers.mjs
 *        node scripts/fix-294-building-detail-field-numbers.mjs --dry-run
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.dev", quiet: true });

const TARGET_APP = 294;
const dryRun = process.argv.includes("--dry-run");

const baseUrl = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
const username = process.env.KINTONE_USERNAME || "";
const password = process.env.KINTONE_PASSWORD || "";

if (!baseUrl || !username || !password) {
  console.error("KINTONE_BASE_URL / KINTONE_USERNAME / KINTONE_PASSWORD が必要です (.env.dev)");
  process.exit(1);
}

const authHeader = Buffer.from(`${username}:${password}`).toString("base64");

function radioOptions(labels) {
  const options = {};
  labels.forEach((label, index) => {
    options[label] = { label, index: String(index) };
  });
  return options;
}

function numberField(code, label, unit) {
  return {
    type: "NUMBER",
    code,
    label,
    noLabel: false,
    required: false,
    minValue: "",
    maxValue: "",
    digit: false,
    unique: false,
    defaultValue: "",
    displayScale: "",
    unit: unit || "",
    unitPosition: "AFTER",
  };
}

function radioField(code, label, labels) {
  return {
    type: "RADIO_BUTTON",
    code,
    label,
    noLabel: false,
    required: false,
    options: radioOptions(labels),
    defaultValue: labels[0],
    align: "HORIZONTAL",
  };
}

function checkBoxField(code, label, labels) {
  return {
    type: "CHECK_BOX",
    code,
    label,
    noLabel: false,
    required: false,
    options: radioOptions(labels),
    defaultValue: [],
    align: "HORIZONTAL",
  };
}

/** 削除する旧フィールド（番号ずれ） */
const OLD_CODES = [
  "_10_他社",
  "_11_床下",
  "_12_換気",
  "_13_カビ",
  "_14_湿気",
  "_15_水漏れ",
  "_16_井戸",
  "_17_池",
  "_18_動物",
  "_19_動物詳細",
  "_20_ねがらみ",
];

/** 正しい定義（他社は番号なし、床下から _10_） */
const NEW_FIELDS = {
  他社: numberField("他社", "他社〇年前", "年前"),
  _10_床下: radioField("_10_床下", "10.床下", ["コンクリート", "土"]),
  _11_換気: radioField("_11_換気", "11.換気", ["良", "普", "悪"]),
  _12_カビ: radioField("_12_カビ", "12.カビ", ["多", "中", "少"]),
  _13_湿気: radioField("_13_湿気", "13.湿気", ["多", "中", "少"]),
  _14_水漏れ: radioField("_14_水漏れ", "14.水漏れ", ["有", "無"]),
  _15_井戸: radioField("_15_井戸", "15.井戸", ["有", "無"]),
  _16_池: radioField("_16_池", "16.池", ["有", "無"]),
  _17_動物: radioField("_17_動物", "17.動物", ["有", "無"]),
  _18_動物詳細: checkBoxField("_18_動物詳細", "18.動物詳細", ["犬", "猫", "鳥", "魚"]),
  _19_ねがらみ: radioField("_19_ねがらみ", "19.ねがらみ", ["有", "無"]),
};

const KEEP_CODES = ["_6_床高", "_7_築年", "_8_種別", "_9_消毒歴"];

const LAYOUT_GROUPS = [
  ["_6_床高", "_7_築年", "_8_種別"],
  ["_9_消毒歴", "他社"],
  ["_10_床下", "_11_換気"],
  ["_12_カビ", "_13_湿気"],
  ["_14_水漏れ", "_15_井戸", "_16_池"],
  ["_17_動物", "_18_動物詳細"],
  ["_19_ねがらみ"],
];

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

function collectLayoutCodes(layout, out = new Set()) {
  for (const node of layout || []) {
    if (node.type === "ROW") {
      for (const field of node.fields || []) {
        if (field.code) out.add(field.code);
      }
    }
    if (node.layout) collectLayoutCodes(node.layout, out);
  }
  return out;
}

function findAreaRowIndex(layout) {
  return (layout || []).findIndex((row) => {
    if (row.type !== "ROW") return false;
    return (row.fields || []).some((field) => field.code === "_5_面積");
  });
}

function removeCodesFromLayout(layout, codesToRemove) {
  const removeSet = new Set(codesToRemove);
  return (layout || [])
    .map((row) => {
      if (row.type !== "ROW") return row;
      const fields = (row.fields || []).filter((field) => !removeSet.has(field.code));
      if (fields.length === 0) return null;
      return { ...row, fields };
    })
    .filter(Boolean);
}

function buildLayoutRows(properties, codesGroups) {
  return codesGroups.map((codes) => ({
    type: "ROW",
    fields: codes.map((code) => {
      const field = properties[code];
      return {
        type: field.type,
        code,
        size: {
          width: field.type === "CHECK_BOX" || field.type === "RADIO_BUTTON" ? "250" : "120",
        },
      };
    }),
  }));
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
  console.log(`=== 294 建物詳細フィールド番号修正 ${dryRun ? "(dry-run)" : ""} ===`);

  const previewForm = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${TARGET_APP}`,
  );
  const existing = previewForm.properties || {};

  const toDelete = OLD_CODES.filter((code) => existing[code]);
  console.log("削除対象:", toDelete);

  if (!dryRun && toDelete.length > 0) {
    await api("DELETE", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      fields: toDelete,
    });
    console.log("DELETE fields OK");
  }

  const afterDelete = dryRun
    ? existing
    : (await api("GET", `/k/v1/preview/app/form/fields.json?app=${TARGET_APP}`)).properties || {};

  const missing = Object.fromEntries(
    Object.entries(NEW_FIELDS).filter(([code]) => !afterDelete[code]),
  );
  console.log("追加対象:", Object.keys(missing));

  if (!dryRun && Object.keys(missing).length > 0) {
    await api("POST", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: missing,
    });
    console.log("POST fields OK");
  }

  const afterFields = dryRun
    ? { properties: { ...afterDelete, ...NEW_FIELDS } }
    : await api("GET", `/k/v1/preview/app/form/fields.json?app=${TARGET_APP}`);

  const layoutRes = await api(
    "GET",
    `/k/v1/preview/app/form/layout.json?app=${TARGET_APP}`,
  );
  let layout = layoutRes.layout || [];

  const allManagedCodes = [
    ...KEEP_CODES,
    ...Object.keys(NEW_FIELDS),
    ...OLD_CODES,
  ];
  layout = removeCodesFromLayout(layout, allManagedCodes);

  const areaIndex = findAreaRowIndex(layout);
  if (areaIndex < 0) {
    throw new Error("layout に _5_面積 が見つかりません");
  }

  const insertRows = buildLayoutRows(afterFields.properties, LAYOUT_GROUPS);
  layout = [
    ...layout.slice(0, areaIndex + 1),
    ...insertRows,
    ...layout.slice(areaIndex + 1),
  ];

  console.log(`_5_面積(index=${areaIndex}) の直後へ ${insertRows.length} 行を配置`);
  console.log("配置コード:", collectLayoutCodes(insertRows));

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
    console.log("--- 公開フォーム確認 ---");
    for (const code of [...KEEP_CODES, ...Object.keys(NEW_FIELDS)]) {
      const field = published.properties?.[code];
      console.log(
        code,
        field ? `${field.type} / ${field.label}` : "MISSING",
      );
    }
    for (const code of OLD_CODES) {
      if (published.properties?.[code]) {
        console.log("旧コード残存:", code);
      }
    }
  } else {
    console.log("dry-run: API 書き込みなし");
  }

  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
