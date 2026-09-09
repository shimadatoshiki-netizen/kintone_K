#!/usr/bin/env node
/**
 * 337 カルテ UI を prod 214 にコピーし、prod アプリIDへ置換する。
 */
import fs from "fs";
import path from "path";

const SRC = "customize/apps/dev/337_カルテ_サドルテスト2/src";
const DEST = "customize/apps/prod/214_カルテ/src";

const files = [
  "pc-detail.js",
  "pc-detail.css",
  "pc-list-modal.js",
  "pc-list-modal.css",
  "pc-list.js",
];

const replacements = [
  [/294/g, "97"],
  [/290/g, "123"],
  [/289/g, "141"],
  [/302/g, "89"],
  [/karte-detail-port-336-ui-2026-08-06-v1/g, "karte-detail-prod214-from337-2026-08-07-v1"],
  [/karte-list-modal-pinch-zoom-mobile-2026-08-28-v35/g, "karte-list-modal-pinch-zoom-mobile-prod214-2026-08-28-v4"],
  [/karte-list-modal-pinch-zoom-mobile-2026-08-28-v34/g, "karte-list-modal-pinch-zoom-mobile-prod214-2026-08-28-v4"],
  [/karte-list-modal-open-from-351-2026-08-28-v26/g, "karte-list-modal-pinch-zoom-mobile-prod214-2026-08-28-v1"],
  [/karte-list-modal-layout-sync-2026-08-28-v28/g, "karte-list-modal-pinch-zoom-mobile-prod214-2026-08-28-v1"],
];

for (const file of files) {
  const srcPath = path.join(SRC, file);
  const destPath = path.join(DEST, file);
  let text = fs.readFileSync(srcPath, "utf8");
  replacements.forEach(([re, to]) => {
    text = text.replace(re, to);
  });
  // 誤置換防止: コメント等で残る dev 表記を軽く補正
  text = text.replace(/工事報告294/g, "工事報告97");
  text = text.replace(/点検・アフター290/g, "点検・アフター123");
  text = text.replace(/見積289/g, "見積141");
  text = text.replace(/担当者マスタから/g, "担当者マスタ(89)から");
  fs.writeFileSync(destPath, text, "utf8");
  console.log("wrote", destPath, "bytes=", text.length);
}

console.log("done");
