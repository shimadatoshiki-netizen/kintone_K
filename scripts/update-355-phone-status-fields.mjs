#!/usr/bin/env node
/**
 * 355（連絡帳- サドルテスト）の電話ステータス関連フィールドを
 * 341相当へ揃える。
 *
 * - 電話ステータス: 未処理 / 処理中 / 現地調査アプリへ / 見積りアプリへ / 電話対応のみ（完了）
 * - 報告時電話ステータス: 未処理 / 確認済み（完了）
 * - 対応内容
 *
 * Usage:
 *   node scripts/update-355-phone-status-fields.mjs
 *   node scripts/update-355-phone-status-fields.mjs --dry-run
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.dev", quiet: true });

const TARGET_APP = 355;
const dryRun = process.argv.includes("--dry-run");

const PHONE_STATUS = {
  type: "DROP_DOWN",
  code: "電話ステータス",
  label: "電話ステータス",
  noLabel: false,
  required: true,
  options: {
    未処理: { label: "未処理", index: "0" },
    処理中: { label: "処理中", index: "1" },
    現地調査アプリへ: { label: "現地調査アプリへ", index: "2" },
    見積りアプリへ: { label: "見積りアプリへ", index: "3" },
    "電話対応のみ（完了）": { label: "電話対応のみ（完了）", index: "4" },
  },
  defaultValue: "未処理",
};

const REPORT_STATUS = {
  type: "DROP_DOWN",
  code: "報告時電話ステータス",
  label: "電話ステータス",
  noLabel: false,
  required: false,
  options: {
    未処理: { label: "未処理", index: "0" },
    "確認済み（完了）": { label: "確認済み（完了）", index: "1" },
  },
  defaultValue: "未処理",
};

const RESPONSE_CONTENT = {
  type: "MULTI_LINE_TEXT",
  code: "対応内容",
  label: "対応内容",
  noLabel: false,
  required: false,
  defaultValue: "",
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

function placeStatusFields(layout) {
  let placed = false;
  const next = (layout || []).map((node) => {
    if (node.type === "GROUP" && node.code === "共通項目") {
      const rows = [];
      for (const row of node.layout || []) {
        const codes = (row.fields || []).map((field) => field.code);
        rows.push(row);
        if (row.type === "ROW" && codes.includes("電話ステータス")) {
          rows.push({
            type: "ROW",
            fields: [
              {
                type: "DROP_DOWN",
                code: "報告時電話ステータス",
                size: { width: "196" },
              },
            ],
          });
          rows.push({
            type: "ROW",
            fields: [
              {
                type: "MULTI_LINE_TEXT",
                code: "対応内容",
                size: { width: "980", innerHeight: "88" },
              },
            ],
          });
          placed = true;
        }
      }
      return { ...node, layout: rows };
    }
    if (node.layout) {
      const inner = placeStatusFields(node.layout);
      if (inner.placed) placed = true;
      return { ...node, layout: inner.layout };
    }
    return node;
  });
  return { layout: next, placed };
}

function insertAfterPhoneStatus(layout) {
  return placeStatusFields(
    removeCodesFromLayout(layout, ["報告時電話ステータス", "対応内容"]),
  );
}

async function migrateDoneStatus() {
  const query = '電話ステータス in ("完了") limit 100';
  const res = await api(
    "GET",
    `/k/v1/records.json?app=${TARGET_APP}&query=${encodeURIComponent(query)}&fields[0]=$id&fields[1]=電話ステータス`,
  );
  const records = res.records || [];
  if (!records.length) {
    console.log("完了 → 電話対応のみ（完了） の移行対象なし");
    return;
  }
  console.log("移行対象:", records.length, "件");
  if (dryRun) return;
  const payload = {
    app: TARGET_APP,
    records: records.map((record) => ({
      id: record.$id.value,
      record: {
        電話ステータス: { value: "電話対応のみ（完了）" },
      },
    })),
  };
  await api("PUT", "/k/v1/records.json", payload);
  console.log("移行完了");
}

async function main() {
  console.log(`=== 355 電話ステータス整備 ${dryRun ? "(dry-run)" : ""} ===`);

  const preview = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${TARGET_APP}`,
  );
  const existing = preview.properties || {};

  const withLegacyDone = {
    ...PHONE_STATUS,
    options: {
      ...PHONE_STATUS.options,
      完了: { label: "完了", index: "5" },
    },
  };

  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: { 電話ステータス: withLegacyDone },
    });
    console.log("PUT 電話ステータス（完了残し） OK");

    if (existing.報告時電話ステータス) {
      await api("PUT", "/k/v1/preview/app/form/fields.json", {
        app: TARGET_APP,
        properties: { 報告時電話ステータス: REPORT_STATUS },
      });
      console.log("PUT 報告時電話ステータス OK");
    } else {
      await api("POST", "/k/v1/preview/app/form/fields.json", {
        app: TARGET_APP,
        properties: { 報告時電話ステータス: REPORT_STATUS },
      });
      console.log("POST 報告時電話ステータス OK");
    }

    if (existing.対応内容) {
      await api("PUT", "/k/v1/preview/app/form/fields.json", {
        app: TARGET_APP,
        properties: { 対応内容: RESPONSE_CONTENT },
      });
      console.log("PUT 対応内容 OK");
    } else {
      await api("POST", "/k/v1/preview/app/form/fields.json", {
        app: TARGET_APP,
        properties: { 対応内容: RESPONSE_CONTENT },
      });
      console.log("POST 対応内容 OK");
    }
  }

  const layoutRes = await api(
    "GET",
    `/k/v1/preview/app/form/layout.json?app=${TARGET_APP}`,
  );
  const placed = insertAfterPhoneStatus(layoutRes.layout || []);
  if (!placed.placed) throw new Error("電話ステータス行が見つかりません");
  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/layout.json", {
      app: TARGET_APP,
      layout: placed.layout,
    });
    console.log("PUT layout OK");
    await deployAndWait(TARGET_APP);
  }

  await migrateDoneStatus();

  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: { 電話ステータス: PHONE_STATUS },
    });
    console.log("PUT 電話ステータス（完了削除） OK");
    await deployAndWait(TARGET_APP);
  }

  if (!dryRun) {
    const published = await api(
      "GET",
      `/k/v1/app/form/fields.json?app=${TARGET_APP}`,
    );
    const status = published.properties?.電話ステータス;
    const report = published.properties?.報告時電話ステータス;
    const response = published.properties?.対応内容;
    console.log("--- 公開確認 ---");
    console.log("電話ステータス", Object.keys(status?.options || {}));
    console.log("報告時電話ステータス", Object.keys(report?.options || {}));
    console.log("対応内容", response ? response.type : "MISSING");
  }

  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
