#!/usr/bin/env node
/**
 * dev 347（現地調査）のフィールド構成を prod 215 にコピーする。
 * ルックアップ relatedApp は 294 → 97（本番 工事報告）に書き換える。
 * 215 に既にある同コードは更新しない。215 専用フィールドはレイアウト末尾に残す。
 *
 * Usage:
 *   node scripts/port-dev347-fields-to-prod215.mjs --dry-run
 *   node scripts/port-dev347-fields-to-prod215.mjs
 */
import fs from "node:fs";
import path from "node:path";

const SOURCE_APP = 347;
const TARGET_APP = 215;
const LOOKUP_APP_MAP = { 294: "97" };
const dryRun = process.argv.includes("--dry-run");

const SKIP_LAYOUT_TYPES = new Set([
  "RECORD_NUMBER",
  "CREATOR",
  "CREATED_TIME",
  "MODIFIER",
  "UPDATED_TIME",
  "STATUS",
  "STATUS_ASSIGNEE",
  "CATEGORY",
]);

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

function remapLookupApps(obj, mappings) {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== "object") return obj;
  if (Array.isArray(obj)) return obj.map((x) => remapLookupApps(x, mappings));
  const out = { ...obj };
  const rel = out.relatedApp;
  if (rel && typeof rel === "object" && rel.app != null) {
    const key = String(rel.app);
    if (Object.prototype.hasOwnProperty.call(mappings, key)) {
      out.relatedApp = { ...rel, app: String(mappings[key]) };
    }
  }
  for (const k of Object.keys(out)) {
    if (k === "relatedApp") continue;
    out[k] = remapLookupApps(out[k], mappings);
  }
  return out;
}

function cleanFieldForAdd(field, { insideSubtable = false } = {}) {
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
  if (field.lookup) {
    out.lookup = remapLookupApps(field.lookup, LOOKUP_APP_MAP);
    return out;
  }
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
      copy("minLength", "maxLength", "expression", "hideExpression", "defaultValue");
      if (!insideSubtable) copy("unique");
      break;
    case "MULTI_LINE_TEXT":
    case "RICH_TEXT":
      copy("defaultValue");
      break;
    case "DATETIME":
    case "DATE":
    case "TIME":
      copy("defaultValue", "defaultNowValue");
      if (!insideSubtable) copy("unique");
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
        "defaultValue",
        "displayScale",
        "unit",
        "unitPosition",
      );
      if (!insideSubtable) copy("unique");
      break;
    case "FILE":
      copy("thumbnailSize");
      break;
    case "SUBTABLE": {
      const fields = {};
      for (const [code, inner] of Object.entries(field.fields || {})) {
        fields[code] = cleanFieldForAdd(inner, { insideSubtable: true });
      }
      out.fields = fields;
      break;
    }
    default:
      copy("defaultValue", "options", "align", "entities", "openGroup");
  }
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

async function postFields(cfg, properties) {
  const codes = Object.keys(properties);
  if (codes.length === 0) return;
  await api(cfg, "POST", "/k/v1/preview/app/form/fields.json", {
    app: TARGET_APP,
    properties,
  });
  console.log("POST fields OK:", codes.join(", "));
}

