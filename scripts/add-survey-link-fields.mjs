/**
 * 現地調査347・連絡帳350・見積352 に、相互リンク用フィールドと帳票スペースを追加する。
 * Usage: node scripts/add-survey-link-fields.mjs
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
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    env[k] = v;
  }
  return env;
}

function clientFromEnv(fileName) {
  const env = parseEnvFile(path.join(process.cwd(), fileName));
  const baseUrl = String(env.KINTONE_BASE_URL || "").match(/^(https?:\/\/[^/?#]+)/i)[1];
  const authHeader = Buffer.from(`${env.KINTONE_USERNAME}:${env.KINTONE_PASSWORD}`).toString("base64");
  return { baseUrl, authHeader };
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
      if (Array.isArray(v)) v.forEach((item, i) => url.searchParams.set(`${k}[${i}]`, String(item)));
      else if (v != null) url.searchParams.set(k, String(v));
    });
  } else if (body) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(body);
  }
  const res = await fetch(url, init);
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { raw: text }; }
  if (!res.ok) throw new Error(`${method} ${pathname} ${res.status} ${JSON.stringify(json).slice(0, 800)}`);
  return json;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function numberField(code, label) {
  return {
    type: "NUMBER",
    code,
    label,
    noLabel: false,
    required: false,
    unique: false,
    digit: false,
  };
}

function collectCodes(layout, out = new Set()) {
  for (const node of layout || []) {
    if (!node) continue;
    if (node.code) out.add(node.code);
    if (node.elementId) out.add("spacer:" + node.elementId);
    if (node.fields) collectCodes(node.fields, out);
    if (node.layout) collectCodes(node.layout, out);
  }
  return out;
}

function findGroup(layout, code) {
  for (const node of layout || []) {
    if (node && node.type === "GROUP" && node.code === code) return node;
    if (node && node.layout) {
      const found = findGroup(node.layout, code);
      if (found) return found;
    }
  }
  return null;
}

async function addMissingFields(cfg, appId, properties) {
  const current = await api(cfg, "GET", "/k/v1/preview/app/form/fields.json", { app: appId });
  const props = current.properties || {};
  const missing = {};
  Object.keys(properties).forEach((code) => {
    if (!props[code]) missing[code] = properties[code];
  });
  if (Object.keys(missing).length === 0) {
    console.log(`app ${appId}: fields already exist`);
    return false;
  }
  await api(cfg, "POST", "/k/v1/preview/app/form/fields.json", {
    app: appId,
    properties: missing,
  });
  console.log(`app ${appId}: added`, Object.keys(missing).join(", "));
  return true;
}

async function updateLayout(cfg, appId, mutate) {
  const current = await api(cfg, "GET", "/k/v1/preview/app/form/layout.json", { app: appId });
  const layout = current.layout || [];
  const changed = mutate(layout);
  if (!changed) {
    console.log(`app ${appId}: layout unchanged`);
    return false;
  }
  await api(cfg, "PUT", "/k/v1/preview/app/form/layout.json", {
    app: appId,
    layout,
    revision: current.revision,
  });
  console.log(`app ${appId}: layout updated`);
  return true;
}

async function deployAndWait(cfg, appId) {
  await api(cfg, "POST", "/k/v1/preview/app/deploy.json", { apps: [{ app: appId }] });
  console.log("deploy start", appId);
  for (let i = 0; i < 40; i += 1) {
    await sleep(2000);
    const statusRes = await api(cfg, "GET", "/k/v1/preview/app/deploy.json", { apps: [appId] });
    const status = statusRes.apps && statusRes.apps[0] && statusRes.apps[0].status;
    console.log("status", appId, status);
    if (status === "SUCCESS") return;
    if (status === "FAIL" || status === "CANCEL") {
      throw new Error(`deploy failed ${appId} ${JSON.stringify(statusRes.apps[0])}`);
    }
  }
  throw new Error(`deploy timeout ${appId}`);
}

const cfg = clientFromEnv(".env.dev");

const surveyProps = {
  調査ステータス: {
    type: "DROP_DOWN",
    code: "調査ステータス",
    label: "調査ステータス",
    noLabel: false,
    required: false,
    options: {
      見積りアプリへ: { label: "見積りアプリへ", index: "0" },
      現地調査終了: { label: "現地調査終了", index: "1" },
    },
  },
  連絡帳レコード番号: numberField("連絡帳レコード番号", "連絡帳レコード番号"),
  見積レコード番号: numberField("見積レコード番号", "見積レコード番号"),
};
const contactProps = {
  現地調査レコード番号: numberField("現地調査レコード番号", "現地調査レコード番号"),
  見積レコード番号: numberField("見積レコード番号", "見積レコード番号"),
};
const estimateProps = {
  連絡帳レコード番号: numberField("連絡帳レコード番号", "連絡帳レコード番号"),
  現地調査レコード番号: numberField("現地調査レコード番号", "現地調査レコード番号"),
};

let dirty = false;
dirty = (await addMissingFields(cfg, 347, surveyProps)) || dirty;
dirty = (await addMissingFields(cfg, 350, contactProps)) || dirty;
dirty = (await addMissingFields(cfg, 352, estimateProps)) || dirty;

dirty = (await updateLayout(cfg, 347, (layout) => {
  const codes = collectCodes(layout);
  let changed = false;
  if (!codes.has("調査ステータス")) {
    layout.unshift({
      type: "ROW",
      fields: [{ type: "DROP_DOWN", code: "調査ステータス", size: { width: "220" } }],
    });
    changed = true;
  }
  if (!codes.has("spacer:report_paper")) {
    const statusIndex = layout.findIndex((row) => (row.fields || []).some((f) => f.code === "調査ステータス"));
    const spacer = {
      type: "ROW",
      fields: [{ type: "SPACER", elementId: "report_paper", size: { width: "900", height: "1400" } }],
    };
    layout.splice(statusIndex >= 0 ? statusIndex + 1 : 0, 0, spacer);
    changed = true;
  }
  const group = findGroup(layout, "group_link");
  const target = group && Array.isArray(group.layout) ? group.layout : layout;
  ["連絡帳レコード番号", "見積レコード番号"].forEach((code) => {
    if (codes.has(code)) return;
    target.push({
      type: "ROW",
      fields: [{ type: "NUMBER", code, size: { width: "193" } }],
    });
    changed = true;
  });
  return changed;
})) || dirty;

async function appendLinkRow(appId, codes) {
  return updateLayout(cfg, appId, (layout) => {
    const have = collectCodes(layout);
    const fields = codes.filter((code) => !have.has(code)).map((code) => ({
      type: "NUMBER",
      code,
      size: { width: "193" },
    }));
    if (!fields.length) return false;
    layout.push({ type: "ROW", fields });
    return true;
  });
}

dirty = (await appendLinkRow(350, ["現地調査レコード番号", "見積レコード番号"])) || dirty;
dirty = (await appendLinkRow(352, ["連絡帳レコード番号", "現地調査レコード番号"])) || dirty;

if (!dirty) {
  console.log("no form changes");
} else {
  for (const appId of [347, 350, 352]) {
    await deployAndWait(cfg, appId);
  }
}
console.log("form update done");

