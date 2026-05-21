#!/usr/bin/env node
/**
 * GAIA_LO04「原価コード」参照失敗の調査（REST GET のみ。POST/PUT なし）。
 *
 * Usage: node scripts/investigate-prod-lookup-genka47.mjs [lookupValue]
 *   既定の lookupValue は 47。
 *
 * .env.prod: KINTONE_BASE_URL / KINTONE_API_TOKEN_<商品APP> / KINTONE_API_TOKEN_<原価APP>
 *   未定義時はユーザー認証のみでも試します（トークン値はログに出しません）。
 */
import axios from "axios";
import dotenv from "dotenv";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");

const DEFAULT_LOOKUP_VALUE = "47";
const COLUMN_LABEL = "原価コード";

function loadParsedProd() {
  return dotenv.parse(readFileSync(path.join(repoRoot, ".env.prod"), "utf8"));

}

function normalizeBase(parsed) {

  const baseUrl = String(parsed.KINTONE_BASE_URL || "").replace(/\/+$/, "");

  const guestSpaceId = parsed.KINTONE_GUEST_SPACE_ID || "";

  return { baseUrl, guestSpaceId };

}

function apiPath(parsed, nameNoExt) {

  const gs = parsed.KINTONE_GUEST_SPACE_ID || "";

  if (gs) {

    return `/k/guest/${encodeURIComponent(gs)}/v1/${nameNoExt}.json`;

  }

  return `/k/v1/${nameNoExt}.json`;

}

function headersWithAppToken(parsed, appNum) {

  const key = `KINTONE_API_TOKEN_${appNum}`;

  const t = parsed[key]?.trim?.();

  const h = { Accept: "application/json" };

  if (t) {

    h["X-Cybozu-API-Token"] = t;

    return h;

  }

  return null;

}

function headersBasicOnly(parsed) {

  const u = parsed.KINTONE_USERNAME?.trim?.();

  const pw = parsed.KINTONE_PASSWORD?.trim?.();

  const h = { Accept: "application/json" };

  if (u && pw) {

    h["X-Cybozu-Authorization"] = Buffer.from(`${u}:${pw}`).toString("base64");

    return h;

  }

  return null;

}

function printSection(title) {

  console.log("\n" + "=".repeat(72));

  console.log(title);

  console.log("=".repeat(72));

}

async function getJson(url, headers, note) {

  try {

    const resp = await axios.get(url, { headers, validateStatus: () => true });

    console.log(`${note}: HTTP ${resp.status}`);

    if (resp.status >= 400) {

      console.log("(body)", JSON.stringify(resp.data, null, 2));

      return null;

    }

    return resp.data;

  } catch (e) {

    console.error(`${note}: 通信エラー`, e.message || String(e));

    return null;

  }

}

/** @returns {{ list: typeof array, subs: typeof array }} */
function inspectProductSubtablesAndGenkaCodes(props) {

  const subs = [];

  const rows = [];

  for (const [stCode, stMeta] of Object.entries(props || {})) {

    if (!stMeta || stMeta.type !== "SUBTABLE") {

      continue;

    }

    subs.push({ subtableCode: stCode, subtableLabel: stMeta.label || "" });

    const inner = stMeta.fields || {};

    for (const [fCode, fMeta] of Object.entries(inner)) {

      const lbl = String(fMeta?.label ?? "");

      if (lbl === COLUMN_LABEL || (fMeta.lookup && typeof fMeta.lookup === "object")) {

        rows.push({

          subtableCode: stCode,

          subtableLabel: stMeta.label || "",

          fieldCode: fCode,

          fieldLabel: lbl,

          type: fMeta.type,

          hasLookup: Boolean(fMeta.lookup),

          lookup: fMeta.lookup || null,

          /** 参照先が分かればここだけ抜いた JSON */
          lookupSummary:

            fMeta.lookup && typeof fMeta.lookup === "object"

              ? summarizeLookupSnippet(fMeta.lookup)

              : null,

        });

      }

    }

  }

  return { subs, rows };

}

function summarizeLookupSnippet(lookup) {

  const related = lookup.relatedApp || lookup.relatedApplication || {};

  return {

    relatedApp_keys: typeof related === "object" ? Object.keys(related) : [],

    relatedApp: related,

    fieldMappingsSample: lookup.fieldMappings ?? lookup.fieldMapping,

    lookupKeys: typeof lookup === "object" ? Object.keys(lookup) : [],

  };

}

/** 単一行テキストのクエリ用文字列値 */
function kintoneStringLiteral(value) {

  const esc = String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"');

  return `"${esc}"`;

}

