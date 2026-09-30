#!/usr/bin/env node
/**
 * dev 350（連絡帳）のフィールド・レイアウト・通知を prod 98 に反映する。
 * 98 にだけあるフィールドは削除せず、レイアウト末尾に残す。
 * 既存フィールドの必須設定は変えない。電話ステータス選択肢は 350 に揃える。
 *
 * Usage:
 *   node scripts/port-dev350-fields-to-prod98.mjs --dry-run
 *   node scripts/port-dev350-fields-to-prod98.mjs
 */
import fs from "node:fs";
import path from "node:path";

const SOURCE_APP = 350;
const TARGET_APP = 98;
const dryRun = process.argv.includes("--dry-run");

const SKIP_TYPES = new Set([
  "RECORD_NUMBER",
  "CREATOR",
  "CREATED_TIME",
  "MODIFIER",
  "UPDATED_TIME",
  "STATUS",
  "STATUS_ASSIGNEE",
  "CATEGORY",
]);

const PHONE_STATUS_CODE = "電話ステータス";
const LEGACY_DONE = "完了";
const NEW_DONE = "電話対応のみ（完了）";
const LOOKUP_APP_REMAP = { 337: 214 };

function parseEnvFile(filePath) {
  const env = {};
  if (!fs.existsSync(filePath)) return env;
  const text = fs.readFileSync(filePath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.trim().startsWith("#")) continue;
    const idx = line.indexOf("=");
    if (idx === -1) continue;
    const k = line.slice(0, idx).trim();
    let v = line.slice(idx + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    env[k] = v;
  }
  return env;
}

