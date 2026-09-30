#!/usr/bin/env node
/**
 * 355（連絡帳- サドルテスト）のフィールド・レイアウト・通知を
 * 350（連絡帳）へ移植する。
 *
 * Usage:
 *   node scripts/port-355-fields-to-350.mjs
 *   node scripts/port-355-fields-to-350.mjs --dry-run
 */
import dotenv from "dotenv";

dotenv.config({ path: ".env.dev", quiet: true });

const SOURCE_APP = 355;
const TARGET_APP = 350;
const dryRun = process.argv.includes("--dry-run");

const SKIP_TYPES = new Set([
  "RECORD_NUMBER",
  "CREATOR",
  "CREATED_TIME",
  "MODIFIER",
  "UPDATED_TIME",
  "STATUS",
  "STATUS_ASSIGNEE",
  "CATEGORY",
]);

const PHONE_STATUS_CODE = "電話ステータス";
const LEGACY_DONE = "完了";
const NEW_DONE = "電話対応のみ（完了）";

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

async function deployAndWait(appId) {
  await api("POST", "/k/v1/preview/app/deploy.json", {
    apps: [{ app: appId }],
  });
  console.log("deploy 開始 app=", appId);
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

function cleanFieldForAdd(field) {
  const out = {
    type: field.type,
    code: field.code,
    label: field.label,
  };
  const copy = (...keys) => {
    for (const key of keys) {
      if (field[key] !== undefined) out[key] = field[key];
    }
  };
  copy("noLabel", "required");
  switch (field.type) {
    case "GROUP":
      copy("openGroup");
      break;
    case "RADIO_BUTTON":
    case "DROP_DOWN":
    case "CHECK_BOX":
    case "MULTI_SELECT":
      copy("options", "defaultValue", "align");
      break;
    case "SINGLE_LINE_TEXT":
      copy(
        "minLength",
        "maxLength",
        "expression",
        "hideExpression",
        "unique",
        "defaultValue",
        "lookup",
      );
      break;
    case "MULTI_LINE_TEXT":
    case "RICH_TEXT":
      copy("defaultValue");
      break;
    case "DATETIME":
    case "DATE":
    case "TIME":
      copy("unique", "defaultValue", "defaultNowValue");
      break;
    case "USER_SELECT":
    case "ORGANIZATION_SELECT":
    case "GROUP_SELECT":
      copy("entities", "defaultValue");
      break;
    case "NUMBER":
      copy(
        "minValue",
        "maxValue",
        "digit",
        "unique",
        "defaultValue",
        "displayScale",
        "unit",
        "unitPosition",
      );
      break;
    case "LINK":
      copy("protocol", "minLength", "maxLength", "unique", "defaultValue");
      break;
    case "CALC":
      copy(
        "expression",
        "hideExpression",
        "format",
        "displayScale",
        "unit",
        "unitPosition",
      );
      break;
    default:
      copy(
        "unique",
        "defaultValue",
        "options",
        "align",
        "entities",
        "openGroup",
        "expression",
        "hideExpression",
        "lookup",
      );
  }
  if (out.lookup?.relatedApp) {
    out.lookup = {
      ...out.lookup,
      relatedApp: { app: Number(out.lookup.relatedApp.app) },
    };
  }
  return out;
}

function withLegacyDone(phoneStatusField, targetField) {
  const options = { ...(phoneStatusField.options || {}) };
  const hasLegacy =
    targetField?.options && Object.prototype.hasOwnProperty.call(targetField.options, LEGACY_DONE);
  if (hasLegacy && !options[LEGACY_DONE]) {
    const indexes = Object.values(options).map((opt) => Number(opt.index));
    const nextIndex = String(Math.max(0, ...indexes) + 1);
    options[LEGACY_DONE] = { label: LEGACY_DONE, index: nextIndex };
  }
  return { ...phoneStatusField, options };
}

async function migrateDoneStatus() {
  const query = `${PHONE_STATUS_CODE} in ("${LEGACY_DONE}") limit 100`;
  const res = await api(
    "GET",
    `/k/v1/records.json?app=${TARGET_APP}&query=${encodeURIComponent(query)}&fields[0]=$id&fields[1]=${encodeURIComponent(PHONE_STATUS_CODE)}`,
  );
  const records = res.records || [];
  if (!records.length) {
    console.log(`${LEGACY_DONE} → ${NEW_DONE} の移行対象なし`);
    return;
  }
  console.log("移行対象:", records.length, "件");
  if (dryRun) return;
  await api("PUT", "/k/v1/records.json", {
    app: TARGET_APP,
    records: records.map((record) => ({
      id: record.$id.value,
      record: {
        [PHONE_STATUS_CODE]: { value: NEW_DONE },
      },
    })),
  });
  console.log("移行完了");
}

async function postOrPutField(existing, field) {
  const method = existing ? "PUT" : "POST";
  await api(method, "/k/v1/preview/app/form/fields.json", {
    app: TARGET_APP,
    properties: { [field.code]: field },
  });
  console.log(`${method} ${field.code} OK`);
}

async function addLookupField(existing, field) {
  if (existing) {
    await postOrPutField(existing, field);
    return;
  }
  try {
    await api("POST", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: { [field.code]: field },
    });
    console.log("POST", field.code, "OK (lookup)");
  } catch (error) {
    const message = String(error && error.message ? error.message : error);
    console.warn("lookup 付き POST 失敗。テキストで追加してから PUT します");
    console.warn(message);
    const plain = { ...field };
    delete plain.lookup;
    await api("POST", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: { [field.code]: plain },
    });
    console.log("POST", field.code, "OK (plain)");
    await api("PUT", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: { [field.code]: field },
    });
    console.log("PUT", field.code, "lookup OK");
  }
}

