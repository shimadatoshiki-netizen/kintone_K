#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  const args = { env: null, app: null };
  const rest = [];
  for (let i = 2; i < argv.length; i += 1) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        args[key] = next;
        i += 1;
      } else {
        args[key] = true;
      }
    } else {
      rest.push(a);
    }
  }
  if (rest[0]) args.env = rest[0];
  if (rest[1]) args.app = rest[1];
  return args;
}

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const text = fs.readFileSync(filePath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.trim().startsWith("#")) continue;
    const idx = line.indexOf("=");
    if (idx === -1) continue;
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim();
    if (!(k in process.env)) process.env[k] = v;
  }
}

function resolveConfig(envName, cli) {
  const cwd = process.cwd();
  loadEnvFile(path.join(cwd, `.env.${envName}`));
  loadEnvFile(path.join(cwd, `.env`));

  const baseUrl =
    cli.baseUrl ||
    process.env.KINTONE_BASE_URL ||
    process.env.KINTONE_URL ||
    process.env.KINTONE_BASEURL;

  const username =
    cli.username ||
    process.env.KINTONE_USERNAME ||
    process.env.KINTONE_USER ||
    process.env.KINTONE_LOGIN_NAME;

  const password =
    cli.password ||
    process.env.KINTONE_PASSWORD ||
    process.env.KINTONE_PASS;

  const apiToken =
    cli.apiToken ||
    process.env.KINTONE_API_TOKEN;

  if (!baseUrl) {
    throw new Error("baseUrl が見つかりません。.env.dev / .env.prod に KINTONE_BASE_URL を入れてください。");
  }
  if (!apiToken && !(username && password)) {
    throw new Error("APIトークン もしくは ユーザー名/パスワード が必要です。");
  }
  return { baseUrl: baseUrl.replace(/\/$/, ""), username, password, apiToken };
}

function authHeaders(cfg) {
  const headers = { "Content-Type": "application/json" };
  if (cfg.apiToken) {
    headers["X-Cybozu-API-Token"] = cfg.apiToken;
  } else {
    const token = Buffer.from(`${cfg.username}:${cfg.password}`, "utf8").toString("base64");
    headers["X-Cybozu-Authorization"] = token;
  }
  return headers;
}

async function kintoneRequest(cfg, method, apiPath, body) {
  const res = await fetch(`${cfg.baseUrl}${apiPath}`, {
    method,
    headers: authHeaders(cfg),
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`${method} ${apiPath} failed: ${res.status} ${JSON.stringify(json)}`);
  }
  return json;
}

function toAddFormPayload(fieldsJson, app) {
  const payload = { app: Number(app), properties: {} };
  for (const [code, prop] of Object.entries(fieldsJson.properties || {})) {
    payload.properties[code] = { ...prop };
  }
  return payload;
}

function toLayoutPayload(layoutJson, app) {
  return { app: Number(app), layout: layoutJson.layout || [] };
}

async function deployAndWait(cfg, app) {
  await kintoneRequest(cfg, "POST", "/k/v1/preview/app/deploy.json", {
    apps: [{ app: Number(app) }],
  });

  const maxTry = 30;
  for (let i = 0; i < maxTry; i += 1) {
    await new Promise((r) => setTimeout(r, 2000));
    const status = await kintoneRequest(
      cfg,
      "GET",
      `/k/v1/preview/app/deploy.json?apps=${Number(app)}`
    );
    const current = (status.apps || [])[0];
    if (current && current.status === "SUCCESS") return;
    if (current && current.status === "FAIL") {
      throw new Error(`deploy failed: ${JSON.stringify(current)}`);
    }
  }
  throw new Error("deploy timeout");
}

async function main() {
  const cli = parseArgs(process.argv);
  const envName = cli.env;
  const app = cli.app;

  if (!envName || !app) {
    throw new Error(
      "使い方: node scripts/setup-genka-master-workspace.mjs dev 307 [--baseUrl ...] [--username ...] [--password ...] [--apiToken ...] [--dry-run]"
    );
  }

  const cfg = resolveConfig(envName, cli);
  const appDir = path.join(process.cwd(), "apps", envName, "307_原価マスタ");
  if (!fs.existsSync(appDir)) {
    throw new Error(`appDir が見つかりません: ${appDir}`);
  }

  const fieldsPath = path.join(appDir, "fields.json");
  const layoutPath = path.join(appDir, "layout.json");

  if (!fs.existsSync(fieldsPath)) {
    throw new Error(`fields.json が見つかりません: ${fieldsPath}`);
  }
  if (!fs.existsSync(layoutPath)) {
    throw new Error(`layout.json が見つかりません: ${layoutPath}`);
  }

  const fieldsJson = JSON.parse(fs.readFileSync(fieldsPath, "utf8"));
  const layoutJson = JSON.parse(fs.readFileSync(layoutPath, "utf8"));

  const addFieldsPayload = toAddFormPayload(fieldsJson, app);
  const addLayoutPayload = toLayoutPayload(layoutJson, app);

  if (cli["dry-run"]) {
    console.log("[dry-run] fields payload");
    console.log(JSON.stringify(addFieldsPayload, null, 2));
    console.log("[dry-run] layout payload");
    console.log(JSON.stringify(addLayoutPayload, null, 2));
    return;
  }

  console.log(`Start setup: env=${envName} app=${app}`);
  await kintoneRequest(cfg, "POST", "/k/v1/preview/app/form/fields.json", addFieldsPayload);
  console.log("Fields added.");
  await kintoneRequest(cfg, "PUT", "/k/v1/preview/app/form/layout.json", addLayoutPayload);
  console.log("Layout updated.");
  await deployAndWait(cfg, app);
  console.log("Deploy success.");
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});