function normalizeBaseUrl(raw) {
  const s = String(raw || "").trim();
  const m = s.match(/^(https?:\/\/[^/?#]+)/i);
  return m ? m[1].replace(/\/+$/, "") : s.replace(/\/+$/, "");
}

function clientFromEnv(fileName) {
  const env = parseEnvFile(path.join(process.cwd(), fileName));
  const baseUrl = normalizeBaseUrl(env.KINTONE_BASE_URL || "");
  const username = (env.KINTONE_USERNAME || "").trim();
  const password = (env.KINTONE_PASSWORD || "").trim();
  if (!baseUrl || !username || !password) {
    throw new Error(`${fileName} に KINTONE_BASE_URL / USERNAME / PASSWORD が必要です`);
  }
  const authHeader = Buffer.from(`${username}:${password}`).toString("base64");
  return { baseUrl, authHeader, fileName };
}

async function api(cfg, method, pathname, body) {
  const headers = {
    "X-Cybozu-Authorization": cfg.authHeader,
    Accept: "application/json",
    "X-Requested-With": "XMLHttpRequest",
  };
  const url = new URL(`${cfg.baseUrl}${pathname}`);
  const init = { method, headers };
  if (method === "GET" && body) {
    Object.entries(body).forEach(([k, v]) => {
      if (Array.isArray(v)) {
        v.forEach((item, i) => url.searchParams.set(`${k}[${i}]`, String(item)));
      } else if (v != null) {
        url.searchParams.set(k, String(v));
      }
    });
  } else if (body) {
    headers["Content-Type"] = "application/json";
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
    throw new Error(
      `${cfg.fileName} ${method} ${pathname} ${res.status} ${JSON.stringify(json)}`,
    );
  }
  return json;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function deployAndWait(cfg, appId) {
  await api(cfg, "POST", "/k/v1/preview/app/deploy.json", {
    apps: [{ app: appId }],
  });
  console.log("deploy 開始 app=", appId);
  for (let i = 0; i < 60; i += 1) {
    await sleep(2000);
    const statusRes = await api(cfg, "GET", "/k/v1/preview/app/deploy.json", {
      apps: [appId],
    });
    const status = statusRes.apps?.[0]?.status;
    console.log("status:", status);
    if (status === "SUCCESS") return;
    if (status === "FAIL" || status === "CANCEL") {
      throw new Error(`deploy failed: ${JSON.stringify(statusRes.apps?.[0])}`);
    }
  }
  throw new Error("deploy timeout");
}

function remapLookup(lookup) {
  if (!lookup?.relatedApp) return lookup;
  const srcApp = Number(lookup.relatedApp.app);
  const destApp = LOOKUP_APP_REMAP[srcApp] || srcApp;
  return {
    ...lookup,
    relatedApp: { app: destApp },
  };
}

function cleanFieldForAdd(field) {
  const out = {
    type: field.type,
    code: field.code,
    label: field.label,
  };
  const copy = (...keys) => {
    for (const key of keys) {
      if (field[key] !== undefined) out[key] = field[key];
    }
  };
  copy("noLabel", "required");
  switch (field.type) {
    case "GROUP":
      copy("openGroup");
      break;
    case "RADIO_BUTTON":
    case "DROP_DOWN":
    case "CHECK_BOX":
    case "MULTI_SELECT":
      copy("options", "defaultValue", "align");
      break;
    case "SINGLE_LINE_TEXT":
      copy(
        "minLength",
        "maxLength",
        "expression",
        "hideExpression",
        "unique",
        "defaultValue",
        "lookup",
      );
      break;
    case "MULTI_LINE_TEXT":
    case "RICH_TEXT":
      copy("defaultValue");
      break;
    case "DATETIME":
    case "DATE":
    case "TIME":
      copy("unique", "defaultValue", "defaultNowValue");
      break;
    case "USER_SELECT":
    case "ORGANIZATION_SELECT":
    case "GROUP_SELECT":
      copy("entities", "defaultValue");
      break;
    case "NUMBER":
      copy(
        "minValue",
        "maxValue",
        "digit",
        "unique",
        "defaultValue",
        "displayScale",
        "unit",
        "unitPosition",
      );
      break;
    case "LINK":
      copy("protocol", "minLength", "maxLength", "unique", "defaultValue");
      break;
    case "CALC":
      copy(
        "expression",
        "hideExpression",
        "format",
        "displayScale",
        "unit",
        "unitPosition",
      );
      break;
    default:
      copy(
        "unique",
        "defaultValue",
        "options",
        "align",
        "entities",
        "openGroup",
        "expression",
        "hideExpression",
        "lookup",
      );
  }
  if (out.lookup) out.lookup = remapLookup(out.lookup);
  return out;
}

function collectLayoutCodes(layout, out = new Set()) {
  for (const node of layout || []) {
    if (!node) continue;
    if (node.code) out.add(node.code);
    if (node.type === "ROW") {
      for (const field of node.fields || []) {
        if (field?.code) out.add(field.code);
      }
    }
    if (node.layout) collectLayoutCodes(node.layout, out);
  }
  return out;
}

function layoutFieldNode(prop) {
  const type = prop.type === "LOOKUP" ? "SINGLE_LINE_TEXT" : prop.type;
  const node = {
    type,
    code: prop.code,
    size: { width: type === "MULTI_LINE_TEXT" ? "315" : "193" },
  };
  if (type === "MULTI_LINE_TEXT") node.size.innerHeight = "84";
  return node;
}

function withLegacyDone(phoneStatusField, targetField) {
  const options = { ...(phoneStatusField.options || {}) };
  const hasLegacy =
    targetField?.options &&
    Object.prototype.hasOwnProperty.call(targetField.options, LEGACY_DONE);
  if (hasLegacy && !options[LEGACY_DONE]) {
    const indexes = Object.values(options).map((opt) => Number(opt.index));
    const nextIndex = String(Math.max(0, ...indexes) + 1);
    options[LEGACY_DONE] = { label: LEGACY_DONE, index: nextIndex };
  }
  return { ...phoneStatusField, options };
}

async function postOrPutField(cfg, existing, field) {
  const method = existing ? "PUT" : "POST";
  await api(cfg, method, "/k/v1/preview/app/form/fields.json", {
    app: TARGET_APP,
    properties: { [field.code]: field },
  });
  console.log(`${method} ${field.code} OK`);
}

async function addLookupField(cfg, existing, field) {
  if (existing) {
    await postOrPutField(cfg, existing, field);
    return;
  }
  try {
    await api(cfg, "POST", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: { [field.code]: field },
    });
    console.log("POST", field.code, "OK (lookup)");
  } catch (error) {
    const message = String(error && error.message ? error.message : error);
    console.warn("lookup 付き POST 失敗。テキストで追加してから PUT します");
    console.warn(message);
    const plain = { ...field };
    delete plain.lookup;
    await api(cfg, "POST", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: { [field.code]: plain },
    });
    console.log("POST", field.code, "OK (plain)");
    await api(cfg, "PUT", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: { [field.code]: field },
    });
    console.log("PUT", field.code, "lookup OK");
  }
}

async function setFieldRequired(cfg, field, required) {
  await api(cfg, "PUT", "/k/v1/preview/app/form/fields.json", {
    app: TARGET_APP,
    properties: {
      [field.code]: {
        type: field.type,
        code: field.code,
        required,
      },
    },
  });
}

async function migrateDoneStatus(cfg, afterProps) {
  const blocking = afterProps.現場名;
  const needRelax = Boolean(blocking?.required);
  if (needRelax) {
    console.log("完了移行のため、一時的に 現場名 の必須を解除します");
    if (!dryRun) {
      await setFieldRequired(cfg, blocking, false);
      await deployAndWait(cfg, TARGET_APP);
    }
  }

  let total = 0;
  while (true) {
    const query = `${PHONE_STATUS_CODE} in ("${LEGACY_DONE}") limit 100`;
    const res = await api(cfg, "GET", "/k/v1/records.json", {
      app: TARGET_APP,
      query,
      fields: ["$id", PHONE_STATUS_CODE],
    });
    const records = res.records || [];
    if (!records.length) break;
    total += records.length;
    if (!dryRun) {
      await api(cfg, "PUT", "/k/v1/records.json", {
        app: TARGET_APP,
        records: records.map((record) => ({
          id: record.$id.value,
          record: {
            [PHONE_STATUS_CODE]: { value: NEW_DONE },
          },
        })),
      });
    }
    if (records.length < 100) break;
  }
  if (!total) {
    console.log(`${LEGACY_DONE} → ${NEW_DONE} の移行対象なし`);
  } else {
    console.log("移行対象:", total, "件", dryRun ? "(dry-run)" : "");
  }

  if (needRelax && !dryRun) {
    await setFieldRequired(cfg, blocking, true);
    console.log("現場名 の必須を復元");
  }
}

async function main() {
  console.log(
    `=== port 350 fields → prod 98 ${dryRun ? "(dry-run)" : ""} ===`,
  );

  const dev = clientFromEnv(".env.dev");
  const prod = clientFromEnv(".env.prod");
  console.log("[source] dev", SOURCE_APP, dev.baseUrl);
  console.log("[target] prod", TARGET_APP, prod.baseUrl);

  const sourceForm = await api(dev, "GET", "/k/v1/app/form/fields.json", {
    app: SOURCE_APP,
  });
  const sourceLayout = await api(dev, "GET", "/k/v1/app/form/layout.json", {
    app: SOURCE_APP,
  });
  const sourceSettings = await api(dev, "GET", "/k/v1/app/settings.json", {
    app: SOURCE_APP,
  });
  const sourceNotice = await api(
    dev,
    "GET",
    "/k/v1/app/notifications/perRecord.json",
    { app: SOURCE_APP },
  );
  const targetForm = await api(prod, "GET", "/k/v1/preview/app/form/fields.json", {
    app: TARGET_APP,
  });

  const sourceProps = sourceForm.properties || {};
  const targetProps = targetForm.properties || {};

  const toAdd = {};
  for (const [code, field] of Object.entries(sourceProps)) {
    if (SKIP_TYPES.has(field.type)) continue;
    if (targetProps[code]) continue;
    toAdd[code] = cleanFieldForAdd(field);
  }

  const onlyTarget = Object.keys(targetProps).filter((code) => !sourceProps[code]);

  console.log("\n--- 追加するフィールド ---");
  const addCodes = Object.keys(toAdd);
  if (!addCodes.length) console.log("(なし)");
  addCodes.forEach((code) => {
    const f = toAdd[code];
    const lookupApp = f.lookup?.relatedApp?.app;
    console.log(
      `+ ${code}  ${f.type}  ${f.label}${lookupApp ? `  lookup=${lookupApp}` : ""}`,
    );
  });

  console.log("\n--- 98 にだけあるので残す ---");
  if (!onlyTarget.length) console.log("(なし)");
  onlyTarget.forEach((code) => {
    const f = targetProps[code];
    console.log(`* ${code}  ${f.type}  ${f.label}`);
  });

  const phoneStatus = cleanFieldForAdd(sourceProps[PHONE_STATUS_CODE]);
  const phoneStatusWithLegacy = withLegacyDone(
    phoneStatus,
    targetProps[PHONE_STATUS_CODE],
  );
  console.log(
    "電話ステータス options:",
    Object.keys(phoneStatusWithLegacy.options || {}).join(" | "),
  );

  const labelUpdates = {};
  for (const code of ["現場ふりがな", "連絡者ふりがな"]) {
    const src = sourceProps[code];
    const dst = targetProps[code];
    if (src && dst && src.label !== dst.label) {
      labelUpdates[code] = {
        type: src.type,
        code: src.code,
        label: src.label,
      };
      console.log(
        `~ ${code} label ${JSON.stringify(dst.label)} → ${JSON.stringify(src.label)}`,
      );
    }
  }

  if (!dryRun) {
    await api(prod, "PUT", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: { [PHONE_STATUS_CODE]: phoneStatusWithLegacy },
    });
    console.log("PUT 電話ステータス（完了残し） OK");

    for (const [code, field] of Object.entries(toAdd)) {
      if (field.lookup) {
        await addLookupField(prod, targetProps[code], field);
      } else {
        await postOrPutField(prod, targetProps[code], field);
      }
    }

    if (Object.keys(labelUpdates).length) {
      await api(prod, "PUT", "/k/v1/preview/app/form/fields.json", {
        app: TARGET_APP,
        properties: labelUpdates,
      });
      console.log("PUT furigana labels OK");
    }
  }

  const afterFields = dryRun
    ? { properties: { ...targetProps, ...toAdd } }
    : await api(prod, "GET", "/k/v1/preview/app/form/fields.json", {
        app: TARGET_APP,
      });
  const afterProps = afterFields.properties || {};

  let layout = JSON.parse(JSON.stringify(sourceLayout.layout || []));
  const placed = collectLayoutCodes(layout);
  const leftover = Object.keys(afterProps)
    .filter((code) => !placed.has(code))
    .filter((code) => afterProps[code] && !SKIP_TYPES.has(afterProps[code].type));

  leftover.forEach((code) => {
    layout.push({
      type: "ROW",
      fields: [layoutFieldNode(afterProps[code])],
    });
  });

  console.log("\n--- レイアウト末尾に残す 98 専用フィールド ---");
  if (!leftover.length) console.log("(なし)");
  leftover.forEach((code) => console.log(`+row ${code}`));

  if (!dryRun) {
    await api(prod, "PUT", "/k/v1/preview/app/form/layout.json", {
      app: TARGET_APP,
      layout,
    });
    console.log("PUT layout OK");

    if (sourceSettings.titleField) {
      await api(prod, "PUT", "/k/v1/preview/app/settings.json", {
        app: TARGET_APP,
        titleField: sourceSettings.titleField,
      });
      console.log("PUT titleField OK", JSON.stringify(sourceSettings.titleField));
    }

    await api(prod, "PUT", "/k/v1/preview/app/notifications/perRecord.json", {
      app: TARGET_APP,
      notifications: sourceNotice.notifications || [],
    });
    console.log("PUT perRecord notifications OK");

    await deployAndWait(prod, TARGET_APP);
  }

  await migrateDoneStatus(prod, afterProps);

  if (!dryRun) {
    await api(prod, "PUT", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: { [PHONE_STATUS_CODE]: phoneStatus },
    });
    console.log("PUT 電話ステータス（完了削除） OK");
    await deployAndWait(prod, TARGET_APP);

    const published = await api(prod, "GET", "/k/v1/app/form/fields.json", {
      app: TARGET_APP,
    });
    const settings = await api(prod, "GET", "/k/v1/app/settings.json", {
      app: TARGET_APP,
    });
    const notice = await api(
      prod,
      "GET",
      "/k/v1/app/notifications/perRecord.json",
      { app: TARGET_APP },
    );

    console.log("\n--- 公開確認 ---");
    for (const code of [
      ...addCodes,
      PHONE_STATUS_CODE,
      "現場ふりがな",
      "連絡者ふりがな",
      "連絡者氏名",
      "電話番号",
    ]) {
      const f = published.properties?.[code];
      if (!f) {
        console.log(code, "MISSING");
        continue;
      }
      const extra = [];
      if (f.options) extra.push(Object.keys(f.options).join("|"));
      if (f.lookup) extra.push("lookup=" + f.lookup.relatedApp?.app);
      if (f.expression) extra.push("expr");
      extra.push("required=" + !!f.required);
      extra.push(f.label);
      console.log(code, f.type, extra.join(" / "));
    }
    onlyTarget.forEach((code) => {
      const f = published.properties?.[code];
      console.log(code, f ? `kept ${f.type} / ${f.label}` : "MISSING (should keep)");
    });
    console.log("titleField", JSON.stringify(settings.titleField));
    console.log("perRecord", (notice.notifications || []).length, "件");
    console.log("完了");
  } else {
    console.log("\ndry-run: PUT layout / deploy はスキップ");
    console.log("titleField", JSON.stringify(sourceSettings.titleField));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
