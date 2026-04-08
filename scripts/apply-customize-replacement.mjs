import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

const ROOT = process.cwd();

// node scripts/apply-customize-replacement.mjs dev main-only-replace
const ENV_NAME = process.argv[2] || "dev";
const TARGET_ARG = process.argv[3];

if (!TARGET_ARG) {
  console.error("target を指定してください。");
  console.error("例: node scripts/apply-customize-replacement.mjs dev main-only-replace");
  process.exit(1);
}

dotenv.config({ path: path.join(ROOT, `.env.${ENV_NAME}`) });

const BASE_URL = process.env.KINTONE_BASE_URL;
const USERNAME = process.env.KINTONE_USERNAME;
const PASSWORD = process.env.KINTONE_PASSWORD;

if (!BASE_URL || !USERNAME || !PASSWORD) {
  console.error("環境変数が不足しています。");
  console.error("KINTONE_BASE_URL, KINTONE_USERNAME, KINTONE_PASSWORD を設定してください。");
  process.exit(1);
}

const APP_DIR = path.join(ROOT, "customize", "apps", "dev", "289_見積り");
const CUSTOMIZE_JSON_PATH = path.join(
  APP_DIR,
  `customize.after-${TARGET_ARG}.resolved.json`
);

function authHeaders(extra = {}) {
  return {
    "X-Cybozu-Authorization": Buffer.from(`${USERNAME}:${PASSWORD}`).toString("base64"),
    ...extra
  };
}

async function putPreviewCustomize(body) {
  const res = await fetch(`${BASE_URL}/k/v1/preview/app/customize.json`, {
    method: "PUT",
    headers: authHeaders({
      "Content-Type": "application/json"
    }),
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`preview customize 更新失敗\n${res.status} ${text}`);
  }

  return await res.json();
}

async function deployApp(app, revision = -1) {
  const res = await fetch(`${BASE_URL}/k/v1/preview/app/deploy.json`, {
    method: "POST",
    headers: authHeaders({
      "Content-Type": "application/json"
    }),
    body: JSON.stringify({
      apps: [{ app, revision }]
    })
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`deploy 失敗\n${res.status} ${text}`);
  }
}

async function getDeployStatus(app) {
  const url = new URL(`${BASE_URL}/k/v1/preview/app/deploy.json`);
  url.searchParams.set("apps[0]", String(app));

  const res = await fetch(url, {
    method: "GET",
    headers: authHeaders()
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`deploy status 取得失敗\n${res.status} ${text}`);
  }

  return await res.json();
}

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  if (!fs.existsSync(CUSTOMIZE_JSON_PATH)) {
    throw new Error(`ファイルが見つかりません: ${CUSTOMIZE_JSON_PATH}`);
  }

  const customizeBody = JSON.parse(fs.readFileSync(CUSTOMIZE_JSON_PATH, "utf8"));

  if (!customizeBody.app) {
    customizeBody.app = 289;
  }

  if (!customizeBody.scope) {
    customizeBody.scope = "ALL";
  }

  const app = customizeBody.app;

  console.log("preview customize 更新開始");
  const putResult = await putPreviewCustomize(customizeBody);
  console.log("preview customize 更新完了 revision:", putResult.revision);

  console.log("deploy 開始");
  await deployApp(app, putResult.revision);
  console.log("deploy 実行済み。反映待ち...");

  for (let i = 0; i < 30; i++) {
    await sleep(2000);
    const status = await getDeployStatus(app);
    const appStatus = status.apps?.[0];

    console.log("status:", appStatus?.status);

    if (appStatus?.status === "SUCCESS") {
      console.log("deploy 完了");
      return;
    }

    if (appStatus?.status === "FAIL") {
      throw new Error("deploy が FAIL になりました。");
    }
  }

  console.log("deploy 状況確認タイムアウト。kintone管理画面でも確認してください。");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});