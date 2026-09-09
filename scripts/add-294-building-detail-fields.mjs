#!/usr/bin/env node
/**
 * 工事報告294に建物詳細フィールド（_6_〜）を追加し、
 * `_5_面積` の直下へ配置して deploy する。
 *
 * Usage: node scripts/add-294-building-detail-fields.mjs
 *        node scripts/add-294-building-detail-fields.mjs --dry-run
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
  const field = {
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
  return field;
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

/**
 * 追加フィールド定義（_5_面積の続き）
 * 画像の行順にグループ配置する
 */
const NEW_FIELDS = {
  _6_床高: numberField("_6_床高", "6.床高", "cm"),
  _7_築年: numberField("_7_築年", "7.築年", "年"),
  _8_種別: radioField("_8_種別", "8.種別", ["持家", "貸家"]),
  _9_消毒歴: radioField("_9_消毒歴", "9.消毒歴", ["有", "無"]),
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
  console.log(`=== 294 建物詳細フィールド追加 ${dryRun ? "(dry-run)" : ""} ===`);

  const previewForm = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${TARGET_APP}`,
  );
  const existing = new Set(Object.keys(previewForm.properties || {}));
  const missing = Object.fromEntries(
    Object.entries(NEW_FIELDS).filter(([code]) => !existing.has(code)),
  );

  console.log("追加対象:", Object.keys(missing));
  console.log("既存スキップ:", Object.keys(NEW_FIELDS).filter((code) => existing.has(code)));

  if (!dryRun && Object.keys(missing).length > 0) {
    await api("POST", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: missing,
    });
    console.log("POST fields OK");
  }

  const afterFields = dryRun
    ? { properties: { ...(previewForm.properties || {}), ...NEW_FIELDS } }
    : await api("GET", `/k/v1/preview/app/form/fields.json?app=${TARGET_APP}`);

  const layoutRes = await api(
    "GET",
    `/k/v1/preview/app/form/layout.json?app=${TARGET_APP}`,
  );
  let layout = layoutRes.layout || [];
  const allNewCodes = Object.keys(NEW_FIELDS);
  const presentInLayout = collectLayoutCodes(layout);
  const missingInLayout = allNewCodes.filter(
    (code) => afterFields.properties?.[code] && !presentInLayout.has(code),
  );

  console.log("layout未配置:", missingInLayout);

  // 既に別位置にいる場合は一旦外して _5_面積直下へ寄せる
  const alreadyPlaced = allNewCodes.filter((code) => presentInLayout.has(code));
  if (alreadyPlaced.length > 0) {
    layout = removeCodesFromLayout(layout, alreadyPlaced);
    console.log("既存配置を一旦解除:", alreadyPlaced);
  }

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

  console.log(`_5_面積(index=${areaIndex}) の直後へ ${insertRows.length} 行を挿入`);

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
    for (const code of Object.keys(NEW_FIELDS)) {
      const field = published.properties?.[code];
      console.log(
        code,
        field ? `${field.type} / ${field.label}` : "MISSING",
      );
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
