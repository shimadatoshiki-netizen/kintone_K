#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");

const productCsv = path.join(repoRoot, "master-data", "raw", "商品原本.csv");
const costCsv = path.join(repoRoot, "master-data", "raw", "原価原本.csv");
const converterScript = path.join(
  repoRoot,
  "master-data",
  "scripts",
  "convert_master_csv_v2.py",
);
const outputDir = path.join(repoRoot, "master-data", "export");

function displayPath(filePath) {
  return path.relative(repoRoot, filePath).split(path.sep).join("/");
}

function pad2(value) {
  return String(value).padStart(2, "0");
}

function formatArchiveTimestamp(date) {
  return [
    `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`,
    `${pad2(date.getHours())}${pad2(date.getMinutes())}${pad2(date.getSeconds())}`,
  ].join("_");
}

function archiveCurrentMasterData() {
  const rawDir = path.join(repoRoot, "master-data", "raw");
  const archiveDir = path.join(
    repoRoot,
    "master-data",
    "archive",
    formatArchiveTimestamp(new Date()),
  );

  mkdirSync(archiveDir, { recursive: true });
  console.log(`archive 作成先: ${displayPath(archiveDir)}`);

  cpSync(rawDir, path.join(archiveDir, "raw"), { recursive: true });
  console.log("raw archive 完了");

  if (existsSync(outputDir)) {
    cpSync(outputDir, path.join(archiveDir, "export"), { recursive: true });
    console.log("export archive 完了");
  } else {
    console.log("export archive スキップ: master-data/export が存在しません");
  }
}

const requiredFiles = [
  { label: "商品原本", filePath: productCsv },
  { label: "原価原本", filePath: costCsv },
  { label: "変換スクリプト", filePath: converterScript },
];

const missingFiles = requiredFiles.filter(({ filePath }) => !existsSync(filePath));

if (missingFiles.length > 0) {
  console.error("必要なファイルが見つかりません。");
  for (const { label, filePath } of missingFiles) {
    console.error(`- ${label}: ${displayPath(filePath)}`);
  }
  process.exit(1);
}

archiveCurrentMasterData();

console.log(`商品原本: ${displayPath(productCsv)}`);
console.log(`原価原本: ${displayPath(costCsv)}`);
console.log(`出力先: ${displayPath(outputDir)}`);
console.log("実行開始");

const result = spawnSync(
  "py",
  [
    "-3",
    converterScript,
    "--product",
    productCsv,
    "--cost",
    costCsv,
    "--out-dir",
    outputDir,
  ],
  {
    cwd: repoRoot,
    stdio: "inherit",
    windowsHide: true,
  },
);

if (result.error) {
  console.error(`Pythonスクリプトの起動に失敗しました: ${result.error.message}`);
  process.exit(1);
}

const exitCode = result.status ?? 1;
if (exitCode !== 0) {
  process.exit(exitCode);
}

console.log("実行完了");
