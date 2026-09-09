#!/usr/bin/env node
/**
 * 1アプリ（または複数）の customize manifest を順に prepare → apply する。
 *
 * 使い方:
 *   node scripts/deploy-customize.mjs --env=dev --app=294
 *   node scripts/deploy-customize.mjs --env=dev --app=294 --targets=main-only
 *   node scripts/deploy-customize.mjs --env=dev --apps=289,290,294 --targets=main-only,detail-only
 *   node scripts/deploy-customize.mjs --env=dev --app=294 --list
 *
 * --targets 省略時はそのアプリ manifests 内の *.replace.{env}.json をすべて対象にする。
 * 実行順は TARGET_ORDER に従い、未登録名は末尾でファイル名順。
 */
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const TARGET_ORDER = [
  "detail-only",
  "list-only",
  "list-modal",
  "main-only",
  "print-only",
];

function printHelp() {
  console.log(`Usage:
  node scripts/deploy-customize.mjs --env=<dev|prod> --app=<appId> [--targets=a,b]
  node scripts/deploy-customize.mjs --env=<dev|prod> --apps=<id,id,...> [--targets=a,b]
  node scripts/deploy-customize.mjs --env=<dev|prod> --app=<appId> --list

Options:
  --env       必須。dev または prod
  --app       単一アプリ ID（フォルダ名先頭の数字）
  --apps      複数アプリ ID（カンマ区切り）。deploy:all 用
  --targets   対象 target 名（カンマ区切り）。省略時は全 replace manifest
  --list      実行せず対象 manifest だけ表示
  --help      このヘルプ`);
}

function parseArgs(argv) {
  const out = {
    env: null,
    app: null,
    apps: null,
    targets: null,
    list: false,
    help: false,
  };

  for (const raw of argv) {
    if (raw === "--help" || raw === "-h") {
      out.help = true;
      continue;
    }
    if (raw === "--list") {
      out.list = true;
      continue;
    }
    if (!raw.startsWith("--")) {
      throw new Error(`不明な引数: ${raw}`);
    }
    const eq = raw.indexOf("=");
    if (eq === -1) {
      throw new Error(`値が必要です: ${raw}`);
    }
    const key = raw.slice(2, eq);
    const value = raw.slice(eq + 1);
    if (key === "env") out.env = value;
    else if (key === "app") out.app = value;
    else if (key === "apps") out.apps = value;
    else if (key === "targets") out.targets = value;
    else throw new Error(`不明なオプション: --${key}`);
  }

  return out;
}

function splitCsv(value) {
  if (!value) return [];
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function resolveAppDir(appsRoot, appId) {
  const prefix = `${appId}_`;
  const entries = fs.readdirSync(appsRoot, { withFileTypes: true });
  const dirs = entries
    .filter((e) => e.isDirectory() && e.name.startsWith(prefix))
    .map((e) => e.name);

  if (dirs.length === 0) {
    throw new Error(`アプリフォルダが見つかりません: ${appsRoot}${path.sep}${prefix}*`);
  }
  if (dirs.length > 1) {
    throw new Error(`アプリ ID ${appId} に複数フォルダがあります: ${dirs.join(", ")}`);
  }
  return dirs[0];
}

function targetFromManifestFile(fileName, env) {
  const suffix = `.replace.${env}.json`;
  if (!fileName.endsWith(suffix)) return null;
  return fileName.slice(0, -suffix.length);
}

function listManifests(appDirAbs, env, targetFilter) {
  const manifestsDir = path.join(appDirAbs, "manifests");
  if (!fs.existsSync(manifestsDir)) {
    throw new Error(`manifests がありません: ${manifestsDir}`);
  }

  const files = fs
    .readdirSync(manifestsDir)
    .filter((name) => targetFromManifestFile(name, env))
    .map((name) => ({
      fileName: name,
      target: targetFromManifestFile(name, env),
      absPath: path.join(manifestsDir, name),
    }));

  let selected = files;
  if (targetFilter.length > 0) {
    const want = new Set(targetFilter);
    selected = files.filter((f) => want.has(f.target));
    const found = new Set(selected.map((f) => f.target));
    const missing = targetFilter.filter((t) => !found.has(t));
    if (missing.length > 0) {
      throw new Error(
        `manifest が見つかりません (${path.basename(appDirAbs)}): ${missing.join(", ")}`
      );
    }
  }

  selected.sort((a, b) => {
    const ia = TARGET_ORDER.indexOf(a.target);
    const ib = TARGET_ORDER.indexOf(b.target);
    const ra = ia === -1 ? TARGET_ORDER.length : ia;
    const rb = ib === -1 ? TARGET_ORDER.length : ib;
    if (ra !== rb) return ra - rb;
    return a.target.localeCompare(b.target);
  });

  return selected;
}

function runNode(scriptRel, args) {
  return new Promise((resolve, reject) => {
    const scriptAbs = path.join(ROOT, scriptRel);
    const child = spawn(process.execPath, [scriptAbs, ...args], {
      cwd: ROOT,
      stdio: "inherit",
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${scriptRel} が終了コード ${code} で失敗しました`));
    });
  });
}

async function deployOneManifest(env, appDirName, manifestFileName) {
  const rel = path.join(appDirName, "manifests", manifestFileName).replace(/\\/g, "/");
  console.log(`\n=== prepare: ${rel} ===`);
  await runNode("scripts/prepare-customize-replacement.mjs", [env, rel]);
  console.log(`\n=== apply: ${rel} ===`);
  await runNode("scripts/apply-customize-replacement.mjs", [env, rel]);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  if (!args.env || (args.env !== "dev" && args.env !== "prod")) {
    printHelp();
    throw new Error("--env=dev または --env=prod が必要です");
  }

  const appIds = [
    ...splitCsv(args.app),
    ...splitCsv(args.apps),
  ];
  if (appIds.length === 0) {
    printHelp();
    throw new Error("--app または --apps が必要です");
  }

  const targetFilter = splitCsv(args.targets);
  const appsRoot = path.join(ROOT, "customize", "apps", args.env);

  if (!fs.existsSync(appsRoot)) {
    throw new Error(`apps ディレクトリがありません: ${appsRoot}`);
  }

  const plan = [];
  for (const appId of appIds) {
    const appDirName = resolveAppDir(appsRoot, appId);
    const appDirAbs = path.join(appsRoot, appDirName);
    const manifests = listManifests(appDirAbs, args.env, targetFilter);
    plan.push({ appId, appDirName, manifests });
  }

  console.log(`env=${args.env}`);
  for (const item of plan) {
    const names = item.manifests.map((m) => m.target).join(", ") || "(なし)";
    console.log(`app ${item.appId} (${item.appDirName}): ${names}`);
  }

  if (args.list) {
    return;
  }

  if (plan.every((p) => p.manifests.length === 0)) {
    throw new Error("対象 manifest がありません");
  }

  for (const item of plan) {
    for (const m of item.manifests) {
      await deployOneManifest(args.env, item.appDirName, m.fileName);
    }
  }

  console.log("\nすべて完了しました");
}

main().catch((err) => {
  console.error(err?.message || err);
  process.exit(1);
});
