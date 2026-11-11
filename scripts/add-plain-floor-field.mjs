/**
 * 現地調査347に、被害箇所を書いていない間取図（プレーン）用のファイル項目を追加する。
 * Usage: node scripts/add-plain-floor-field.mjs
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

const env = parseEnvFile(path.join(process.cwd(), ".env.dev"));
const baseUrl = String(env.KINTONE_BASE_URL || "").match(/^(https?:\/\/[^/?#]+)/i)[1];
const authHeader = Buffer.from(`${env.KINTONE_USERNAME}:${env.KINTONE_PASSWORD}`).toString("base64");

async function api(method, pathname, body) {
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

const CODE = "間取図_プレーン";
const fields = await api("GET", "/k/v1/preview/app/form/fields.json", { app: 347 });
let dirty = false;
if (!fields.properties || !fields.properties[CODE]) {
  await api("POST", "/k/v1/preview/app/form/fields.json", {
    app: 347,
    properties: {
      [CODE]: {
        type: "FILE",
        code: CODE,
        label: "間取図プレーン",
        noLabel: false,
        required: false,
        thumbnailSize: "150",
      },
    },
  });
  console.log("added", CODE);
  dirty = true;
} else {
  console.log("field exists", CODE);
}

const layoutRes = await api("GET", "/k/v1/preview/app/form/layout.json", { app: 347 });
if (!hasCode(layoutRes.layout, CODE)) {
  layoutRes.layout.push({
    type: "ROW",
    fields: [{ type: "FILE", code: CODE, size: { width: "200" } }],
  });
  await api("PUT", "/k/v1/preview/app/form/layout.json", {
    app: 347,
    layout: layoutRes.layout,
    revision: layoutRes.revision,
  });
  console.log("layout updated");
  dirty = true;
} else {
  console.log("layout already has", CODE);
}

if (!dirty) {
  console.log("no form changes");
} else {
  await api("POST", "/k/v1/preview/app/deploy.json", { apps: [{ app: 347 }] });
  for (let i = 0; i < 40; i += 1) {
    await new Promise((r) => setTimeout(r, 2000));
    const statusRes = await api("GET", "/k/v1/preview/app/deploy.json", { apps: [347] });
    const status = statusRes.apps && statusRes.apps[0] && statusRes.apps[0].status;
    console.log("status", status);
    if (status === "SUCCESS") break;
    if (status === "FAIL" || status === "CANCEL") throw new Error("deploy failed");
    if (i === 39) throw new Error("deploy timeout");
  }
}
console.log("done");
