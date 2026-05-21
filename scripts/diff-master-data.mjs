#!/usr/bin/env node
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { TextDecoder } from "node:util";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");

const diffDir = path.join(repoRoot, "master-data", "export", "diff");

const targets = [
  {
    name: "原価マスタ",
    keyCandidates: [
      { label: "原価コード", columns: ["原価コード"] },
      { label: "原価ID", columns: ["原価ID"] },
      { label: "商品名 + 条件 + 単位", columns: ["商品名", "条件", "単位"] },
    ],
    currentPath: path.join(repoRoot, "master-data", "current", "原価マスタ_current.csv"),
    nextPath: path.join(
      repoRoot,
      "master-data",
      "export",
      "原価マスタ_読込用_最低保証列追加_v2.csv",
    ),
    fallbackNextPaths: [
      path.join(repoRoot, "master-data", "export", "原価マスタ_読込用_最低保証列追加.csv"),
    ],
    outputPrefix: "原価マスタ",
  },
  {
    name: "商品マスタ",
    keyCandidates: [
      { label: "商品コード", columns: ["商品コード"] },
      { label: "商品ID", columns: ["商品ID"] },
      { label: "商品名 + 条件 + 単位", columns: ["商品名", "条件", "単位"] },
    ],
    currentPath: path.join(repoRoot, "master-data", "current", "商品マスタ_current.csv"),
    nextPath: path.join(
      repoRoot,
      "master-data",
      "export",
      "商品マスタ_読込用_原価コードlookup版_最低保証列追加_v2.csv",
    ),
    fallbackNextPaths: [
      path.join(
        repoRoot,
        "master-data",
        "export",
        "商品マスタ_読込用_原価コードlookup版_最低保証列追加.csv",
      ),
    ],
    outputPrefix: "商品マスタ",
  },
];

function displayPath(filePath) {
  return path.relative(repoRoot, filePath).split(path.sep).join("/");
}

function decodeCsv(buffer) {
  const candidates = ["utf-8", "shift_jis"];
  let best = null;

  for (const encoding of candidates) {
    try {
      const text = new TextDecoder(encoding).decode(buffer);
      const replacementCount = [...text].filter((char) => char === "\uFFFD").length;
      if (!best || replacementCount < best.replacementCount) {
        best = { text, replacementCount };
      }
    } catch {
      // TextDecoder may not support every encoding in every Node build.
    }
  }

  return (best?.text ?? buffer.toString("utf8")).replace(/^\uFEFF/, "");
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];

    if (inQuotes) {
      if (char === "\"") {
        if (text[i + 1] === "\"") {
          cell += "\"";
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
      continue;
    }

    if (char === "\"") {
      inQuotes = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\r" || char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      if (char === "\r" && text[i + 1] === "\n") {
        i += 1;
      }
    } else {
      cell += char;
    }
  }

  if (cell !== "" || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows;
}

function makeUniqueHeaders(rawHeaders, filePath) {
  const counts = new Map();
  const renamed = [];

  const headers = rawHeaders.map((header, index) => {
    const base = header.replace(/^\uFEFF/, "").trim() || `__empty_header_${index + 1}`;
    const count = (counts.get(base) ?? 0) + 1;
    counts.set(base, count);

    if (count === 1) {
      return base;
    }

    const uniqueName = `${base}__${count}`;
    renamed.push(`${base} -> ${uniqueName}`);
    return uniqueName;
  });

  if (renamed.length > 0) {
    console.warn(
      `${displayPath(filePath)}: 重複ヘッダーをユニーク化しました: ${renamed.join(", ")}`,
    );
  }

  return headers;
}

function readCsv(filePath) {
  const text = decodeCsv(readFileSync(filePath));
  const rows = parseCsvRows(text).filter((row) => row.some((cell) => cell !== ""));
  const headers = makeUniqueHeaders(rows.shift() ?? [], filePath);

  const records = rows.map((cells) => {
    const record = {};
    for (const [index, header] of headers.entries()) {
      record[header] = cells[index] ?? "";
    }
    return record;
  });

  return { headers, records };
}

