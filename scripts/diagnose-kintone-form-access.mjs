#!/usr/bin/env node
/**
 * .env の URL・認証で「フォーム取得 API」だけが CB_IL02 になる原因を切り分ける。
 *
 *   node scripts/diagnose-kintone-form-access.mjs prod 86
 *   node scripts/diagnose-kintone-form-access.mjs prod 86 --guest-space 12345
 */
import axios from "axios";
import dotenv from "dotenv";

const envArg = process.argv[2];
const appArg = process.argv[3];
const gsIdx = process.argv.indexOf("--guest-space");
const guestSpace = gsIdx !== -1 && process.argv[gsIdx + 1] ? process.argv[gsIdx + 1] : null;

function normalizeBaseUrl(raw) {
  const s = String(raw || "").trim();
  const m = s.match(/^(https?:\/\/[^/?#]+)/i);
  return m ? m[1].replace(/\/+$/, "") : s.replace(/\/+$/, "");
}

dotenv.config({ path: `.env.${envArg}` });

const rawBase = process.env.KINTONE_BASE_URL || "";
const baseUrl = normalizeBaseUrl(rawBase);
const user = (process.env.KINTONE_USERNAME || "").trim();
const pass = (process.env.KINTONE_PASSWORD || "").trim();

if (!envArg || !appArg || !baseUrl || !user || !pass) {
  console.error(
    "使い方: node scripts/diagnose-kintone-form-access.mjs <env> <appId> [--guest-space ID]"
  );
  process.exit(1);
}

if (rawBase.trim() !== baseUrl) {
  console.log("[注意] KINTONE_BASE_URL をドメインまでにしました:", rawBase, "→", baseUrl);
} else {
  console.log("[base-url]", baseUrl);
}

function prefix(guestSpaceId) {
  if (guestSpaceId) return `/k/guest/${guestSpaceId}/v1`;
  return `/k/v1`;
}

const axiosBase = `${baseUrl}${prefix(guestSpace)}`;

const cybozuAuth = Buffer.from(`${user}:${pass}`, "utf8").toString("base64");
const client = axios.create({
  baseURL: axiosBase,
  headers: {
    "X-Cybozu-Authorization": cybozuAuth,
    "X-Requested-With": "XMLHttpRequest",
  },
});

async function run(name, fn) {
  try {
    const r = await fn();
    console.log("OK:", name, "→ revision" in r.data ? `revision=${r.data.revision}` : `(status ${r.status})`);
  } catch (e) {
    const d = e.response?.data;
    console.error("NG:", name);
    console.error(e.response?.status, d ? JSON.stringify(d, null, 2) : e.message);
  }
}

(async () => {
  console.log("--- 診断: app=", appArg, "---");
  await run("records.json (参照権限)", () =>
    client.get("/records.json", {
      params: { app: appArg, query: " order by $id desc limit 1", totalCount: false },
    })
  );
  await run("app/form/fields.json (公開フォーム)", () =>
    client.get("/app/form/fields.json", { params: { app: appArg } })
  );
  await run("preview/form/fields.json (プレビュー)", () =>
    client.get("/preview/app/form/fields.json", { params: { app: appArg } })
  );
})();
