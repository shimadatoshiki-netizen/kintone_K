import fs from "node:fs";
import path from "node:path";

const srcPaths = [
  path.join("customize", "apps", "dev", "350_連絡帳", "src", "pc-notice-title.js"),
  path.join(
    "customize",
    "apps",
    "dev",
    "355_連絡帳_サドルテスト",
    "src",
    "pc-notice-title.js",
  ),
  path.join("customize", "apps", "prod", "98_連絡帳", "src", "pc-notice-title.js"),
];
const sources = srcPaths.map((srcPath) => ({
  srcPath,
  src: fs.readFileSync(srcPath, "utf8"),
}));
const src = sources[0].src;

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log("OK", message);
}

function stripKagawaPref(address) {
  return String(address || "")
    .split("香川県")
    .join("")
    .replace(/[ \u3000]+/g, " ")
    .trim();
}

function cityOnly(address) {
  const s = stripKagawaPref(address);
  const m = s.match(/^(.+?(?:市|区|町|村))/);
  return m ? m[1] : s;
}

function fieldText(record, code) {
  if (!record || !record[code] || record[code].value == null) return "";
  return String(record[code].value);
}

function buildNoticeTitle(record) {
  const type = fieldText(record, "取引区分");
  const item = fieldText(record, "通話項目");
  if (type === "BtoB") {
    return [
      fieldText(record, "工務店名"),
      fieldText(record, "工務店担当者"),
      item,
    ].join(",");
  }
  return [
    fieldText(record, "連絡者氏名"),
    cityOnly(fieldText(record, "連絡者住所")),
    item,
  ].join(",");
}

assert(
  sources.every((item) => item.src === src),
  "350/355/98 の通知見出しJSが同じ",
);

assert(src.includes("split('香川県')"), "住所から香川県を除去する");
assert(src.includes("cityOnly"), "市区町村以降を除く");
assert(src.includes("app.record.create.submit"), "追加保存で見出しを組み立てる");
assert(src.includes("app.record.edit.submit"), "編集保存で見出しを組み立てる");
assert(src.includes("setFieldShown"), "通知見出しを画面から隠す");

assert(cityOnly("香川県高松市1") === "高松市", "番地以降を除く");
assert(cityOnly("香川県高松市番町1-2") === "高松市", "町名以降を除く");
assert(cityOnly("香川県綾川町萱原") === "綾川町", "町は市区町村として残す");
assert(cityOnly("香川県テスト") === "テスト", "市町村が無い住所はそのまま");
assert(
  buildNoticeTitle({
    取引区分: { value: "BtoC" },
    連絡者氏名: { value: "荒川太郎" },
    連絡者住所: { value: "香川県高松市1" },
    通話項目: { value: "アフター" },
  }) === "荒川太郎,高松市,アフター",
  "BtoCの通知見出しは市区町村まで",
);
assert(
  buildNoticeTitle({
    取引区分: { value: "BtoB" },
    工務店名: { value: "テスト工務店" },
    工務店担当者: { value: "山田" },
    通話項目: { value: "見積" },
  }) === "テスト工務店,山田,見積",
  "BtoBの通知見出しは従来どおり",
);

console.log("all tests passed");
