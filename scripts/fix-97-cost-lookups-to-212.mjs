/**
 * prod 97 工事報告の原価計算テーブル内「登録単価」ルックアップを
 * 141 見積りと同じ 原価マスタ(212) / genka_lookup_name に作り直し、
 * lookupPickerFields も揃える。
 *
 * 対象はラベル「登録単価」を持つサブテーブルを自動検出。
 * （材料費の実績側は 材料費計算_T2。旧名 諸雑費計算_T2 は使わない）
 *
 * Usage:
 *   node scripts/fix-97-cost-lookups-to-212.mjs
 */
import axios from "axios";
import dotenv from "dotenv";

dotenv.config({ path: ".env.prod", quiet: true });

const base = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
const auth = Buffer.from(
  `${process.env.KINTONE_USERNAME}:${process.env.KINTONE_PASSWORD}`,
).toString("base64");
const authHeaders = { "X-Cybozu-Authorization": auth };
const writeHeaders = {
  ...authHeaders,
  "Content-Type": "application/json",
  "X-Requested-With": "XMLHttpRequest",
};

const app = 97;
const DEST_MASTER_APP = "212";
const DEST_KEY_FIELD = "genka_lookup_name";
const PICKER = [
  "genka_code",
  "genka_name",
  "category_1",
  "category_2",
  "category_3",
  "expense_type",
  "unit",
  "unit_price",
];

async function get(path, params) {
  const res = await axios.get(`${base}${path}`, {
    params,
    headers: authHeaders,
    validateStatus: () => true,
  });
  if (res.status >= 400) {
    throw new Error(
      `GET ${path} → ${res.status}: ${JSON.stringify(res.data)}`,
    );
  }
  return res.data;
}

async function write(method, path, data) {
  const res = await axios({
    method,
    url: `${base}${path}`,
    headers: writeHeaders,
    data,
    validateStatus: () => true,
  });
  if (res.status >= 400) {
    throw new Error(
      `${method} ${path} → ${res.status}: ${JSON.stringify(res.data)}`,
    );
  }
  return res.data;
}

function findByLabel(fields, label) {
  for (const [code, f] of Object.entries(fields || {})) {
    if (f.label === label) return { code, field: f };
  }
  return null;
}

async function deployAndWait() {
  await write("POST", "/k/v1/preview/app/deploy.json", { apps: [{ app }] });
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const res = await axios.get(`${base}/k/v1/preview/app/deploy.json`, {
      headers: authHeaders,
      params: { apps: [app] },
      paramsSerializer: { indexes: true },
    });
    const st = res.data?.apps?.[0]?.status;
    console.log("deploy status:", st);
    if (st === "SUCCESS") return;
    if (st === "FAIL" || st === "CANCEL") {
      throw new Error(`deploy failed: ${st}`);
    }
  }
  throw new Error("deploy timeout");
}

function ensureLookupInLayout(layout, tableCode, lookupCode) {
  let changed = false;
  function walk(nodes) {
    for (const node of nodes || []) {
      if (node.type === "SUBTABLE" && node.code === tableCode) {
        const codes = (node.fields || []).map((f) => f.code);
        if (!codes.includes(lookupCode)) {
          node.fields = node.fields || [];
          node.fields.unshift({
            type: "SINGLE_LINE_TEXT",
            code: lookupCode,
            size: { width: "200" },
          });
          changed = true;
          console.log("layout restore:", tableCode, lookupCode);
        }
      }
      if (node.type === "GROUP" && node.layout) walk(node.layout);
    }
  }
  walk(layout);
  return changed;
}

