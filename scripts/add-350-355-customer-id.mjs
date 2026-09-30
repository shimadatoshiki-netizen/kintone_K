#!/usr/bin/env node
/**
 * 355 / 350 に顧客IDを追加し、351 の問合せ内容関連レコードを
 * 341相当（顧客ID突き合わせ + 対応内容表示）へ揃える。
 * 355用の関連レコードも追加する。
 *
 * Usage:
 *   node scripts/add-350-355-customer-id.mjs
 *   node scripts/add-350-355-customer-id.mjs --dry-run
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.dev", quiet: true });

const CONTACT_APPS = [350, 355];
const CUSTOMER_APP = 351;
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

function insertRelatedTable(layout, code, afterCode) {
  let placed = false;
  const next = (layout || []).map((node) => {
    if (node.type === "ROW") {
      const codes = (node.fields || []).map((field) => field.code);
      if (codes.includes(code)) {
        placed = true;
        return node;
      }
      if (!placed && codes.includes(afterCode)) {
        placed = true;
        return [
          node,
          {
            type: "ROW",
            fields: [{ type: "REFERENCE_TABLE", code }],
          },
        ];
      }
    }
    return node;
  });
  return { layout: next.flat(), placed };
}

async function addCustomerIdToContact(appId) {
  console.log(`\n--- 連絡帳 ${appId} 顧客ID ---`);
  const preview = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${appId}`,
  );
  const existing = preview.properties || {};
  if (existing.顧客ID) {
    console.log("既存あり", existing.顧客ID.type);
    if (!dryRun) {
      await api("PUT", "/k/v1/preview/app/form/fields.json", {
        app: appId,
        properties: { 顧客ID: CUSTOMER_ID_FIELD },
      });
      console.log("PUT 顧客ID OK");
    }
  } else if (!dryRun) {
    await api("POST", "/k/v1/preview/app/form/fields.json", {
      app: appId,
      properties: { 顧客ID: CUSTOMER_ID_FIELD },
    });
    console.log("POST 顧客ID OK");
  } else {
    console.log("dry-run: POST 顧客ID");
  }

  const layoutRes = await api(
    "GET",
    `/k/v1/preview/app/form/layout.json?app=${appId}`,
  );
  const cleared = removeCodesFromLayout(layoutRes.layout || [], ["顧客ID"]);
  const placed = insertCustomerId(cleared);
  if (!placed.placed) throw new Error(`${appId}: 対応内容行が見つかりません`);
  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/layout.json", {
      app: appId,
      layout: placed.layout,
    });
    console.log("PUT layout OK");
  }
}

async function updateCustomerApp() {
  console.log("\n--- 351 問合せ内容 ---");
  const preview = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${CUSTOMER_APP}`,
  );
  const existing = preview.properties || {};
  const inquiry350 = referenceTable("問合せ内容_Ref", "問合せ内容", 350);
  const inquiry355 = referenceTable(
    "問合せ内容_355_Ref",
    "問合せ内容（サドルテスト）",
    355,
  );

  if (!dryRun) {
    if (existing.問合せ内容_Ref) {
      await api("PUT", "/k/v1/preview/app/form/fields.json", {
        app: CUSTOMER_APP,
        properties: { 問合せ内容_Ref: inquiry350 },
      });
      console.log("PUT 問合せ内容_Ref OK (350 / 顧客ID / 対応内容)");
    } else {
      await api("POST", "/k/v1/preview/app/form/fields.json", {
        app: CUSTOMER_APP,
        properties: { 問合せ内容_Ref: inquiry350 },
      });
      console.log("POST 問合せ内容_Ref OK");
    }

    if (existing.問合せ内容_355_Ref) {
      await api("PUT", "/k/v1/preview/app/form/fields.json", {
        app: CUSTOMER_APP,
        properties: { 問合せ内容_355_Ref: inquiry355 },
      });
      console.log("PUT 問合せ内容_355_Ref OK");
    } else {
      await api("POST", "/k/v1/preview/app/form/fields.json", {
        app: CUSTOMER_APP,
        properties: { 問合せ内容_355_Ref: inquiry355 },
      });
      console.log("POST 問合せ内容_355_Ref OK");
    }
  } else {
    console.log("dry-run: 351 related tables");
  }

  const layoutRes = await api(
    "GET",
    `/k/v1/preview/app/form/layout.json?app=${CUSTOMER_APP}`,
  );
  const cleared = removeCodesFromLayout(layoutRes.layout || [], ["問合せ内容_355_Ref"]);
  const placed = insertRelatedTable(
    cleared,
    "問合せ内容_355_Ref",
    "問合せ内容_Ref",
  );
  if (!placed.placed) {
    throw new Error("351 の 問合せ内容_Ref 行が見つかりません");
  }
  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/layout.json", {
      app: CUSTOMER_APP,
      layout: placed.layout,
    });
    console.log("PUT 351 layout OK");
  }
}

async function main() {
  console.log(`=== 顧客ID / 351関連レコード ${dryRun ? "(dry-run)" : ""} ===`);
  for (const appId of CONTACT_APPS) {
    await addCustomerIdToContact(appId);
  }
  if (!dryRun) await deployAndWait(CONTACT_APPS);
  await updateCustomerApp();
  if (!dryRun) await deployAndWait([CUSTOMER_APP]);

  if (!dryRun) {
    for (const appId of CONTACT_APPS) {
      const published = await api(
        "GET",
        `/k/v1/app/form/fields.json?app=${appId}`,
      );
      console.log(appId, "顧客ID", published.properties?.顧客ID?.type || "MISSING");
    }
    const customer = await api(
      "GET",
      `/k/v1/app/form/fields.json?app=${CUSTOMER_APP}`,
    );
    const r350 = customer.properties?.問合せ内容_Ref?.referenceTable;
    const r355 = customer.properties?.問合せ内容_355_Ref?.referenceTable;
    console.log(
      "351 問合せ内容_Ref",
      r350
        ? `app=${r350.relatedApp?.app} key=${r350.condition?.relatedField} display=${(r350.displayFields || []).join("|")}`
        : "MISSING",
    );
    console.log(
      "351 問合せ内容_355_Ref",
      r355
        ? `app=${r355.relatedApp?.app} key=${r355.condition?.relatedField} display=${(r355.displayFields || []).join("|")}`
        : "MISSING",
    );
  }
  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