async function fetchRecords(parsed, cf, headers, note, appId, queryParts) {

  const params = new URLSearchParams();

  params.set("app", String(appId));

  params.set("query", queryParts.queryLine);

  (queryParts.fields || []).forEach((f, i) => params.set(`fields[${i}]`, f));

  const url = `${cf.baseUrl}${apiPath(parsed, "records")}?${params}`;

  return getJson(url, headers, note);

}

function describeGenkaCodeField(costProps) {

  /** import は genka_code 前提だが prod にも適用できるよう順に検索する */

  if (costProps?.genka_code) {

    const m = costProps.genka_code;

    return {

      fieldCode: "genka_code",

      label: String(m.label || ""),

      type: m.type,

      lookup: m.lookup ?? null,

      unique: m.unique,

    };

  }

  const byLabel = Object.entries(costProps || {}).find(

    ([, m]) => m && String(m.label || "").trim() === COLUMN_LABEL,

  );

  if (byLabel) {

    const [fc, meta] = byLabel;

    return {

      fieldCode: fc,

      label: String(meta.label || ""),

      type: meta.type,

      lookup: meta.lookup ?? null,

      unique: meta.unique,

    };

  }

  return null;

}

async function main() {

  const valueArg = process.argv[2] ?? DEFAULT_LOOKUP_VALUE;

  const literal = kintoneStringLiteral(valueArg);

  const parsed = loadParsedProd();

  const cf = normalizeBase(parsed);

  if (!cf.baseUrl) {

    throw new Error("KINTONE_BASE_URL が未設定です");

  }

  const costApp =
    parsed.KINTONE_APP_ID_GENKA_MASTER?.trim?.() ||

    parsed.KINTONE_APP_ID_COST_MASTER?.trim?.() ||

    "212";

  const prodApp =
    parsed.KINTONE_APP_ID_PRODUCT_MASTER?.trim?.() ||

    parsed.KINTONE_APP_ID_SHOHIN_MASTER?.trim?.() ||

    "86";



  printSection("調査コンテキスト（秘密情報・トークンは表示しません）");

  console.log("BASE:", cf.baseUrl);

  console.log("原価 APP_ID (env優先)=", costApp);

  console.log("商品 APP_ID (env優先)=", prodApp);

  console.log("ルックアップ値 (CSVの原価コード相当)=", valueArg);

  const hdrProduct = headersWithAppToken(parsed, prodApp);

  const hdrCost = headersWithAppToken(parsed, costApp);

  const hdrPw = headersBasicOnly(parsed);

  console.log("商品側 API トークン定義済み?", Boolean(hdrProduct));

  console.log("原価側 API トークン定義済み?", Boolean(hdrCost));

  console.log(".env にユーザー認証がある?", Boolean(hdrPw));

  /** --- アプリ確認 --- */

  async function probeApp(which, aid, hdr, labelSuffix) {

    const q = `${cf.baseUrl}${apiPath(parsed, "app")}?id=${encodeURIComponent(aid)}`;

    await getJson(q, hdr, `${which}: app.json ${labelSuffix}`);

  }

  printSection("(0) アプリ名の確認 GET app.json");

  if (hdrProduct) {

    await probeApp("商品", prodApp, hdrProduct, "(商品トークン)");

  }

  if (hdrCost) {

    await probeApp("原価", costApp, hdrCost, "(原価トークン)");

  }

  if ((!hdrProduct || !hdrCost) && hdrPw) {

    if (!hdrProduct) {

      await probeApp("商品", prodApp, hdrPw, "(パスワード認証)");

    }

    if (!hdrCost) {

      await probeApp("原価", costApp, hdrPw, "(パスワード認証)");

    }

  }

  /** --- (3)(2の一部) --- */

  printSection("(3) 商品フォーム GET app/form/fields — サブテーブル内「原価コード」および lookup");

  const fieldsHdr = hdrProduct || hdrPw;

  if (!fieldsHdr) {

    console.log("ヘッダを組み立てられなかったためフィールド GET をスキップします。");

  } else {

    const uf = `${cf.baseUrl}${apiPath(parsed, "app/form/fields")}?app=${encodeURIComponent(prodApp)}`;

    const fj = await getJson(uf, fieldsHdr, "商品 fields");

    if (fj?.properties) {

      const { subs, rows } = inspectProductSubtablesAndGenkaCodes(fj.properties);

      console.log("(参考) SUBTABLE 一覧:");
      console.log(JSON.stringify(subs, null, 2));

      console.log("(対象になりうるフィールド ─ ラベル「原価コード」または lookup 付き)");

      console.log(JSON.stringify(rows, null, 2));

      console.log("(3-b) 「原価コード」フィールド RAW（REST の inner 応答すべて）");

      let rawDumpPrinted = false;

      for (const row of rows) {

        if (row.fieldLabel === COLUMN_LABEL && row.subtableCode) {


          const stField = fj.properties[row.subtableCode];

          const full = stField?.fields?.[row.fieldCode];

          if (full) {

            console.log(JSON.stringify(full, null, 2));

          } else {

            console.log("(inner メタ未取得: sub=", row.subtableCode, ", code=", row.fieldCode, ")");

          }


          rawDumpPrinted = true;

          break;


        }


      }


      if (!rawDumpPrinted) {

        console.log("(該当 inner が無かった)");

      }


    }


  }



  printSection("(2)+(原価側定義) 原価マスタフォーム GET app/form/fields — genka / ラベル原価コード");

  let costFieldMeta = null;

  const hdrCostFld = hdrCost || hdrPw;

  if (!hdrCostFld) {

    console.log("原価側GET用ヘッダなし→スキップ");

  } else {

    const u212 = `${cf.baseUrl}${apiPath(parsed, "app/form/fields")}?app=${encodeURIComponent(costApp)}`;

    const costFj = await getJson(u212, hdrCostFld, "原価 fields");

    if (costFj?.properties) {

      costFieldMeta = describeGenkaCodeField(costFj.properties);

      console.log("原価マスタ側「原価コード」抽出メタ情報:", JSON.stringify(costFieldMeta, null, 2));

    }

  }

  /** kintone クエリ: キーフィールドコードを fields API 結果から決める */

  const keyField =
    costFieldMeta?.fieldCode ||

    /** import と同様の既定 */

    "genka_code";

  const queryExact = `${keyField} = ${literal}`;

  /** --- (1)(4)(5) records --- */

  printSection("(1)(5) 原価マスタ レコード（原価トークン）で genka_code=値 の一致件数確認");

  if (hdrCost) {

    const r = await fetchRecords(

      parsed,

      cf,

      hdrCost,

      `原価 records (token_${costApp})`,

      costApp,

      {

        queryLine: `${queryExact} limit 100 offset 0`,

        fields: ["$id", keyField],

      },

    );

    const n = r?.records?.length ?? 0;

    console.log("ヒット件数:", n);

    if (r?.records?.length) {

      console.log("(先頭のみ)", JSON.stringify(r.records.slice(0, 3), null, 2));

    }

  } else {

    console.log(`KINTONE_API_TOKEN_${costApp} が無いのでスキップ`);

  }

  printSection("(4) 同一クエリを「商品側トークン」だけで原価アプリに読みにいけるか");

  if (hdrProduct) {

    const rProdView = await fetchRecords(

      parsed,

      cf,

      hdrProduct,

      `原価 records (token_${prodApp} のみ)`,

      costApp,

      {

        queryLine: `${queryExact} limit 10 offset 0`,

        fields: ["$id", keyField],

      },

    );

    if (rProdView) {

      console.log(`商品トークンで返却レコード件数 ${rProdView.records?.length ?? 0} (詳細ログはHTTP行参照)`);

    }

  } else if (!hdrProduct) {

    console.log(`KINTONE_API_TOKEN_${prodApp} が無いためスキップ`);

  }

  printSection("(補助) パスワード認証での同一クエリ（トークンの切り分け用）");

  if (hdrPw) {

    const rPw = await fetchRecords(parsed, cf, hdrPw, "原価 records (パスワード認証)", costApp, {

      queryLine: `${queryExact} limit 100 offset 0`,

      fields: ["$id", keyField],

    });

    console.log("(パスワード)ヒット件数:", rPw?.records?.length ?? 0);

    if (hdrProduct) {

      console.log("(比較) 先の商品トークンと件数やHTTPステータスを比べてください");

    }

  }

  /** LO04 メモ */

  printSection("GAIA_LO04 と照らした読み");

  console.log(

    "- 「参照先フィールドにない」= クエリ結果0件またはルックアップの関連キーフィールド別物・値の桁違い等",

  );

  console.log(

    "- 「閲覧権限がない」= 商品側トークンの GET records が 400 系になり、ユーザー認証や原価トークンでは通る",

  );

  console.log("- 詳細は上記 HTTP と fieldMappings／relatedApp を確認してください。\n");

}

main().catch((e) => {

  console.error(e);

  process.exit(1);

});