function csvValue(value) {
  const text = String(value ?? "");
  if (/[",\r\n]/.test(text)) {
    return `"${text.replaceAll("\"", "\"\"")}"`;
  }
  return text;
}

function writeCsv(filePath, headers, records) {
  const lines = [
    headers.map(csvValue).join(","),
    ...records.map((record) => headers.map((header) => csvValue(record[header])).join(",")),
  ];
  writeFileSync(filePath, `\uFEFF${lines.join("\r\n")}\r\n`, "utf8");
}

function hasKeyColumns(csv, candidate) {
  return candidate.columns.every((column) => csv.headers.includes(column));
}

function ownKeyValue(record, candidate) {
  const parts = candidate.columns.map((column) => String(record[column] ?? "").trim());
  if (parts.every((part) => part === "")) {
    return "";
  }
  return parts.join(" | ");
}

function keyStats(records, candidate) {
  let missing = 0;
  let lastKey = "";
  const groupKeys = new Set();

  for (const record of records) {
    const value = ownKeyValue(record, candidate);
    if (value) {
      lastKey = value;
      groupKeys.add(value);
    } else if (lastKey) {
      groupKeys.add(lastKey);
    } else {
      missing += 1;
    }
  }

  return {
    total: records.length,
    missing,
    groupCount: groupKeys.size,
    usable: missing === 0,
  };
}

function selectKey(target, currentCsv, nextCsv) {
  const diagnostics = [];

  console.log(`${target.name}: 比較キー候補`);
  for (const candidate of target.keyCandidates) {
    const currentHasColumns = hasKeyColumns(currentCsv, candidate);
    const nextHasColumns = hasKeyColumns(nextCsv, candidate);
    console.log(
      `- ${candidate.label}: current ${currentHasColumns ? "あり" : "なし"} / export ${nextHasColumns ? "あり" : "なし"}`,
    );

    if (!currentHasColumns || !nextHasColumns) {
      diagnostics.push(`${candidate.label}: current/export の片側または両方に列がありません`);
      continue;
    }

    const currentStats = keyStats(currentCsv.records, candidate);
    const nextStats = keyStats(nextCsv.records, candidate);
    console.log(
      `  current キー数 ${currentStats.groupCount}件 / 未判定 ${currentStats.missing}件, export キー数 ${nextStats.groupCount}件 / 未判定 ${nextStats.missing}件`,
    );

    if (currentStats.usable && nextStats.usable) {
      console.log(`${target.name}: 使用する比較キー: ${candidate.label}`);
      return candidate;
    }

    diagnostics.push(
      [
        `${candidate.label}: キーとして使えません`,
        `current キー未判定 ${currentStats.missing}件`,
        `export キー未判定 ${nextStats.missing}件`,
      ].join(" / "),
    );
  }

  throw new Error(`${target.name} の比較キーを決定できません。\n- ${diagnostics.join("\n- ")}`);
}

function buildRecordGroups(records, candidate) {
  const groups = new Map();
  let lastKey = "";

  for (const record of records) {
    const value = ownKeyValue(record, candidate);
    const keyValue = value || lastKey;
    if (!keyValue) {
      continue;
    }
    lastKey = keyValue;
    if (!groups.has(keyValue)) {
      groups.set(keyValue, []);
    }
    groups.get(keyValue).push(record);
  }

  return groups;
}

function firstNonEmpty(records, columns) {
  for (const record of records) {
    for (const column of columns) {
      const value = String(record[column] ?? "").trim();
      if (value) {
        return value;
      }
    }
  }
  return "";
}

function buildGroupEntries(groups) {
  const entries = [];

  for (const [keyValue, records] of groups.entries()) {
    const context = {
      "商品名": firstNonEmpty(records, ["商品名"]),
      "原価名": firstNonEmpty(records, ["原価名"]),
      "条件": firstNonEmpty(records, ["条件"]),
      "単位": firstNonEmpty(records, ["単位"]),
    };

    records.forEach((record, index) => {
      entries.push({
        keyValue,
        rowIndex: index + 1,
        record,
        context,
      });
    });
  }

  return entries;
}

function detailValue(entry, columns) {
  for (const column of columns) {
    const recordValue = String(entry.record[column] ?? "").trim();
    if (recordValue) {
      return recordValue;
    }

    const contextValue = String(entry.context[column] ?? "").trim();
    if (contextValue) {
      return contextValue;
    }
  }
  return "";
}

function buildRowDetail(target, type, keyCandidate, entry) {
  return {
    "対象": target.name,
    "種別": type,
    "比較キー": keyCandidate.label,
    "キー値": entry.keyValue,
    "行番号": entry.rowIndex,
    "商品名": detailValue(entry, ["商品名"]),
    "原価名": detailValue(entry, ["原価名"]),
    "条件": detailValue(entry, ["条件"]),
    "単位": detailValue(entry, ["単位"]),
    "変更列": "",
    "件数": 1,
  };
}

function buildUpdatedSummaryDetails(target, keyCandidate, updatedColumnCounts) {
  return [...updatedColumnCounts.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "ja"))
    .map(([column, count]) => ({
      "対象": target.name,
      "種別": "updated",
      "比較キー": keyCandidate.label,
      "キー値": "",
      "行番号": "",
      "商品名": "",
      "原価名": "",
      "条件": "",
      "単位": "",
      "変更列": column,
      "件数": count,
    }));
}