async function main() {
  console.log(
    `=== port 347 fields → prod 215 ${dryRun ? "(dry-run)" : ""} ===`,
  );

  const dev = clientFromEnv(".env.dev");
  const prod = clientFromEnv(".env.prod");
  console.log("[source] dev", SOURCE_APP, dev.baseUrl);
  console.log("[target] prod", TARGET_APP, prod.baseUrl);
  console.log("[remap] lookup relatedApp", LOOKUP_APP_MAP);

  const sourceForm = await api(dev, "GET", "/k/v1/app/form/fields.json", {
    app: SOURCE_APP,
  });
  const sourceLayout = await api(dev, "GET", "/k/v1/app/form/layout.json", {
    app: SOURCE_APP,
  });
  const targetForm = await api(prod, "GET", "/k/v1/preview/app/form/fields.json", {
    app: TARGET_APP,
  });

  const sourceProps = sourceForm.properties || {};
  const targetProps = targetForm.properties || {};
  const existing = new Set(Object.keys(targetProps));

  const toAdd = {};
  const skippedOverlap = [];
  for (const [code, field] of Object.entries(sourceProps)) {
    if (SKIP_LAYOUT_TYPES.has(field.type)) {
      if (existing.has(code)) {
        skippedOverlap.push(`${code} (${field.type}, builtin)`);
      } else {
        console.warn(`[skip] 組み込みフィールドは追加できない: ${code} (${field.type})`);
      }
      continue;
    }
    if (existing.has(code)) {
      skippedOverlap.push(`${code} (${field.type} / ${field.label})`);
      continue;
    }
    toAdd[code] = cleanFieldForAdd(field);
  }

  const onlyTarget = Object.keys(targetProps).filter((code) => !sourceProps[code]);
  const addCodes = Object.keys(toAdd);
  const lookupCodes = addCodes.filter((code) => toAdd[code].lookup);
  const baseCodes = addCodes.filter((code) => !toAdd[code].lookup);

  console.log("\n--- 追加するフィールド ---");
  if (addCodes.length === 0) console.log("(なし)");
  addCodes.forEach((code) => {
    const f = toAdd[code];
    const extra = f.lookup
      ? ` lookup→${f.lookup.relatedApp?.app}`
      : f.type === "SUBTABLE"
        ? ` sub:${Object.keys(f.fields || {}).join("/")}`
        : "";
    console.log(`+ ${code}  ${f.type}  ${f.label}${extra}`);
  });

  console.log("\n--- 215 に既にあるので更新しない ---");
  skippedOverlap.forEach((s) => console.log(`= ${s}`));

  console.log("\n--- 215 にだけあるので残す ---");
  if (onlyTarget.length === 0) console.log("(なし)");
  onlyTarget.forEach((code) => {
    const f = targetProps[code];
    console.log(`* ${code}  ${f.type}  ${f.label}`);
  });

  if (!dryRun) {
    const baseProps = Object.fromEntries(baseCodes.map((c) => [c, toAdd[c]]));
    const lookupProps = Object.fromEntries(lookupCodes.map((c) => [c, toAdd[c]]));
    await postFields(prod, baseProps);
    await postFields(prod, lookupProps);
  } else {
    console.log("\ndry-run: POST fields はスキップ");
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
    .filter((code) => afterProps[code] && !SKIP_LAYOUT_TYPES.has(afterProps[code].type));

  leftover.forEach((code) => {
    layout.push({
      type: "ROW",
      fields: [layoutFieldNode(afterProps[code])],
    });
  });

  console.log("\n--- レイアウト末尾に残す 215 専用フィールド ---");
  if (leftover.length === 0) console.log("(なし)");
  leftover.forEach((code) => console.log(`+row ${code}`));

  if (!dryRun) {
    await api(prod, "PUT", "/k/v1/preview/app/form/layout.json", {
      app: TARGET_APP,
      layout,
    });
    console.log("PUT layout OK");
    await deployAndWait(prod, TARGET_APP);
    const published = await api(prod, "GET", "/k/v1/app/form/fields.json", {
      app: TARGET_APP,
    });
    console.log("\n--- 公開フォーム確認 ---");
    addCodes.forEach((code) => {
      const f = published.properties?.[code];
      const lookupApp = f?.lookup?.relatedApp?.app;
      console.log(
        code,
        f
          ? `${f.type} / ${f.label}${lookupApp ? ` lookup→${lookupApp}` : ""}`
          : "MISSING",
      );
    });
    console.log("完了");
  } else {
    console.log("\ndry-run: PUT layout / deploy はスキップ");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