async function main() {
  console.log(`=== port 355 fields → 350 ${dryRun ? "(dry-run)" : ""} ===`);

  const sourceForm = await api(
    "GET",
    `/k/v1/app/form/fields.json?app=${SOURCE_APP}`,
  );
  const sourceLayout = await api(
    "GET",
    `/k/v1/app/form/layout.json?app=${SOURCE_APP}`,
  );
  const sourceSettings = await api(
    "GET",
    `/k/v1/app/settings.json?app=${SOURCE_APP}`,
  );
  const sourceNotice = await api(
    "GET",
    `/k/v1/app/notifications/perRecord.json?app=${SOURCE_APP}`,
  );
  const targetForm = await api(
    "GET",
    `/k/v1/preview/app/form/fields.json?app=${TARGET_APP}`,
  );

  const sourceProps = sourceForm.properties || {};
  const targetProps = targetForm.properties || {};

  const toAdd = {};
  for (const [code, field] of Object.entries(sourceProps)) {
    if (SKIP_TYPES.has(field.type)) continue;
    if (targetProps[code]) continue;
    toAdd[code] = cleanFieldForAdd(field);
  }

  console.log("\n--- 追加するフィールド ---");
  const addCodes = Object.keys(toAdd);
  if (!addCodes.length) console.log("(なし)");
  addCodes.forEach((code) => {
    const f = toAdd[code];
    console.log(`+ ${code}  ${f.type}  ${f.label}${f.lookup ? "  lookup" : ""}`);
  });

  const phoneStatus = cleanFieldForAdd(sourceProps[PHONE_STATUS_CODE]);
  const phoneStatusWithLegacy = withLegacyDone(
    phoneStatus,
    targetProps[PHONE_STATUS_CODE],
  );

  const labelUpdates = {};
  for (const code of ["現場ふりがな", "連絡者ふりがな"]) {
    const src = sourceProps[code];
    const dst = targetProps[code];
    if (src && dst && src.label !== dst.label) {
      labelUpdates[code] = {
        type: src.type,
        code: src.code,
        label: src.label,
      };
      console.log(`~ ${code} label ${JSON.stringify(dst.label)} → ${JSON.stringify(src.label)}`);
    }
  }

  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: { [PHONE_STATUS_CODE]: phoneStatusWithLegacy },
    });
    console.log("PUT 電話ステータス（完了残し） OK");

    for (const [code, field] of Object.entries(toAdd)) {
      if (field.lookup) {
        await addLookupField(targetProps[code], field);
      } else {
        await postOrPutField(targetProps[code], field);
      }
    }

    if (Object.keys(labelUpdates).length) {
      await api("PUT", "/k/v1/preview/app/form/fields.json", {
        app: TARGET_APP,
        properties: labelUpdates,
      });
      console.log("PUT furigana labels OK");
    }

    await api("PUT", "/k/v1/preview/app/form/layout.json", {
      app: TARGET_APP,
      layout: sourceLayout.layout || [],
    });
    console.log("PUT layout OK");

    if (sourceSettings.titleField) {
      await api("PUT", "/k/v1/preview/app/settings.json", {
        app: TARGET_APP,
        titleField: sourceSettings.titleField,
      });
      console.log("PUT titleField OK", JSON.stringify(sourceSettings.titleField));
    }

    await api("PUT", "/k/v1/preview/app/notifications/perRecord.json", {
      app: TARGET_APP,
      notifications: sourceNotice.notifications || [],
    });
    console.log("PUT perRecord notifications OK");

    await deployAndWait(TARGET_APP);
  }

  await migrateDoneStatus();

  if (!dryRun) {
    await api("PUT", "/k/v1/preview/app/form/fields.json", {
      app: TARGET_APP,
      properties: { [PHONE_STATUS_CODE]: phoneStatus },
    });
    console.log("PUT 電話ステータス（完了削除） OK");
    await deployAndWait(TARGET_APP);

    const published = await api(
      "GET",
      `/k/v1/app/form/fields.json?app=${TARGET_APP}`,
    );
    const layout = await api(
      "GET",
      `/k/v1/app/form/layout.json?app=${TARGET_APP}`,
    );
    const settings = await api(
      "GET",
      `/k/v1/app/settings.json?app=${TARGET_APP}`,
    );
    const notice = await api(
      "GET",
      `/k/v1/app/notifications/perRecord.json?app=${TARGET_APP}`,
    );

    console.log("\n--- 公開確認 ---");
    for (const code of [
      ...addCodes,
      PHONE_STATUS_CODE,
      "現場ふりがな",
      "連絡者ふりがな",
    ]) {
      const f = published.properties?.[code];
      if (!f) {
        console.log(code, "MISSING");
        continue;
      }
      const extra = [];
      if (f.options) extra.push(Object.keys(f.options).join("|"));
      if (f.lookup) extra.push("lookup=" + f.lookup.relatedApp?.app);
      if (f.expression) extra.push("expr");
      extra.push(f.label);
      console.log(code, f.type, extra.join(" / "));
    }
    console.log("titleField", JSON.stringify(settings.titleField));
    console.log("perRecord", (notice.notifications || []).length, "件");
    console.log("layout rows", (layout.layout || []).length);
  } else {
    console.log("\ndry-run: API 書き込みなし");
    console.log("titleField", JSON.stringify(sourceSettings.titleField));
    console.log(
      "perRecord",
      JSON.stringify(sourceNotice.notifications, null, 2),
    );
  }

  console.log("完了");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
