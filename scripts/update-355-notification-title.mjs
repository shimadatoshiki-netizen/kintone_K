#!/usr/bin/env node
/**
 * 355（連絡帳- サドルテスト）のレコード通知を、BtoB/BtoC の内容が
 * 通知見出しに出る形へ更新する。
 *
 * レコードの条件通知の「通知内容」は固定文しか置けないため、
 * 工務店名などの値は自動計算フィールド「通知見出し」にまとめ、
 * レコードタイトル（通知の見出し）として表示する。
 *
 * Usage:
 *   node scripts/update-355-notification-title.mjs
 *   node scripts/update-355-notification-title.mjs --dry-run
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.dev", quiet: true });

const TARGET_APP = 355;
const FIELD_CODE = "通知見出し";
const dryRun = process.argv.includes("--dry-run");

const NOTICE_FIELD = {
  type: "SINGLE_LINE_TEXT",
  code: FIELD_CODE,
  label: "通知見出し",
  noLabel: true,
  required: false,
  unique: false,
  defaultValue: "",
  maxLength: "255",
  minLength: "",
  expression:
    'IF(取引区分 = "BtoB",' +
    ' "工務店名:" & 工務店名 & " 担当者:" & 工務店担当者 & " 通話項目:" & 通話項目,' +
    ' "連絡者氏名:" & 連絡者氏名 & " 住所:" & 連絡者住所 & " 通話項目:" & 通話項目)',
  hideExpression: true,
};

const CALL_ITEM_FILTER =
  '通話項目 in ("アフター", "見積", "ハチ・樹木", "害虫", "その他", "施工（継続）依頼", "クレーム", "報告")';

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

function salesTargets(existing) {
  const first = existing?.notifications?.[0];
  if (first?.targets?.length) return first.targets;
  return [
    {
      entity: { type: "FIELD_ENTITY", code: "営業担当者" },
      includeSubs: false,
    },
  ];
}

async function main() {
  console.log(
    `=== 355 通知見出し更新 ${dryRun ? "(dry-run)" : ""} ===`,
  );

  const previewForm = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${TARGET_APP}`,
  );
  const existingField = previewForm.properties?.[FIELD_CODE];
  if (existingField) {
    console.log("既存フィールドあり:", existingField.type, existingField.label);
  } else {
    console.log("通知見出しフィールドを追加します");
  }

  if (!dryRun) {
    const method = existingField ? "PUT" : "POST";
    await api(method, "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: { [FIELD_CODE]: NOTICE_FIELD },
    });
    console.log(`${method} field OK`);
  }

  const currentSettings = await api(
    "GET",
    `/k/v1/preview/app/settings.json?app=${TARGET_APP}`,
  );
  console.log("現在の titleField:", JSON.stringify(currentSettings.titleField));

  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/settings.json", {
      app: TARGET_APP,
      titleField: {
        selectionMode: "MANUAL",
        code: FIELD_CODE,
      },
    });
    console.log("PUT titleField OK");
  }

  const currentNotice = await api(
    "GET",
    `/k/v1/preview/app/notifications/perRecord.json?app=${TARGET_APP}`,
  );
  console.log(
    "現在の perRecord:",
    JSON.stringify(currentNotice.notifications, null, 2),
  );

  const targets = salesTargets(currentNotice);
  const notifications = [
    {
      filterCond: `取引区分 in ("BtoB") and ${CALL_ITEM_FILTER}`,
      title: "",
      targets,
    },
    {
      filterCond: `取引区分 in ("BtoC") and ${CALL_ITEM_FILTER}`,
      title: "",
      targets,
    },
  ];

  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/notifications/perRecord.json", {
      app: TARGET_APP,
      notifications,
    });
    console.log("PUT perRecord OK");
    await deployAndWait(TARGET_APP);

    const publishedField = await api(
      "GET",
      `/k/v1/app/form/fields.json?app=${TARGET_APP}`,
    );
    const field = publishedField.properties?.[FIELD_CODE];
    const publishedSettings = await api(
      "GET",
      `/k/v1/app/settings.json?app=${TARGET_APP}`,
    );
    const publishedNotice = await api(
      "GET",
      `/k/v1/app/notifications/perRecord.json?app=${TARGET_APP}`,
    );

    console.log("--- 公開確認 ---");
    console.log(
      FIELD_CODE,
      field
        ? `${field.type} / expr=${Boolean(field.expression)} / hide=${field.hideExpression}`
        : "MISSING",
    );
    if (field?.expression) console.log("expression:", field.expression);
    console.log("titleField:", JSON.stringify(publishedSettings.titleField));
    console.log(
      "perRecord:",
      JSON.stringify(publishedNotice.notifications, null, 2),
    );
  } else {
    console.log("dry-run: 予定する perRecord");
    console.log(JSON.stringify(notifications, null, 2));
  }

  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
