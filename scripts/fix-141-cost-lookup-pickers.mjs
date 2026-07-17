/**
 * prod 141 見積りの原価計算テーブル内「登録単価」の
 * lookupPickerFields を 294/289 と同じ並びに揃える。
 *
 * Usage:
 *   node scripts/fix-141-cost-lookup-pickers.mjs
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
const app = 141;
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

async function deployAndWait() {
  await write("POST", "/k/v1/preview/app/deploy.json", { apps: [{ app }] });
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const res = await axios.get(`${base}/k/v1/preview/app/deploy.json`, {
      headers: authHeaders,
      params: { apps: [app] },
      paramsSerializer: { indexes: true },
    });
    const st = res.data?.apps?.[0]?.status;
    console.log("deploy status:", st);
    if (st === "SUCCESS") return;
    if (st === "FAIL" || st === "CANCEL") throw new Error(`deploy ${st}`);
  }
  throw new Error("deploy timeout");
}

async function main() {
  const form = await get("/k/v1/app/form/fields.json", { app });
  const updates = {};

  for (const [tableCode, table] of Object.entries(form.properties)) {
    if (table.type !== "SUBTABLE") continue;
    for (const [code, f] of Object.entries(table.fields || {})) {
      if (f.label !== "登録単価" || !f.lookup) continue;
      console.log(
        "before",
        tableCode,
        code,
        JSON.stringify(f.lookup.lookupPickerFields),
      );
      updates[tableCode] = updates[tableCode] || {
        type: "SUBTABLE",
        code: tableCode,
        label: table.label,
        noLabel: false,
        fields: {},
      };
      updates[tableCode].fields[code] = {
        type: "SINGLE_LINE_TEXT",
        code,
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
          relatedApp: { app: String(f.lookup.relatedApp.app) },
          relatedKeyField: f.lookup.relatedKeyField,
          fieldMappings: f.lookup.fieldMappings || [],
          lookupPickerFields: PICKER,
          filterCond: f.lookup.filterCond || "",
          sort: f.lookup.sort || "genka_id desc",
        },
      };
    }
  }

  if (!Object.keys(updates).length) {
    throw new Error("no 登録単価 lookups found on 141");
  }

  await write("PUT", "/k/v1/preview/app/form/fields.json", {
    app,
    properties: updates,
  });
  console.log("PUT OK");
  await deployAndWait();

  const after = await get("/k/v1/app/form/fields.json", { app });
  for (const [tableCode, table] of Object.entries(after.properties)) {
    if (table.type !== "SUBTABLE") continue;
    for (const [code, f] of Object.entries(table.fields || {})) {
      if (f.label === "登録単価" && f.lookup) {
        console.log(
          "VERIFY",
          tableCode,
          code,
          JSON.stringify(f.lookup.lookupPickerFields),
        );
      }
    }
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
