/**
 * 294 工事報告の原価計算テーブル内「登録単価」ルックアップを
 * 289 見積りと同じ 原価マスタ(307) / genka_lookup_name に作り直す。
 *
 * relatedApp / relatedKeyField は変更不可のため、フィールド削除→再追加する。
 *
 * Usage:
 *   node scripts/fix-294-cost-lookups-to-307.mjs
 */
import axios from "axios";
import dotenv from "dotenv";

dotenv.config({ path: ".env.dev", quiet: true });

const base = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
const auth = Buffer.from(
  `${process.env.KINTONE_USERNAME}:${process.env.KINTONE_PASSWORD}`,
).toString("base64");
const headers = {
  "X-Cybozu-Authorization": auth,
  "Content-Type": "application/json",
  "X-Requested-With": "XMLHttpRequest",
};
const app = 294;
const DEST_MASTER_APP = "307";
const DEST_KEY_FIELD = "genka_lookup_name";

const COST_TABLES = [
  "材料費計算_T",
  "材料費計算_T2",
  "人件費計算_T",
  "人件費計算_T2",
  "保険代計算_T",
  "保険代計算_T2",
  "薬剤代計算_T",
  "薬剤代計算_T2",
  "車代計算_T",
  "車代計算_T2",
  "ベイトシステム代計算_T",
  "ベイトシステム代計算_T2",
  "付属手当計算_T",
  "付属手当計算_T2",
];

function api(method, path, data) {
  return axios({
    method,
    url: `${base}${path}`,
    headers,
    data,
    params: method === "GET" ? data : undefined,
    validateStatus: () => true,
  }).then((res) => {
    if (res.status >= 400) {
      const err = new Error(
        `${method} ${path} → ${res.status}: ${JSON.stringify(res.data)}`,
      );
      err.response = res;
      throw err;
    }
    return res.data;
  });
}

function findByLabel(fields, label) {
  for (const [code, f] of Object.entries(fields || {})) {
    if (f.label === label) return { code, field: f };
  }
  return null;
}

async function deployAndWait() {
  await api("POST", "/k/v1/preview/app/deploy.json", { apps: [{ app }] });
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 1500));
    const statusRes = await api("GET", "/k/v1/preview/app/deploy.json", {
      apps: [app],
    });
    const st = statusRes.apps?.[0]?.status;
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
    throw new Error(".env.dev の認証情報が不足しています");
  }

  // 公開フォームで現状把握（preview GET が CB_IL02 になる環境があるため）
  const published = await api("GET", "/k/v1/app/form/fields.json", { app });
  const props = published.properties;

  const targets = [];
  for (const tableCode of COST_TABLES) {
    const table = props[tableCode];
    if (!table) {
      console.log("skip missing table", tableCode);
      continue;
    }
    const lookup = findByLabel(table.fields, "登録単価");
    const cost = findByLabel(table.fields, "原価");
    const unit = findByLabel(table.fields, "単位");
    if (!lookup || !cost || !unit) {
      console.log("skip incomplete", tableCode, {
        lookup: !!lookup,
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
  if (!toChange.length) {
    console.log("すべて既に 307 / genka_lookup_name です。deployのみ確認します。");
  } else {
    const delFields = toChange.map((t) => t.lookupCode);
    console.log("DELETE", delFields.join(", "));
    await api("DELETE", "/k/v1/preview/app/form/fields.json", {
      app,
      fields: delFields,
    });
    console.log("DELETE done");

    for (const t of toChange) {
      await api("POST", "/k/v1/preview/app/form/fields.json", {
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
                  lookupPickerFields: [],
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
  }

  // layout: 公開レイアウト取得 → preview へ PUT（削除で消えた列を戻す）
  const layoutPublished = await api("GET", "/k/v1/app/form/layout.json", {
    app,
  });
  let layout = layoutPublished.layout;
  let layoutChanged = false;
  for (const t of targets) {
    if (ensureLookupInLayout(layout, t.tableCode, t.lookupCode)) {
      layoutChanged = true;
    }
  }
  if (layoutChanged || toChange.length) {
    // 削除後の preview layout を再取得してマージした方が安全だが、
    // preview GET が使えない場合は公開 layout をベースに PUT する
    try {
      await api("PUT", "/k/v1/preview/app/form/layout.json", {
        app,
        layout,
      });
      console.log("layout PUT OK");
    } catch (e) {
      console.warn("layout PUT failed (continue deploy):", e.message);
    }
  }

  console.log("deploying...");
  await deployAndWait();

  const after = await api("GET", "/k/v1/app/form/fields.json", { app });
  for (const tableCode of COST_TABLES) {
    const table = after.properties[tableCode];
    if (!table) continue;
    for (const [c, f] of Object.entries(table.fields)) {
      if (f.label === "登録単価" && f.lookup) {
        console.log(
          "VERIFY",
          tableCode,
          c,
          `app=${f.lookup.relatedApp.app}`,
          `key=${f.lookup.relatedKeyField}`,
          `maps=${JSON.stringify(f.lookup.fieldMappings)}`,
        );
      }
    }
  }
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
