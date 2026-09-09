#!/usr/bin/env node
/**
 * dev 350（連絡帳）のフィールド構成を prod 98 にコピーする。
 * 98 に既にある同コードのフィールドは更新しない（選択肢・必須なども 98 のまま）。
 * 98 にだけあるフィールドは削除せず、レイアウト末尾に残す。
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
      );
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
  const targetForm = await api(prod, "GET", "/k/v1/preview/app/form/fields.json", {
    app: TARGET_APP,
  });

  const sourceProps = sourceForm.properties || {};
  const targetProps = targetForm.properties || {};
  const existing = new Set(Object.keys(targetProps));

  const toAdd = {};
  const skippedOverlap = [];
  for (const [code, field] of Object.entries(sourceProps)) {
    if (SKIP_LAYOUT_TYPES.has(field.type) && existing.has(code)) {
      skippedOverlap.push(`${code} (${field.type}, builtin)`);
      continue;
    }
    if (SKIP_LAYOUT_TYPES.has(field.type) && !existing.has(code)) {
      console.warn(`[skip] 組み込みフィールドは追加できない: ${code} (${field.type})`);
      continue;
    }
    if (existing.has(code)) {
      skippedOverlap.push(`${code} (${field.type} / ${field.label})`);
      continue;
    }
    toAdd[code] = cleanFieldForAdd(field);
  }

  const onlyTarget = Object.keys(targetProps).filter((code) => !sourceProps[code]);

  console.log("\n--- 追加するフィールド ---");
  const addCodes = Object.keys(toAdd);
  if (addCodes.length === 0) console.log("(なし)");
  addCodes.forEach((code) => {
    const f = toAdd[code];
    console.log(`+ ${code}  ${f.type}  ${f.label}`);
  });

  console.log("\n--- 98 に既にあるので更新しない ---");
  skippedOverlap.forEach((s) => console.log(`= ${s}`));

  console.log("\n--- 98 にだけあるので残す ---");
  onlyTarget.forEach((code) => {
    const f = targetProps[code];
    console.log(`* ${code}  ${f.type}  ${f.label}`);
  });

  if (!dryRun && addCodes.length > 0) {
    await api(prod, "POST", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: toAdd,
    });
    console.log("\nPOST fields OK");
  } else if (dryRun) {
    console.log("\ndry-run: POST fields はスキップ");
  } else {
    console.log("\n追加フィールドなし");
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

  if (leftover.length > 0) {
    leftover.forEach((code) => {
      layout.push({
        type: "ROW",
        fields: [layoutFieldNode(afterProps[code])],
      });
    });
  }

  console.log("\n--- レイアウト末尾に残す 98 専用フィールド ---");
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
      console.log(code, f ? `${f.type} / ${f.label}` : "MISSING");
    });
    onlyTarget.forEach((code) => {
      const f = published.properties?.[code];
      console.log(code, f ? `kept ${f.type} / ${f.label}` : "MISSING (should keep)");
    });
    const call = published.properties?.["通話項目"];
    if (call?.options) {
      console.log("通話項目 options:", Object.keys(call.options).join(", "));
    }
    console.log("完了");
  } else {
    console.log("\ndry-run: PUT layout / deploy はスキップ");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
