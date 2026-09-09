#!/usr/bin/env node
/**
 * dev 347 の一覧（ビュー）設定を prod 215 にコピーする。
 *
 * Usage:
 *   node scripts/port-dev347-views-to-prod215.mjs --dry-run
 *   node scripts/port-dev347-views-to-prod215.mjs
 */
import fs from "node:fs";
import path from "node:path";

const SOURCE_APP = 347;
const TARGET_APP = 215;
const dryRun = process.argv.includes("--dry-run");

function parseEnvFile(filePath) {
  const env = {};
  if (!fs.existsSync(filePath)) return env;
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    if (!line || line.trim().startsWith("#")) continue;
    const idx = line.indexOf("=");
    if (idx === -1) continue;
    let v = line.slice(idx + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    env[line.slice(0, idx).trim()] = v;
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
  return {
    baseUrl,
    authHeader: Buffer.from(`${username}:${password}`).toString("base64"),
    fileName,
  };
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

function summarizeView(view) {
  return {
    type: view.type,
    name: view.name,
    index: view.index,
    filterCond: view.filterCond || "",
    sort: view.sort || "",
    fields: view.fields || undefined,
    builtin: view.builtinType || view.builtin || undefined,
  };
}

function cleanViewForPut(view) {
  const out = {
    type: view.type,
    name: view.name,
    index: String(view.index),
  };
  if (view.filterCond != null) out.filterCond = view.filterCond;
  if (view.sort != null) out.sort = view.sort;

  if (view.type === "LIST") {
    out.fields = [...(view.fields || [])];
  } else if (view.type === "CALENDAR") {
    if (view.date != null) out.date = view.date;
    if (view.title != null) out.title = view.title;
  } else if (view.type === "CUSTOM") {
    if (view.html != null) out.html = view.html;
    if (view.pager != null) out.pager = view.pager;
    if (view.device != null) out.device = view.device;
  }
  return out;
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
    `=== port 347 views → prod 215 ${dryRun ? "(dry-run)" : ""} ===`,
  );
  const dev = clientFromEnv(".env.dev");
  const prod = clientFromEnv(".env.prod");

  const source = await api(dev, "GET", "/k/v1/app/views.json", {
    app: SOURCE_APP,
  });
  const target = await api(prod, "GET", "/k/v1/preview/app/views.json", {
    app: TARGET_APP,
  });

  const sourceViews = source.views || {};
  const targetViews = target.views || {};

  console.log("\n--- 347 一覧 ---");
  for (const [name, view] of Object.entries(sourceViews)) {
    console.log(JSON.stringify({ key: name, ...summarizeView(view) }));
  }
  console.log("\n--- 215 現在の一覧 ---");
  for (const [name, view] of Object.entries(targetViews)) {
    console.log(JSON.stringify({ key: name, ...summarizeView(view) }));
  }

  const views = {};
  for (const [name, view] of Object.entries(sourceViews)) {
    views[name] = cleanViewForPut(view);
  }

  console.log("\n--- PUT する一覧 ---");
  for (const [name, view] of Object.entries(views)) {
    console.log(JSON.stringify({ key: name, ...summarizeView(view) }));
  }

  if (dryRun) {
    console.log("\ndry-run: PUT views / deploy はスキップ");
    return;
  }

  await api(prod, "PUT", "/k/v1/preview/app/views.json", {
    app: TARGET_APP,
    views,
  });
  console.log("PUT views OK");
  await deployAndWait(prod, TARGET_APP);

  const published = await api(prod, "GET", "/k/v1/app/views.json", {
    app: TARGET_APP,
  });
  console.log("\n--- 公開後 215 一覧 ---");
  for (const [name, view] of Object.entries(published.views || {})) {
    console.log(JSON.stringify({ key: name, ...summarizeView(view) }));
  }
  console.log("完了");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
