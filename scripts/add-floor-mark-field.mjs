/**
 * 346の「間取図_記号」と同じ項目を、指定アプリのフォームへ追加する。
 * Usage: node scripts/add-floor-mark-field.mjs --env=dev --app=347
 */
import fs from "node:fs";
import path from "node:path";

function parseEnvFile(filePath) {
  const env = {};
  const text = fs.readFileSync(filePath, "utf8");
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.trim().startsWith("#")) continue;
    const idx = line.indexOf("=");
    if (idx === -1) continue;
    const k = line.slice(0, idx).trim();
    let v = line.slice(idx + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    env[k] = v;
  }
  return env;
}

function arg(name) {
  const hit = process.argv.find((item) => item.startsWith(`--${name}=`));
  if (!hit) throw new Error(`--${name} が必要です`);
  return hit.slice(name.length + 3);
}

const envName = arg("env");
const appId = Number(arg("app"));
const env = parseEnvFile(path.join(process.cwd(), envName === "prod" ? ".env.prod" : ".env.dev"));
const devEnv = parseEnvFile(path.join(process.cwd(), ".env.dev"));
const CODE = "間取図_記号";

function client(source) {
  const baseUrl = String(source.KINTONE_BASE_URL || "").match(/^(https?:\/\/[^/?#]+)/i)[1];
  const authHeader = Buffer.from(`${source.KINTONE_USERNAME}:${source.KINTONE_PASSWORD}`).toString("base64");
  return async function api(method, pathname, body) {
    const headers = {
      "X-Cybozu-Authorization": authHeader,
      Accept: "application/json",
      "X-Requested-With": "XMLHttpRequest",
    };
    const url = new URL(baseUrl + pathname);
    const init = { method, headers };
    if (method === "GET" && body) {
      Object.entries(body).forEach(([k, v]) => {
        if (Array.isArray(v)) v.forEach((item, i) => url.searchParams.set(`${k}[${i}]`, String(item)));
        else if (v != null) url.searchParams.set(k, String(v));
      });
    } else if (body) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }
    const res = await fetch(url, init);
    const text = await res.text();
    const json = text ? JSON.parse(text) : {};
    if (!res.ok) throw new Error(`${method} ${pathname} ${res.status} ${text.slice(0, 500)}`);
    return json;
  };
}

function hasCode(layout, code) {
  for (const node of layout || []) {
    if (!node) continue;
    if (node.code === code) return true;
    if (node.fields && hasCode(node.fields, code)) return true;
    if (node.layout && hasCode(node.layout, code)) return true;
  }
  return false;
}

const devApi = client(devEnv);
const api = client(env);
const sourceFields = await devApi("GET", "/k/v1/preview/app/form/fields.json", { app: 346 });
const source = sourceFields.properties && sourceFields.properties[CODE];
if (!source) throw new Error("346に間取図_記号がありません");
const property = JSON.parse(JSON.stringify(source));
delete property.revision;

const fields = await api("GET", "/k/v1/preview/app/form/fields.json", { app: appId });
let dirty = false;
if (!fields.properties || !fields.properties[CODE]) {
  await api("POST", "/k/v1/preview/app/form/fields.json", {
    app: appId,
    properties: { [CODE]: property },
  });
  console.log("added", CODE, "to", appId);
  dirty = true;
} else {
  console.log("field exists", appId, CODE, fields.properties[CODE].type);
}

const layoutRes = await api("GET", "/k/v1/preview/app/form/layout.json", { app: appId });
if (!hasCode(layoutRes.layout, CODE)) {
  layoutRes.layout.push({
    type: "ROW",
    fields: [{ type: property.type, code: CODE, size: { width: "200" } }],
  });
  await api("PUT", "/k/v1/preview/app/form/layout.json", {
    app: appId,
    layout: layoutRes.layout,
    revision: layoutRes.revision,
  });
  console.log("layout updated", appId);
  dirty = true;
} else {
  console.log("layout already has", CODE);
}

if (!dirty) {
  console.log("no form changes", appId);
} else {
  await api("POST", "/k/v1/preview/app/deploy.json", { apps: [{ app: appId }] });
  for (let i = 0; i < 40; i += 1) {
    await new Promise((r) => setTimeout(r, 2000));
    const statusRes = await api("GET", "/k/v1/preview/app/deploy.json", { apps: [appId] });
    const status = statusRes.apps && statusRes.apps[0] && statusRes.apps[0].status;
    console.log("status", appId, status);
    if (status === "SUCCESS") break;
    if (status === "FAIL" || status === "CANCEL") throw new Error("deploy failed");
    if (i === 39) throw new Error("deploy timeout");
  }
}
console.log("done", appId);