function compareTarget(target) {
  const currentCsv = readCsv(target.currentPath);
  const nextCsv = readCsv(target.resolvedNextPath);
  const keyCandidate = selectKey(target, currentCsv, nextCsv);
  const currentGroups = buildRecordGroups(currentCsv.records, keyCandidate);
  const nextGroups = buildRecordGroups(nextCsv.records, keyCandidate);

  const addedEntries = buildGroupEntries(new Map([...nextGroups.entries()]
    .filter(([keyValue]) => !currentGroups.has(keyValue))
  ));
  const removedEntries = buildGroupEntries(new Map([...currentGroups.entries()]
    .filter(([keyValue]) => !nextGroups.has(keyValue))
  ));
  const added = addedEntries.map(({ record }) => record);
  const removed = removedEntries.map(({ record }) => record);

  const keyColumns = new Set(keyCandidate.columns);
  const compareColumns = [
    ...nextCsv.headers,
    ...currentCsv.headers.filter((header) => !nextCsv.headers.includes(header)),
  ].filter((header) => !keyColumns.has(header));

  const updated = [];
  const updatedKeys = new Set();
  const updatedColumnCounts = new Map();
  for (const [keyValue, nextRecords] of nextGroups.entries()) {
    const currentRecords = currentGroups.get(keyValue);
    if (!currentRecords) {
      continue;
    }

    const maxRows = Math.max(currentRecords.length, nextRecords.length);
    for (let rowIndex = 0; rowIndex < maxRows; rowIndex += 1) {
      const currentRecord = currentRecords[rowIndex] ?? {};
      const nextRecord = nextRecords[rowIndex] ?? {};

      for (const column of compareColumns) {
        const before = currentRecord[column] ?? "";
        const after = nextRecord[column] ?? "";
        if (before !== after) {
          updated.push({
            "比較キー": keyCandidate.label,
            "キー値": keyValue,
            "行番号": rowIndex + 1,
            "変更列": column,
            "変更前": before,
            "変更後": after,
          });
          updatedKeys.add(keyValue);
          updatedColumnCounts.set(column, (updatedColumnCounts.get(column) ?? 0) + 1);
        }
      }
    }
  }

  writeCsv(
    path.join(diffDir, `${target.outputPrefix}_added.csv`),
    nextCsv.headers,
    added,
  );
  writeCsv(
    path.join(diffDir, `${target.outputPrefix}_updated.csv`),
    ["比較キー", "キー値", "行番号", "変更列", "変更前", "変更後"],
    updated,
  );
  writeCsv(
    path.join(diffDir, `${target.outputPrefix}_removed.csv`),
    currentCsv.headers,
    removed,
  );

  const detailRows = [
    ...buildUpdatedSummaryDetails(target, keyCandidate, updatedColumnCounts),
    ...addedEntries.map((entry) => buildRowDetail(target, "added", keyCandidate, entry)),
    ...removedEntries.map((entry) => buildRowDetail(target, "removed", keyCandidate, entry)),
  ];

  return {
    summary: {
      "対象": target.name,
      "比較キー": keyCandidate.label,
      "current件数": currentCsv.records.length,
      "export件数": nextCsv.records.length,
      "追加件数": added.length,
      "更新レコード件数": updatedKeys.size,
      "更新セル件数": updated.length,
      "削除件数": removed.length,
      "currentファイル": displayPath(target.currentPath),
      "exportファイル": displayPath(target.resolvedNextPath),
    },
    detailRows,
  };
}

function resolveInputPath(target) {
  if (existsSync(target.nextPath)) {
    return target.nextPath;
  }
  for (const fallbackPath of target.fallbackNextPaths ?? []) {
    if (existsSync(fallbackPath)) {
      console.warn(
        `${target.name}: 指定のexport CSVが見つからないため代替ファイルを使います: ${displayPath(fallbackPath)}`,
      );
      return fallbackPath;
    }
  }
  return target.nextPath;
}

const missingFiles = [];
for (const target of targets) {
  target.resolvedNextPath = resolveInputPath(target);
  for (const filePath of [target.currentPath, target.resolvedNextPath]) {
    if (!existsSync(filePath)) {
      missingFiles.push(filePath);
    }
  }
}

if (missingFiles.length > 0) {
  console.error("差分チェックに必要なCSVが見つかりません。");
  for (const filePath of missingFiles) {
    console.error(`- ${displayPath(filePath)}`);
  }
  process.exit(1);
}

mkdirSync(diffDir, { recursive: true });
console.log(`差分出力先: ${displayPath(diffDir)}`);

const summary = [];
const summaryDetail = [];
for (const target of targets) {
  const { summary: result, detailRows } = compareTarget(target);
  summary.push(result);
  summaryDetail.push(...detailRows);
  console.log(
    `${target.name}: 追加 ${result["追加件数"]}件 / 更新 ${result["更新レコード件数"]}件 / 削除 ${result["削除件数"]}件`,
  );
}

writeCsv(
  path.join(diffDir, "diff_summary.csv"),
  [
    "対象",
    "比較キー",
    "current件数",
    "export件数",
    "追加件数",
    "更新レコード件数",
    "更新セル件数",
    "削除件数",
    "currentファイル",
    "exportファイル",
  ],
  summary,
);

writeCsv(
  path.join(diffDir, "diff_summary_detail.csv"),
  [
    "対象",
    "種別",
    "比較キー",
    "キー値",
    "行番号",
    "商品名",
    "原価名",
    "条件",
    "単位",
    "変更列",
    "件数",
  ],
  summaryDetail,
);

console.log("差分チェック完了");
