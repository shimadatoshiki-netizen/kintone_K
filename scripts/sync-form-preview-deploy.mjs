#!/usr/bin/env node
/**
 * dev 側の apps/.../fields.json と layout.json を、指定アプリへプレビュー反映後デプロイする。
 *
 * 商品マスタ: apps/dev/303_商品マスタ → prod アプリ 86 のときだけ、ルックアップ先を 307→212 に書き換える。
 *
 * HTTP は export-all-apps と同様に axios（GET で Content-Type を付けない・params で app を渡す）。
 * KINTONE_BASE_URL は「ドメインまで」に正規化する（ブラウザの一覧 URL に /k/86 が付いたまま貼ると CB_IL02 になりやすい）。
 *
 * 使い方:
 *   node scripts/sync-form-preview-deploy.mjs prod 86 apps/dev/303_商品マスタ
 *   node scripts/sync-form-preview-deploy.mjs prod 86 apps/dev/303_商品マスタ --dry-run
 *
 * ゲストスペース内アプリの場合のみ:
 *   node scripts/sync-form-preview-deploy.mjs prod 86 apps/dev/303_商品マスタ --guest-space 12345
 */
import fs from "node:fs";
import path from "node:path";
import axios from "axios";

function parseArgs(argv) {
  const rest = [];
  const flags = { dryRun: false, guestSpace: null };
  for (let i = 2; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === "--dry-run") flags.dryRun = true;
    else if (a === "--guest-space" && argv[i + 1]) {
      flags.guestSpace = argv[i + 1];
      i += 1;
    } else rest.push(a);
  }
  return { env: rest[0], targetApp: rest[1], sourceDir: rest[2], ...flags };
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

/**
 * 「https://サブドメイン.cybozu.com」のみ許可する。
 * 「https://…/k/86」までコピーした値だとその後ろに `/k/v1/...` が二重になり IL02 の原因になる。
 */
