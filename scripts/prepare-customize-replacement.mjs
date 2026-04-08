import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.KINTONE_BASE_URL;
const USERNAME = process.env.KINTONE_USERNAME;
const PASSWORD = process.env.KINTONE_PASSWORD;

if (!BASE_URL || !USERNAME || !PASSWORD) {
  console.error("環境変数が不足しています。");
  console.error("KINTONE_BASE_URL, KINTONE_USERNAME, KINTONE_PASSWORD を設定してください。");
  process.exit(1);
}

// 使う manifest を引数で受ける
// 例:
// node scripts/prepare-customize-replacement.mjs manifests/print-only.replace.dev.json
// node scripts/prepare-customize-replacement.mjs manifests/detail-only.replace.dev.json
const MANIFEST_ARG = process.argv[2];

if (!MANIFEST_ARG) {
  console.error("manifest のパスを指定してください。");
  console.error("例: node scripts/prepare-customize-replacement.mjs manifests/detail-only.replace.dev.json");
  process.exit(1);
}

const ROOT = process.cwd();
const APP_DIR = path.join(ROOT, "customize", "apps", "dev", "289_見積り");
const MANIFEST_PATH = path.join(APP_DIR, MANIFEST_ARG);

function authHeader() {
  return Buffer.from(`${USERNAME}:${PASSWORD}`).toString("base64");
}

async function getPreviewCustomize(appId) {
  const res = await fetch(`${BASE_URL}/k/v1/preview/app/customize.json?app=${appId}`, {
    method: "GET",
    headers: {
      "X-Cybozu-Authorization": authHeader()
    }
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`現在の customize 取得失敗\n${res.status} ${text}`);
  }

  return await res.json();
}

async function uploadFile(filePath) {
  const fileName = path.basename(filePath);
  const fileBuffer = fs.readFileSync(filePath);

  const form = new FormData();
  const blob = new Blob([fileBuffer]);
  form.append("file", blob, fileName);

  const res = await fetch(`${BASE_URL}/k/v1/file.json`, {
    method: "POST",
    headers: {
      "X-Cybozu-Authorization": authHeader()
    },
    body: form
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`ファイルアップロード失敗: ${fileName}\n${res.status} ${text}`);
  }

  const json = await res.json();
  return json.fileKey;
}

function normalizeArray(v) {
  return Array.isArray(v) ? v : [];
}

function getFileName(item) {
  return item?.name || item?.file?.name || "";
}

function removeByNames(items, namesToRemove) {
  const removeSet = new Set(normalizeArray(namesToRemove));
  return normalizeArray(items).filter((item) => !removeSet.has(getFileName(item)));
}

// addDesktopJsFromSrc / addDesktopCssFromSrc に指定されたファイル名と
// 同名の既存ファイルを先に除外する
function removeByAddedFileNames(items, relPaths) {
  const addedNames = new Set(
    normalizeArray(relPaths).map((relPath) => path.basename(relPath))
  );
  return normalizeArray(items).filter((item) => !addedNames.has(getFileName(item)));
}

async function buildFileEntries(appDir, relPaths) {
  const entries = [];

  for (const relPath of normalizeArray(relPaths)) {
    const absPath = path.join(appDir, relPath);
    if (!fs.existsSync(absPath)) {
      throw new Error(`追加対象ファイルが見つかりません: ${absPath}`);
    }

    console.log(`Uploading: ${absPath}`);
    const fileKey = await uploadFile(absPath);
    const name = path.basename(absPath);
    console.log(`${name} fileKey: ${fileKey}`);

    entries.push({
      type: "FILE",
      name,
      file: {
        fileKey
      }
    });
  }

  return entries;
}

function buildOutputPath(appDir, target) {
  const safeTarget = target || "customize";
  return path.join(appDir, `customize.after-${safeTarget}.resolved.json`);
}

async function main() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    throw new Error(`manifest が見つかりません: ${MANIFEST_PATH}`);
  }

  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
  const appId = manifest.appId;

  if (!appId) {
    throw new Error("manifest に appId がありません。");
  }

  const current = await getPreviewCustomize(appId);

  const currentDesktopJs = normalizeArray(current.desktop?.js);
  const currentDesktopCss = normalizeArray(current.desktop?.css);
  const currentMobileJs = normalizeArray(current.mobile?.js);
  const currentMobileCss = normalizeArray(current.mobile?.css);

  let filteredDesktopJs = removeByNames(
    currentDesktopJs,
    manifest.removeDesktopJsByName
  );

  let filteredDesktopCss = removeByNames(
    currentDesktopCss,
    manifest.removeDesktopCssByName
  );

  // 同名の統合済みファイルが既にある場合も除去
  filteredDesktopJs = removeByAddedFileNames(
    filteredDesktopJs,
    manifest.addDesktopJsFromSrc
  );

  filteredDesktopCss = removeByAddedFileNames(
    filteredDesktopCss,
    manifest.addDesktopCssFromSrc
  );

  const newDesktopJs = await buildFileEntries(APP_DIR, manifest.addDesktopJsFromSrc);
  const newDesktopCss = await buildFileEntries(APP_DIR, manifest.addDesktopCssFromSrc);

  const resolved = {
    app: appId,
    scope: current.scope || "ALL",
    desktop: {
      js: [...filteredDesktopJs, ...newDesktopJs],
      css: [...filteredDesktopCss, ...newDesktopCss]
    },
    mobile: {
      js: currentMobileJs,
      css: currentMobileCss
    }
  };

  const outputPath = buildOutputPath(APP_DIR, manifest.target);
  fs.writeFileSync(outputPath, JSON.stringify(resolved, null, 2), "utf8");

  console.log(`Resolved JSON written: ${outputPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});