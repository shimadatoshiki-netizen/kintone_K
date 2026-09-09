#!/usr/bin/env node
/**
 * dev 294 で追加したフォーム差分を prod 97 に反映する。
 * - 建物詳細 _6_〜_19_ / 他社
 * - テーブル_15 作業者_実績（選択肢は担当者マスタ 89）
 * - コミッション分割 1〜3 + 担当 USER_SELECT
 *
 * Usage:
 *   node scripts/port-dev294-fields-to-prod97.mjs
 *   node scripts/port-dev294-fields-to-prod97.mjs --dry-run
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.prod", quiet: true });

const TARGET_APP = 97;
const MASTER_APP = 89;
const MASTER_NAME_FIELD = "文字列__1行_";
const SUBTABLE_CODE = "テーブル_15";
const WORKER_FIELD_CODE = "作業者_実績";
const dryRun = process.argv.includes("--dry-run");

const baseUrl = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
const username = process.env.KINTONE_USERNAME || "";
const password = process.env.KINTONE_PASSWORD || "";

if (!baseUrl || !username || !password) {
  console.error(".env.prod の KINTONE_BASE_URL / USERNAME / PASSWORD が必要です");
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

const BUILDING_FIELDS = {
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
  _18_動物詳細: checkBoxField("_18_動物詳細", "18.動物詳細", [
    "犬",
    "猫",
    "鳥",
    "魚",
  ]),
  _19_ねがらみ: radioField("_19_ねがらみ", "19.ねがらみ", ["有", "無"]),
};

const BUILDING_LAYOUT_GROUPS = [
  ["_6_床高", "_7_築年", "_8_種別"],
  ["_9_消毒歴", "他社"],
  ["_10_床下", "_11_換気"],
  ["_12_カビ", "_13_湿気"],
  ["_14_水漏れ", "_15_井戸", "_16_池"],
  ["_17_動物", "_18_動物詳細"],
  ["_19_ねがらみ"],
];

const COMMISSION_SPLITS = [1, 2, 3].map((n) => ({
  amount: {
    type: "NUMBER",
    code: `コミッション_分割${n}`,
    label: `コミッション${["①", "②", "③"][n - 1]}`,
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
    code: `コミッション_担当${n}`,
    label: `担当${["①", "②", "③"][n - 1]}`,
    noLabel: false,
    required: false,
    entities: [],
    defaultValue: [],
  },
}));

async function api(method, path, body) {
  const headers = {
    "X-Cybozu-Authorization": authHeader,
    Accept: "application/json",
  };
  if (body && method !== "GET") headers["Content-Type"] = "application/json";

  const url = new URL(`${baseUrl}${path}`);
  const init = { method, headers };
  if (method === "GET" && body) {
    Object.entries(body).forEach(([k, v]) => {
      if (Array.isArray(v)) {
        v.forEach((item, i) => {
          url.searchParams.set(`${k}[${i}]`, String(item));
        });
      } else if (v != null) {
        url.searchParams.set(k, String(v));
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
  return new Promise((r) => setTimeout(r, ms));
}

async function deployAndWait(appId) {
  await api("POST", "/k/v1/preview/app/deploy.json", {
    apps: [{ app: appId }],
  });
  console.log("deploy 開始 app=", appId);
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

function collectLayoutCodes(layout, out = new Set()) {
  (layout || []).forEach((row) => {
    if (row.type === "ROW") {
      (row.fields || []).forEach((f) => f.code && out.add(f.code));
    } else if (row.type === "SUBTABLE" && row.code) {
      out.add(row.code);
    } else if (row.layout) {
      collectLayoutCodes(row.layout, out);
    }
  });
  return out;
}

function removeCodesFromLayout(layout, codes) {
  const set = new Set(codes);
  return (layout || [])
    .map((row) => {
      if (row.type === "ROW") {
        const fields = (row.fields || []).filter((f) => !set.has(f.code));
        if (!fields.length) return null;
        return { ...row, fields };
      }
      if (row.layout) {
        return { ...row, layout: removeCodesFromLayout(row.layout, codes) };
      }
      return row;
    })
    .filter(Boolean);
}

function findRowIndexByCode(layout, code) {
  for (let i = 0; i < (layout || []).length; i += 1) {
    const row = layout[i];
    if (row.type !== "ROW") continue;
    if ((row.fields || []).some((f) => f.code === code)) return i;
  }
  return -1;
}

function findCommissionRowIndex(layout) {
  for (let i = 0; i < (layout || []).length; i += 1) {
    const row = layout[i];
    if (row.type !== "ROW") continue;
    const codes = (row.fields || []).map((f) => f.code);
    if (
      codes.includes("コミッション率_js") &&
      codes.includes("コミッション") &&
      codes.includes("コミッション_手入力")
    ) {
      return i;
    }
  }
  return -1;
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

function buildBuildingRows(properties) {
  return BUILDING_LAYOUT_GROUPS.map((group) => ({
    type: "ROW",
    fields: group
      .filter((code) => properties[code])
      .map((code) => ({
        type: properties[code].type,
        code,
        size: { width: "160" },
      })),
  })).filter((row) => row.fields.length);
}

async function fetchMasterNames() {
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
  const seen = new Set();
  return names.filter((n) => {
    if (seen.has(n)) return false;
    seen.add(n);
    return true;
  });
}

async function addBuildingFields(props) {
  console.log("\n=== 建物詳細フィールド ===");
  const missing = Object.fromEntries(
    Object.entries(BUILDING_FIELDS).filter(([code]) => !props[code]),
  );
  console.log("追加:", Object.keys(missing));
  if (!dryRun && Object.keys(missing).length) {
    await api("POST", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: missing,
    });
  }
}

async function addWorkerField(props, workerNames) {
  console.log("\n=== 作業者_実績 ===");
  const options = {};
  workerNames.forEach((name, index) => {
    options[name] = { label: name, index: String(index) };
  });
  const sub = props[SUBTABLE_CODE];
  if (!sub || sub.type !== "SUBTABLE") {
    throw new Error(`${SUBTABLE_CODE} がありません`);
  }
  const workerField = {
    type: "MULTI_SELECT",
    code: WORKER_FIELD_CODE,
    label: "作業者",
    noLabel: false,
    required: false,
    options,
    defaultValue: [],
  };

  if (sub.fields?.[WORKER_FIELD_CODE]) {
    console.log("既存 → 選択肢更新");
    if (!dryRun) {
      await api("PUT", "/k/v1/preview/app/form/fields.json", {
        app: TARGET_APP,
        properties: {
          [SUBTABLE_CODE]: {
            type: "SUBTABLE",
            code: SUBTABLE_CODE,
            label: sub.label || "工事実績",
            fields: {
              [WORKER_FIELD_CODE]: {
                ...workerField,
                defaultValue: sub.fields[WORKER_FIELD_CODE].defaultValue || [],
              },
            },
          },
        },
      });
    }
  } else {
    console.log("新規追加");
    if (!dryRun) {
      await api("POST", "/k/v1/preview/app/form/fields.json", {
        app: TARGET_APP,
        properties: {
          [SUBTABLE_CODE]: {
            type: "SUBTABLE",
            code: SUBTABLE_CODE,
            label: sub.label || "工事実績",
            fields: { [WORKER_FIELD_CODE]: workerField },
          },
        },
      });
    }
  }
}

async function addCommissionSplits(props) {
  console.log("\n=== コミッション分割 ===");
  const toCreate = {};
  COMMISSION_SPLITS.forEach((pair) => {
    if (!props[pair.amount.code]) toCreate[pair.amount.code] = pair.amount;
    if (!props[pair.user.code]) toCreate[pair.user.code] = pair.user;
  });
  console.log("追加:", Object.keys(toCreate));
  if (!dryRun && Object.keys(toCreate).length) {
    await api("POST", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: toCreate,
    });
  }
}

async function updateLayout() {
  console.log("\n=== レイアウト更新 ===");
  const fieldsRes = await api("GET", "/k/v1/preview/app/form/fields.json", {
    app: TARGET_APP,
  });
  const props = fieldsRes.properties || {};
  let layoutRes = await api("GET", "/k/v1/preview/app/form/layout.json", {
    app: TARGET_APP,
  });
  let layout = layoutRes.layout || [];

  // building
  const buildingCodes = Object.keys(BUILDING_FIELDS);
  layout = removeCodesFromLayout(layout, buildingCodes);
  const areaIndex = findRowIndexByCode(layout, "_5_面積");
  if (areaIndex < 0) throw new Error("_5_面積 が見つかりません");
  const buildingRows = buildBuildingRows(props);
  layout = [
    ...layout.slice(0, areaIndex + 1),
    ...buildingRows,
    ...layout.slice(areaIndex + 1),
  ];
  console.log(`建物詳細 ${buildingRows.length} 行を _5_面積 直下へ`);

  // worker field order inside subtable
  const found = findSubtableInLayout(layout);
  if (found && props[SUBTABLE_CODE]?.fields?.[WORKER_FIELD_CODE]) {
    const fields = found.node.fields || [];
    const without = fields.filter((f) => f.code !== WORKER_FIELD_CODE);
    without.push({
      type: "MULTI_SELECT",
      code: WORKER_FIELD_CODE,
      size: { width: "193" },
    });
    found.node.fields = without;
    console.log("作業者_実績 をテーブル_15 右端へ");
  }

  // commission splits under commission row
  const splitCodes = COMMISSION_SPLITS.flatMap((p) => [
    p.amount.code,
    p.user.code,
  ]);
  layout = removeCodesFromLayout(layout, splitCodes);
  const commissionIndex = findCommissionRowIndex(layout);
  if (commissionIndex < 0) throw new Error("コミッション行が見つかりません");
  const splitRows = COMMISSION_SPLITS.map((pair) => ({
    type: "ROW",
    fields: [
      { type: "NUMBER", code: pair.amount.code, size: { width: "160" } },
      { type: "USER_SELECT", code: pair.user.code, size: { width: "280" } },
    ],
  }));
  layout = [
    ...layout.slice(0, commissionIndex + 1),
    ...splitRows,
    ...layout.slice(commissionIndex + 1),
  ];
  console.log("コミッション分割 3 行を挿入");

  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/layout.json", {
      app: TARGET_APP,
      layout,
    });
    console.log("PUT layout OK");
  }
}

async function main() {
  console.log(
    `=== port 294 fields → prod 97 ${dryRun ? "(dry-run)" : ""} ===`,
  );

  const workerNames = await fetchMasterNames();
  console.log(`担当者マスタ89: ${workerNames.length} 件`);

  let form = await api("GET", "/k/v1/preview/app/form/fields.json", {
    app: TARGET_APP,
  });
  await addBuildingFields(form.properties || {});
  form = await api("GET", "/k/v1/preview/app/form/fields.json", {
    app: TARGET_APP,
  });
  await addWorkerField(form.properties || {}, workerNames);
  form = await api("GET", "/k/v1/preview/app/form/fields.json", {
    app: TARGET_APP,
  });
  await addCommissionSplits(form.properties || {});
  await updateLayout();

  if (!dryRun) {
    await deployAndWait(TARGET_APP);
    console.log("97 deploy 完了");
  } else {
    console.log("dry-run: 書き込みなし");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