async function main() {
  if (!base || !process.env.KINTONE_USERNAME || !process.env.KINTONE_PASSWORD) {
    throw new Error(".env.prod の認証情報が不足しています");
  }

  const published = await get("/k/v1/app/form/fields.json", { app });
  const props = published.properties;

  const targets = [];
  for (const [tableCode, table] of Object.entries(props)) {
    if (table.type !== "SUBTABLE") continue;
    const lookup = findByLabel(table.fields, "登録単価");
    if (!lookup) continue;
    const cost = findByLabel(table.fields, "原価");
    const unit = findByLabel(table.fields, "単位");
    if (!cost || !unit) {
      console.log("skip incomplete", tableCode, {
        cost: !!cost,
        unit: !!unit,
      });
      continue;
    }
    const currentApp = String(lookup.field.lookup?.relatedApp?.app || "");
    const currentKey = lookup.field.lookup?.relatedKeyField || "";
    const needsChange =
      currentApp !== DEST_MASTER_APP || currentKey !== DEST_KEY_FIELD;
    targets.push({
      tableCode,
      tableLabel: table.label,
      lookupCode: lookup.code,
      costCode: cost.code,
      unitCode: unit.code,
      currentApp,
      currentKey,
      needsChange,
      existingPicker: lookup.field.lookup?.lookupPickerFields || [],
    });
  }

  console.log(
    "targets:",
    targets.map(
      (t) =>
        `${t.tableCode}/${t.lookupCode} app=${t.currentApp} key=${t.currentKey} change=${t.needsChange}`,
    ),
  );

  const toChange = targets.filter((t) => t.needsChange);
  if (toChange.length) {
    const delFields = toChange.map((t) => t.lookupCode);
    console.log("DELETE", delFields.join(", "));
    await write("DELETE", "/k/v1/preview/app/form/fields.json", {
      app,
      fields: delFields,
    });
    console.log("DELETE done");

    for (const t of toChange) {
      await write("POST", "/k/v1/preview/app/form/fields.json", {
        app,
        properties: {
          [t.tableCode]: {
            type: "SUBTABLE",
            code: t.tableCode,
            label: t.tableLabel,
            noLabel: false,
            fields: {
              [t.lookupCode]: {
                type: "SINGLE_LINE_TEXT",
                code: t.lookupCode,
                label: "登録単価",
                noLabel: false,
                required: false,
                unique: false,
                defaultValue: "",
                maxLength: "",
                minLength: "",
                expression: "",
                hideExpression: false,
                lookup: {
                  relatedApp: { app: DEST_MASTER_APP },
                  relatedKeyField: DEST_KEY_FIELD,
                  fieldMappings: [
                    { field: t.costCode, relatedField: "unit_price" },
                    { field: t.unitCode, relatedField: "unit" },
                  ],
                  lookupPickerFields: PICKER,
                  filterCond: "",
                  sort: "genka_id desc",
                },
              },
            },
          },
        },
      });
      console.log("POST OK", t.tableCode, t.lookupCode);
    }
  } else {
    console.log("relatedApp already OK — picker only update");
  }

  // picker 更新（作り直し済みも含め全件）
  const afterCreate = toChange.length
    ? await get("/k/v1/app/form/fields.json", { app }).catch(() => null)
    : null;
  // preview にだけある場合は公開GETでは古いので、PUTで picker を明示
  const pickerUpdates = {};
  for (const t of targets) {
    pickerUpdates[t.tableCode] = pickerUpdates[t.tableCode] || {
      type: "SUBTABLE",
      code: t.tableCode,
      label: t.tableLabel,
      noLabel: false,
      fields: {},
    };
    pickerUpdates[t.tableCode].fields[t.lookupCode] = {
      type: "SINGLE_LINE_TEXT",
      code: t.lookupCode,
      label: "登録単価",
      noLabel: false,
      required: false,
      unique: false,
      defaultValue: "",
      maxLength: "",
      minLength: "",
      expression: "",
      hideExpression: false,
      lookup: {
        relatedApp: { app: DEST_MASTER_APP },
        relatedKeyField: DEST_KEY_FIELD,
        fieldMappings: [
          { field: t.costCode, relatedField: "unit_price" },
          { field: t.unitCode, relatedField: "unit" },
        ],
        lookupPickerFields: PICKER,
        filterCond: "",
        sort: "genka_id desc",
      },
    };
  }

  // 作り直した場合は既に picker 付き。未変更のみ PUT、または全件 PUT で安全に揃える
  if (!toChange.length) {
    await write("PUT", "/k/v1/preview/app/form/fields.json", {
      app,
      properties: pickerUpdates,
    });
    console.log("PUT picker OK");
  } else {
    // recreate 後も picker が付いている想定だが、念のため PUT
    try {
      await write("PUT", "/k/v1/preview/app/form/fields.json", {
        app,
        properties: pickerUpdates,
      });
      console.log("PUT picker OK");
    } catch (e) {
      console.warn("PUT picker skipped:", e.message);
    }
  }

  const layoutPublished = await get("/k/v1/app/form/layout.json", { app });
  let layout = layoutPublished.layout;
  let layoutChanged = false;
  for (const t of targets) {
    if (ensureLookupInLayout(layout, t.tableCode, t.lookupCode)) {
      layoutChanged = true;
    }
  }
  if (layoutChanged || toChange.length) {
    try {
      await write("PUT", "/k/v1/preview/app/form/layout.json", {
        app,
        layout,
      });
      console.log("layout PUT OK");
    } catch (e) {
      console.warn("layout PUT failed:", e.message);
    }
  }

  console.log("deploying...");
  await deployAndWait();

  const after = await get("/k/v1/app/form/fields.json", { app });
  for (const t of targets) {
    const table = after.properties[t.tableCode];
    const f = table?.fields?.[t.lookupCode];
    if (f?.lookup) {
      console.log(
        "VERIFY",
        t.tableCode,
        t.lookupCode,
        `app=${f.lookup.relatedApp.app}`,
        `key=${f.lookup.relatedKeyField}`,
        `picker=${JSON.stringify(f.lookup.lookupPickerFields)}`,
      );
    } else {
      console.log("VERIFY MISSING", t.tableCode, t.lookupCode);
    }
  }

  // silence unused
  void afterCreate;
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
