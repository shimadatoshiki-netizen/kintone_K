#!/usr/bin/env node
/**
 * 355（連絡帳- サドルテスト）の BtoC「連絡者氏名」行の右へ
 * 閲覧用カルテ（337）を検索するルックアップフィールドを追加して deploy する。
 *
 * Usage:
 *   node scripts/add-355-karte-lookup-field.mjs
 *   node scripts/add-355-karte-lookup-field.mjs --dry-run
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.dev", quiet: true });

const TARGET_APP = 355;
const RELATED_APP = 337;
const FIELD_CODE = "閲覧用カルテルックアップ";
const GROUP_CODE = "BtoC";
const ANCHOR_CODES = ["連絡者氏名", "連絡者ふりがな"];
const dryRun = process.argv.includes("--dry-run");

const LOOKUP_FIELD = {
  type: "SINGLE_LINE_TEXT",
  code: FIELD_CODE,
  label: "閲覧用カルテルックアップ",
  noLabel: false,
  required: false,
  unique: false,
  defaultValue: "",
  maxLength: "",
  minLength: "",
  lookup: {
    relatedApp: { app: RELATED_APP },
    relatedKeyField: "顧客名",
    fieldMappings: [],
    lookupPickerFields: ["顧客名", "フリガナ", "電話番号"],
    filterCond: "",
    sort: "$id desc",
  },
};

const baseUrl = String(process.env.KINTONE_BASE_URL || "").replace(/\/+$/, "");
const username = process.env.KINTONE_USERNAME || "";
const password = process.env.KINTONE_PASSWORD || "";

if (!baseUrl || !username || !password) {
  console.error(
    "KINTONE_BASE_URL / KINTONE_USERNAME / KINTONE_PASSWORD が必要です (.env.dev)",
  );
  process.exit(1);
}

const authHeader = Buffer.from(`${username}:${password}`).toString("base64");

async function api(method, path, body) {
  const headers = {
    "X-Cybozu-Authorization": authHeader,
    Accept: "application/json",
  };
  if (body) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`${method} ${path} ${res.status} ${JSON.stringify(json)}`);
  }
  return json;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function collectLayoutCodes(layout, out = new Set()) {
  for (const node of layout || []) {
    if (node.type === "ROW") {
      for (const field of node.fields || []) {
        if (field.code) out.add(field.code);
      }
    }
    if (node.layout) collectLayoutCodes(node.layout, out);
  }
  return out;
}

function placeLookupInLayout(layout) {
  let placed = false;
  const next = (layout || []).map((node) => {
    if (node.type === "GROUP" && node.code === GROUP_CODE) {
      return {
        ...node,
        layout: (node.layout || []).map((row) => {
          if (row.type !== "ROW") return row;
          const codes = (row.fields || []).map((field) => field.code);
          const hasAnchor = ANCHOR_CODES.some((code) => codes.includes(code));
          if (!hasAnchor) return row;
          const fields = (row.fields || []).filter(
            (field) => field.code !== FIELD_CODE,
          );
          fields.push({
            type: "SINGLE_LINE_TEXT",
            code: FIELD_CODE,
            size: { width: "220" },
          });
          placed = true;
          return { ...row, fields };
        }),
      };
    }
    if (node.layout) {
      const inner = placeLookupInLayout(node.layout);
      if (inner.placed) placed = true;
      return { ...node, layout: inner.layout };
    }
    return node;
  });
  return { layout: next, placed };
}

function removeCodesFromLayout(layout, codesToRemove) {
  const removeSet = new Set(codesToRemove);
  return (layout || [])
    .map((node) => {
      if (node.type === "ROW") {
        const fields = (node.fields || []).filter(
          (field) => !removeSet.has(field.code),
        );
        if (fields.length === 0) return null;
        return { ...node, fields };
      }
      if (node.layout) {
        return { ...node, layout: removeCodesFromLayout(node.layout, codesToRemove) };
      }
      return node;
    })
    .filter(Boolean);
}

async function deployAndWait(appId) {
  await api("POST", "/k/v1/preview/app/deploy.json", {
    apps: [{ app: appId }],
  });
  console.log("deploy 開始");

  for (let i = 0; i < 60; i += 1) {
    await sleep(2000);
    const statusRes = await api(
      "GET",
      `/k/v1/preview/app/deploy.json?apps[0]=${encodeURIComponent(appId)}`,
    );
    const status = statusRes.apps?.[0]?.status;
    console.log("status:", status);
    if (status === "SUCCESS") return;
    if (status === "FAIL" || status === "CANCEL") {
      throw new Error(`deploy failed: ${status}`);
    }
  }
  throw new Error("deploy timeout");
}

async function main() {
  console.log(
    `=== 355 閲覧用カルテルックアップ追加 ${dryRun ? "(dry-run)" : ""} ===`,
  );

  const previewForm = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${TARGET_APP}`,
  );
  const existing = previewForm.properties || {};
  const already = existing[FIELD_CODE];

  if (already) {
    console.log("既存フィールドあり:", already.type, already.label);
    console.log("lookup 設定を PUT で更新します");
    if (!dryRun) {
      await api("PUT", "/k/v1/preview/app/form/fields.json", {
        app: TARGET_APP,
        properties: { [FIELD_CODE]: LOOKUP_FIELD },
      });
      console.log("PUT lookup OK");
    }
  } else if (!dryRun) {
    try {
      await api("POST", "/k/v1/preview/app/form/fields.json", {
        app: TARGET_APP,
        properties: { [FIELD_CODE]: LOOKUP_FIELD },
      });
      console.log("POST lookup field OK");
    } catch (error) {
      const message = String(error && error.message ? error.message : error);
      console.warn("lookup 付き POST 失敗。テキストフィールドで再試行します");
      console.warn(message);
      const plain = { ...LOOKUP_FIELD };
      delete plain.lookup;
      await api("POST", "/k/v1/preview/app/form/fields.json", {
        app: TARGET_APP,
        properties: { [FIELD_CODE]: plain },
      });
      console.log("POST plain text field OK");
    }
  } else {
    console.log("dry-run: フィールド追加なし");
  }

  const layoutRes = await api(
    "GET",
    `/k/v1/preview/app/form/layout.json?app=${TARGET_APP}`,
  );
  let layout = layoutRes.layout || [];
  const present = collectLayoutCodes(layout);
  if (present.has(FIELD_CODE)) {
    layout = removeCodesFromLayout(layout, [FIELD_CODE]);
    console.log("既存配置を一旦解除");
  }

  const placed = placeLookupInLayout(layout);
  layout = placed.layout;
  if (!placed.placed) {
    throw new Error("BtoC の連絡者氏名行が見つかりません");
  }
  console.log("BtoC 連絡者氏名行の右へ配置");

  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/layout.json", {
      app: TARGET_APP,
      layout,
    });
    console.log("PUT layout OK");
    await deployAndWait(TARGET_APP);

    const published = await api(
      "GET",
      `/k/v1/app/form/fields.json?app=${TARGET_APP}`,
    );
    const field = published.properties?.[FIELD_CODE];
    console.log("--- 公開フォーム確認 ---");
    console.log(
      FIELD_CODE,
      field
        ? `${field.type} / ${field.label} / lookup=${Boolean(field.lookup)}`
        : "MISSING",
    );
  } else {
    console.log("dry-run: API 書き込みなし");
  }

  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