function normalizeBaseUrl(raw) {
  const s = String(raw || "").trim();
  const m = s.match(/^(https?:\/\/[^/?#]+)/i);
  return m ? m[1].replace(/\/+$/, "") : s.replace(/\/+$/, "");
}

function resolveConfig(envName) {
  const cwd = process.cwd();
  loadEnvFile(path.join(cwd, `.env.${envName}`));
  loadEnvFile(path.join(cwd, `.env`));

  const rawBase = process.env.KINTONE_BASE_URL || "";
  const baseUrl = normalizeBaseUrl(rawBase);
  const username = (process.env.KINTONE_USERNAME || "").trim();
  const password = (process.env.KINTONE_PASSWORD || "").trim();

  if (!baseUrl || !/^https?:\/\//i.test(baseUrl)) {
    throw new Error(".env.<env> の KINTONE_BASE_URL が不正です（https://ドメイン から始まる必要があります）");
  }
  if (!username || !password) {
    throw new Error(".env.<env> に KINTONE_USERNAME / KINTONE_PASSWORD を設定してください。");
  }
  return { baseUrl, rawBaseUrl: rawBase, username, password };
}

function apiPrefix(basePath, guestSpace) {
  if (guestSpace) {
    const id = String(guestSpace).replace(/^\//, "").replace(/\/$/, "");
    return `${basePath}/guest/${id}/v1`;
  }
  return `${basePath}/v1`;
}

function createAxios(cfg, guestSpace) {
  const basePrefix = apiPrefix("/k", guestSpace);
  const cybozuAuth = Buffer.from(`${cfg.username}:${cfg.password}`, "utf8").toString("base64");
  return axios.create({
    baseURL: `${cfg.baseUrl}${basePrefix}`,
    headers: {
      "X-Cybozu-Authorization": cybozuAuth,
      "X-Requested-With": "XMLHttpRequest",
    },
  });
}

async function deployAndWait(client, app) {
  await client.post("/preview/app/deploy.json", {
    apps: [{ app: Number(app) }],
  });

  const maxTry = 40;
  for (let i = 0; i < maxTry; i += 1) {
    await new Promise((r) => setTimeout(r, 2000));
    const { data: status } = await client.get("/preview/app/deploy.json", {
      params: { apps: Number(app) },
    });
    const current = (status.apps || [])[0];
    if (current && current.status === "SUCCESS") return;
    if (current && current.status === "FAIL") {
      throw new Error(`deploy failed: ${JSON.stringify(current)}`);
    }
  }
  throw new Error("deploy timeout（プレビューが反映されなかった可能性）");
}

/**
 * dev の layout と本番マージ後の properties を照合し、プレビュー上にだけ残るコード用の ROW を末尾に追加する。
 * GAIA_FN11 「レイアウトを指定していません」対策。
 */
function collectCodesUsedInLayoutRows(layoutRows) {
  const codes = new Set();
  function addCode(c) {
    if (c) codes.add(c);
  }
  if (!Array.isArray(layoutRows)) return codes;
  for (const row of layoutRows) {
    if (!row || typeof row !== "object") continue;
    if (row.type === "ROW") {
      for (const f of row.fields || []) {
        addCode(f.code);
      }
    } else if (row.type === "SUBTABLE") {
      addCode(row.code);
      for (const f of row.fields || []) {
        addCode(f.code);
      }
    } else if (row.type === "GROUP") {
      addCode(row.code);
      for (const child of row.layout || []) {
        if (child.type === "ROW") {
          for (const f of child.fields || []) addCode(f.code);
        }
      }
    } else {
      addCode(row.code);
    }
  }
  return codes;
}

function layoutRowTypeForFieldProp(prop) {
  if (!prop || !prop.type) return "SINGLE_LINE_TEXT";
  const t = prop.type;
  const direct = new Set([
    "SINGLE_LINE_TEXT",
    "NUMBER",
    "DROP_DOWN",
    "RADIO_BUTTON",
    "MULTI_LINE_TEXT",
    "DATE",
    "DATETIME",
    "TIME",
    "CALC",
    "FILE",
    "RICH_TEXT",
    "CHECK_BOX",
    "LINK",
    "USER_SELECT",
    "ORGANIZATION_SELECT",
    "GROUP_SELECT",
    "RECORD_NUMBER",
    "CATEGORY",
    "STATUS",
    "CREATOR",
    "MODIFIER",
  ]);
  if (direct.has(t)) return t;
  if (t === "LOOKUP") return "SINGLE_LINE_TEXT";
  return "SINGLE_LINE_TEXT";
}

function buildPlaceholderRowForField(prop) {
  const layoutType = layoutRowTypeForFieldProp(prop);
  const code = prop.code;
  const base = {
    type: layoutType,
    code: code,
    size: { width: layoutType === "MULTI_LINE_TEXT" ? "315" : "193" },
  };
  if (layoutType === "MULTI_LINE_TEXT") base.size.innerHeight = "84";
  return {
    type: "ROW",
    fields: [base],
  };
}

/**
 * PUT field 後のプレビュー properties と dev layout を突き合わせ、画面上にだけ残っているコード用 ROW を足す。
 * @returns {{ layout: unknown[], addedCodes: string[] }}
 */
function augmentLayoutRowsForMergedForm(layoutRows, previewProperties) {
  const rowsOut = [...(layoutRows || [])];
  const placed = collectCodesUsedInLayoutRows(rowsOut);
  const topCodes = Object.keys(previewProperties || {}).sort(function (a, b) {
    return String(a).localeCompare(String(b), "ja");
  });

  const skipManualTypes = new Set(["GROUP", "REFERENCE_TABLE", "SUBTABLE"]);
  const skipBuiltinTypes = new Set([
    "RECORD_NUMBER",
    "CREATOR",
    "CREATED_TIME",
    "MODIFIER",
    "UPDATED_TIME",
    "STATUS",
    "STATUS_ASSIGNEE",
    "CATEGORY",
  ]);
  const addedCodes = [];
  const skippedBuiltinCodes = [];

  for (const code of topCodes) {
    if (placed.has(code)) continue;
    const prop = previewProperties[code];
    if (!prop) continue;
    if (skipBuiltinTypes.has(prop.type)) {
      skippedBuiltinCodes.push(code);
      continue;
    }
    if (skipManualTypes.has(prop.type)) {
      console.warn(
        `[layout] 自動では配置しないフィールド: ${code} (${prop.type}) — kintone 上で配置するか、不要ならフィールド削除`
      );
      continue;
    }
    rowsOut.push(buildPlaceholderRowForField(prop));
    placed.add(code);
    addedCodes.push(code);
  }

  if (skippedBuiltinCodes.length > 0) {
    console.log(
      `[layout] 組み込みフィールドのため末尾 ROW 追加をスキップ: ${skippedBuiltinCodes.join(", ")}`
    );
  }

  return { layout: rowsOut, addedCodes };
}

function remapLookupApps(obj, mappings) {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== "object") return obj;
  if (Array.isArray(obj)) {
    return obj.map((x) => remapLookupApps(x, mappings));
  }

  const out = { ...obj };
  const rel = out.relatedApp;
  if (rel && typeof rel === "object" && rel.app !== undefined && rel.app !== null) {
    const key = String(rel.app);
    if (Object.prototype.hasOwnProperty.call(mappings, key)) {
      out.relatedApp = { ...rel, app: String(mappings[key]) };
    }
  }

  for (const k of Object.keys(out)) {
    if (k === "relatedApp") continue;
    out[k] = remapLookupApps(out[k], mappings);
  }
  return out;
}

async function main() {
  const {
    env: envName,
    targetApp,
    sourceDir: sourceDirRaw,
    dryRun,
    guestSpace,
  } = parseArgs(process.argv);

  if (!envName || !targetApp || !sourceDirRaw) {
    console.error(
      "使い方: node scripts/sync-form-preview-deploy.mjs <env> <targetAppId> <sourceDir> [--dry-run] [--guest-space SPACE_ID]\n例: node scripts/sync-form-preview-deploy.mjs prod 86 apps/dev/303_商品マスタ"
    );
    process.exit(1);
  }

  const cfg = resolveConfig(envName);
  if (cfg.rawBaseUrl.trim() !== cfg.baseUrl) {
    console.warn(
      "[normalize] KINTONE_BASE_URL をドメインまでにしました:",
      `"${cfg.rawBaseUrl}" → "${cfg.baseUrl}"`
    );
  } else {
    console.log("[base-url]", cfg.baseUrl);
  }
  const client = createAxios(cfg, guestSpace);

  const sourceDir = path.isAbsolute(sourceDirRaw)
    ? sourceDirRaw
    : path.join(process.cwd(), sourceDirRaw);

  const fieldsPath = path.join(sourceDir, "fields.json");
  const layoutPath = path.join(sourceDir, "layout.json");

  if (!fs.existsSync(fieldsPath)) {
    throw new Error(`fields.json が見つかりません: ${fieldsPath}`);
  }
  if (!fs.existsSync(layoutPath)) {
    throw new Error(`layout.json が見つかりません: ${layoutPath}`);
  }

  let fieldsJson = JSON.parse(fs.readFileSync(fieldsPath, "utf8"));
  const layoutJson = JSON.parse(fs.readFileSync(layoutPath, "utf8"));

  const shouldRemapProdProduct =
    envName === "prod" &&
    String(targetApp) === "86" &&
    sourceDir.replace(/\\/g, "/").includes("303");

  if (shouldRemapProdProduct) {
    fieldsJson = {
      revision: fieldsJson.revision,
      properties: remapLookupApps(fieldsJson.properties || {}, { "307": "212" }),
    };
    console.log("[remap] ルックアップ relatedApp.app: 307 → 212（本番原価マスタ）");
  }

  const props = fieldsJson.properties || {};
  if (dryRun) {
    console.log(
      "[dry-run] source properties field count=",
      Object.keys(props).length,
      " layout rows=",
      (layoutJson.layout || []).length,
      guestSpace ? `(guest-space ${guestSpace})` : ""
    );
    return;
  }

  /** プレビュー上の現在フォーム（フィールドコード集合の比較に使う） */
  let previewForm;
  try {
    const { data } = await client.get("/preview/app/form/fields.json", {
      params: { app: targetApp },
    });
    previewForm = data;
    console.log("[revision] from preview form fields");
  } catch (e1) {
    console.warn(
      "[revision] preview GET failed, try published form:",
      e1.response?.data || e1.message || e1
    );
    const { data } = await client.get("/app/form/fields.json", {
      params: { app: targetApp },
    });
    previewForm = data;
    console.log("[revision] from published form fields (preview にまだ無い場合は次で失敗することがあります)");
  }

  const existingCodes = new Set(Object.keys(previewForm.properties || {}));
  /** PUT は主に「既存コードの更新」。未登録コードは POST で追加（GAIA_FC01 対策） */
  const toAdd = {};
  for (const code of Object.keys(props)) {
    if (!existingCodes.has(code)) {
      toAdd[code] = props[code];
    }
  }

  if (Object.keys(toAdd).length > 0) {
    console.log(
      "[fields] 本番プレビューに無いフィールドを POST で追加:",
      Object.keys(toAdd).join(", ")
    );
    await client.post("/preview/app/form/fields.json", {
      app: Number(targetApp),
      properties: toAdd,
    });
    console.log("→ POST add fields OK (preview)");

    const { data: afterAdd } = await client.get("/preview/app/form/fields.json", {
      params: { app: targetApp },
    });
    previewForm = afterAdd;
  }

  const formRevision = previewForm.revision;

  console.log(
    `sync form: env=${envName} targetApp=${targetApp} source=${sourceDir} formRevision=${formRevision}`
  );

  await client.put("/preview/app/form/fields.json", {
    app: Number(targetApp),
    revision: String(formRevision),
    properties: props,
  });
  console.log("→ PUT fields OK (preview)");

  const { data: formAfterPut } = await client.get("/preview/app/form/fields.json", {
    params: { app: targetApp },
  });
  const { layout: mergedLayout, addedCodes } = augmentLayoutRowsForMergedForm(
    layoutJson.layout || [],
    formAfterPut.properties || {}
  );
  if (addedCodes.length > 0) {
    console.log("[layout] dev に無いコードを末尾 ROW に追加（GAIA_FN11）:", addedCodes.join(", "));
  }

  await client.put("/preview/app/form/layout.json", {
    app: Number(targetApp),
    layout: mergedLayout,
  });
  console.log("→ PUT layout OK (preview)");

  await deployAndWait(client, targetApp);
  console.log(`→ deploy SUCCESS (Published app ${targetApp})`);
}

main().catch((err) => {
  console.error(err.response?.data ? JSON.stringify(err.response.data, null, 2) : err.message || err);
  process.exit(1);
});
