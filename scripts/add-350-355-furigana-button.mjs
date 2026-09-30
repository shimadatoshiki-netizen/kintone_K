#!/usr/bin/env node
/**
 * 355 / 350 の
 * 連絡者氏名〜フリガナ、現場名〜フリガナ の間に
 * 「フリガナ変換」ボタン用スペースを置く。
 *
 * Usage:
 *   node scripts/add-350-355-furigana-button.mjs
 *   node scripts/add-350-355-furigana-button.mjs --dry-run
 *   node scripts/add-350-355-furigana-button.mjs --env=prod --apps=98
 */
import dotenv from "dotenv";

const envName = (process.argv.find((arg) => arg.startsWith("--env=")) || "--env=dev").slice(6);
const appsArg = process.argv.find((arg) => arg.startsWith("--apps="));
dotenv.config({ path: `.env.${envName}`, quiet: true });

const APP_IDS = appsArg
  ? appsArg
      .slice(7)
      .split(",")
      .map((value) => Number(value.trim()))
      .filter(Boolean)
  : envName === "prod"
    ? [98]
    : [355, 350];
const PLACEMENTS = [
  {
    groupCode: "BtoC",
    nameCode: "連絡者氏名",
    kanaCode: "連絡者ふりがな",
    spaceId: "furigana_convert",
  },
  {
    groupCode: "共通項目",
    nameCode: "現場名",
    kanaCode: "現場ふりがな",
    spaceId: "furigana_convert_site",
  },
];
const dryRun = process.argv.includes("--dry-run");

const baseUrl = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
const username = process.env.KINTONE_USERNAME || "";
const password = process.env.KINTONE_PASSWORD || "";
if (!baseUrl || !username || !password) {
  console.error(`KINTONE_BASE_URL / USERNAME / PASSWORD が必要です (.env.${envName})`);
  process.exit(1);
}
const authHeader = Buffer.from(`${username}:${password}`).toString("base64");

async function api(method, path, body) {
  const headers = {
    "X-Cybozu-Authorization": authHeader,
    Accept: "application/json",
    "X-Requested-With": "XMLHttpRequest",
  };
  if (body) headers["Content-Type"] = "application/json";
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(`${method} ${path} ${res.status} ${JSON.stringify(json)}`);
  }
  return json;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function deployAndWait(appIds) {
  await api("POST", "/k/v1/preview/app/deploy.json", {
    apps: appIds.map((app) => ({ app })),
  });
  console.log("deploy 開始", appIds.join(", "));
  for (let i = 0; i < 60; i += 1) {
    await sleep(2000);
    const params = appIds
      .map((id, index) => `apps[${index}]=${encodeURIComponent(id)}`)
      .join("&");
    const statusRes = await api("GET", `/k/v1/preview/app/deploy.json?${params}`);
    const statuses = (statusRes.apps || []).map((item) => `${item.app}:${item.status}`);
    console.log("status:", statuses.join(" "));
    const allDone = (statusRes.apps || []).every((item) => item.status === "SUCCESS");
    if (allDone) return;
    const failed = (statusRes.apps || []).find(
      (item) => item.status === "FAIL" || item.status === "CANCEL",
    );
    if (failed) throw new Error(`deploy failed: ${JSON.stringify(failed)}`);
  }
  throw new Error("deploy timeout");
}

function makeSpacer(spaceId) {
  return {
    type: "SPACER",
    elementId: spaceId,
    size: { width: "120", height: "70" },
  };
}

function insertBetween(groupLayout, placement) {
  const spacer = makeSpacer(placement.spaceId);
  const cleaned = (groupLayout || []).map((row) => {
    if (row.type !== "ROW") return row;
    return {
      ...row,
      fields: (row.fields || []).filter((field) => field.elementId !== placement.spaceId),
    };
  });

  let nameRowIdx = -1;
  let nameFieldIdx = -1;
  let kanaRowIdx = -1;
  let kanaFieldIdx = -1;
  cleaned.forEach((row, rowIdx) => {
    if (row.type !== "ROW") return;
    (row.fields || []).forEach((field, fieldIdx) => {
      if (field.code === placement.nameCode) {
        nameRowIdx = rowIdx;
        nameFieldIdx = fieldIdx;
      }
      if (field.code === placement.kanaCode) {
        kanaRowIdx = rowIdx;
        kanaFieldIdx = fieldIdx;
      }
    });
  });

  if (nameRowIdx === -1 || kanaRowIdx === -1) {
    return { layout: cleaned, placed: false };
  }

  if (nameRowIdx === kanaRowIdx) {
    const fields = [...cleaned[nameRowIdx].fields];
    const insertAt = nameFieldIdx + 1;
    fields.splice(insertAt, 0, spacer);
    cleaned[nameRowIdx] = { ...cleaned[nameRowIdx], fields };
    return { layout: cleaned, placed: true };
  }

  const nameRow = cleaned[nameRowIdx];
  const kanaRow = cleaned[kanaRowIdx];
  const nameField = nameRow.fields[nameFieldIdx];
  const kanaField = kanaRow.fields[kanaFieldIdx];
  const otherNameFields = nameRow.fields.filter((_, idx) => idx !== nameFieldIdx);
  const otherKanaFields = kanaRow.fields.filter((_, idx) => idx !== kanaFieldIdx);
  const merged = {
    type: "ROW",
    fields: [nameField, spacer, kanaField, ...otherNameFields, ...otherKanaFields],
  };
  const withoutKana = cleaned.filter((_, idx) => idx !== kanaRowIdx);
  const adjustedNameIdx = kanaRowIdx < nameRowIdx ? nameRowIdx - 1 : nameRowIdx;
  withoutKana[adjustedNameIdx] = merged;
  return { layout: withoutKana, placed: true };
}

function applyPlacements(layout) {
  const missing = [];
  const next = (layout || []).map((node) => {
    if (node.type !== "GROUP") return node;
    let groupLayout = node.layout || [];
    PLACEMENTS.forEach((placement) => {
      if (node.code !== placement.groupCode) return;
      const result = insertBetween(groupLayout, placement);
      if (!result.placed) missing.push(`${node.code}:${placement.spaceId}`);
      groupLayout = result.layout;
    });
    return { ...node, layout: groupLayout };
  });
  return { layout: next, missing };
}

async function addSpacers(appId) {
  console.log(`\n--- app ${appId} ---`);
  const layoutRes = await api(
    "GET",
    `/k/v1/preview/app/form/layout.json?app=${appId}`,
  );
  const placed = applyPlacements(layoutRes.layout || []);
  if (placed.missing.length) {
    throw new Error(`${appId}: 配置できないスペース ${placed.missing.join(", ")}`);
  }
  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/layout.json", {
      app: appId,
      layout: placed.layout,
    });
    console.log("PUT layout OK");
  } else {
    console.log("dry-run: PUT layout for contact and site furigana buttons");
  }
}

async function main() {
  console.log(`=== フリガナ変換ボタン env=${envName} apps=${APP_IDS.join(",")} ${dryRun ? "(dry-run)" : ""} ===`);
  for (const appId of APP_IDS) {
    await addSpacers(appId);
  }
  if (!dryRun) await deployAndWait(APP_IDS);
  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
