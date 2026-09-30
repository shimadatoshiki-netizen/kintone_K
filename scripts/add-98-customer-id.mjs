#!/usr/bin/env node
/**
 * prod 98 に顧客IDを追加し、96 の問合せ内容関連レコードを
 * 350/351相当（顧客ID突き合わせ + 対応内容表示）へ揃える。
 *
 * Usage:
 *   node scripts/add-98-customer-id.mjs
 *   node scripts/add-98-customer-id.mjs --dry-run
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.prod", quiet: true });

const CONTACT_APP = 98;
const CUSTOMER_APP = 96;
const dryRun = process.argv.includes("--dry-run");

const CUSTOMER_ID_FIELD = {
  type: "NUMBER",
  code: "顧客ID",
  label: "顧客ID",
  noLabel: false,
  required: false,
  minValue: "",
  maxValue: "",
  digit: false,
  unique: false,
  defaultValue: "",
  displayScale: "",
  unit: "",
  unitPosition: "BEFORE",
};

const DISPLAY_FIELDS = [
  "通話日時",
  "通話項目",
  "通話内容",
  "電話ステータス",
  "対応内容",
  "営業担当者",
];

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

async function deployAndWait(appIds) {
  const apps = appIds.map((app) => ({ app }));
  await api("POST", "/k/v1/preview/app/deploy.json", { apps });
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

function insertCustomerId(layout) {
  let placed = false;
  const next = (layout || []).map((node) => {
    if (node.type === "GROUP" && node.code === "共通項目") {
      const rows = [];
      for (const row of node.layout || []) {
        const codes = (row.fields || []).map((field) => field.code);
        if (codes.includes("顧客ID")) continue;
        rows.push(row);
        if (row.type === "ROW" && codes.includes("対応内容")) {
          rows.push({
            type: "ROW",
            fields: [{ type: "NUMBER", code: "顧客ID", size: { width: "193" } }],
          });
          placed = true;
        }
      }
      return { ...node, layout: rows };
    }
    if (node.layout) {
      const inner = insertCustomerId(node.layout);
      if (inner.placed) placed = true;
      return { ...node, layout: inner.layout };
    }
    return node;
  });
  return { layout: next, placed };
}

function referenceTable(code, label, relatedApp) {
  return {
    type: "REFERENCE_TABLE",
    code,
    label,
    noLabel: false,
    referenceTable: {
      relatedApp: { app: relatedApp },
      condition: { field: "顧客ID", relatedField: "顧客ID" },
      filterCond: "",
      displayFields: DISPLAY_FIELDS,
      sort: "通話日時 desc",
      size: "10",
    },
  };
}

function fieldSummary(properties, codes) {
  return codes.map((code) => {
    const field = properties?.[code];
    if (!field) return `${code}=MISSING`;
    const extra = field.referenceTable
      ? ` app=${field.referenceTable.relatedApp?.app} key=${field.referenceTable.condition?.field}->${field.referenceTable.condition?.relatedField} display=${(field.referenceTable.displayFields || []).join("|")}`
      : "";
    return `${code}=${field.type}${extra}`;
  });
}

async function inspect() {
  const apps = [98, 96, 215, 141];
  for (const appId of apps) {
    const published = await api("GET", `/k/v1/app/form/fields.json?app=${appId}`);
    const props = published.properties || {};
    const recordNumber = Object.values(props).find((field) => field.type === "RECORD_NUMBER");
    console.log(
      `\napp ${appId}`,
      fieldSummary(props, [
        "顧客ID",
        "対応内容",
        "通話日時",
        "通話内容",
        "電話ステータス",
        "顧客名",
        "文字列__複数行__2",
        "電話番号",
        "ﾌﾘｶﾞﾅ",
        "問合せ内容_Ref",
        "問合せ内容",
      ]).join(" | "),
    );
    if (recordNumber) {
      console.log(
        `  RECORD_NUMBER code=${recordNumber.code} label=${recordNumber.label}`,
      );
    }
  }
}

async function addCustomerIdToContact() {
  console.log(`\n--- 連絡帳 ${CONTACT_APP} 顧客ID ---`);
  const preview = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${CONTACT_APP}`,
  );
  const existing = preview.properties || {};
  if (existing.顧客ID) {
    console.log("既存あり", existing.顧客ID.type);
    if (!dryRun) {
      await api("PUT", "/k/v1/preview/app/form/fields.json", {
        app: CONTACT_APP,
        properties: { 顧客ID: CUSTOMER_ID_FIELD },
      });
      console.log("PUT 顧客ID OK");
    }
  } else if (!dryRun) {
    await api("POST", "/k/v1/preview/app/form/fields.json", {
      app: CONTACT_APP,
      properties: { 顧客ID: CUSTOMER_ID_FIELD },
    });
    console.log("POST 顧客ID OK");
  } else {
    console.log("dry-run: POST 顧客ID");
  }

  const layoutRes = await api(
    "GET",
    `/k/v1/preview/app/form/layout.json?app=${CONTACT_APP}`,
  );
  const cleared = removeCodesFromLayout(layoutRes.layout || [], ["顧客ID"]);
  const placed = insertCustomerId(cleared);
  if (!placed.placed) throw new Error(`${CONTACT_APP}: 対応内容行が見つかりません`);
  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/layout.json", {
      app: CONTACT_APP,
      layout: placed.layout,
    });
    console.log("PUT layout OK");
  } else {
    console.log("dry-run: PUT layout after 対応内容");
  }
}

async function updateCustomerApp() {
  console.log("\n--- 96 問合せ内容 ---");
  const preview = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${CUSTOMER_APP}`,
  );
  const existing = preview.properties || {};
  const customerIdField = existing.顧客ID;
  if (!customerIdField) {
    throw new Error("96 に 顧客ID がありません");
  }
  console.log("96 顧客ID", customerIdField.type, customerIdField.code);

  const inquiry = referenceTable("問合せ内容_Ref", "問合せ内容", CONTACT_APP);
  if (!dryRun) {
    if (existing.問合せ内容_Ref) {
      await api("PUT", "/k/v1/preview/app/form/fields.json", {
        app: CUSTOMER_APP,
        properties: { 問合せ内容_Ref: inquiry },
      });
      console.log("PUT 問合せ内容_Ref OK (98 / 顧客ID / 対応内容)");
    } else {
      await api("POST", "/k/v1/preview/app/form/fields.json", {
        app: CUSTOMER_APP,
        properties: { 問合せ内容_Ref: inquiry },
      });
      console.log("POST 問合せ内容_Ref OK");
    }
  } else {
    console.log("dry-run: 96 related table 問合せ内容_Ref → 98 / 顧客ID");
  }
}

async function main() {
  console.log(`=== 顧客ID / 96関連レコード ${dryRun ? "(dry-run)" : ""} ===`);
  await inspect();
  await addCustomerIdToContact();
  if (!dryRun) await deployAndWait([CONTACT_APP]);
  await updateCustomerApp();
  if (!dryRun) await deployAndWait([CUSTOMER_APP]);

  if (!dryRun) {
    const published = await api(
      "GET",
      `/k/v1/app/form/fields.json?app=${CONTACT_APP}`,
    );
    console.log(CONTACT_APP, "顧客ID", published.properties?.顧客ID?.type || "MISSING");
    const customer = await api(
      "GET",
      `/k/v1/app/form/fields.json?app=${CUSTOMER_APP}`,
    );
    const related = customer.properties?.問合せ内容_Ref?.referenceTable;
    console.log(
      "96 問合せ内容_Ref",
      related
        ? `app=${related.relatedApp?.app} key=${related.condition?.relatedField} display=${(related.displayFields || []).join("|")}`
        : "MISSING",
    );
  }
  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
