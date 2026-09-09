#!/usr/bin/env node
/**
 * 337/214 の list-modal を「ピンチズーム追加前」(328 系) に戻し、
 * 337 固有のフィールド定義と openKarte クエリだけ残す。
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const src328 = path.join(root, 'customize/apps/dev/328_カルテ_サドルテスト/src');
const src337 = path.join(root, 'customize/apps/dev/337_カルテ_サドルテスト2/src');
const src214 = path.join(root, 'customize/apps/prod/214_カルテ/src');

const current337 = fs.readFileSync(path.join(src337, 'pc-list-modal.js'), 'utf8');

const fieldsMatch = current337.match(
  /var CONSTRUCTION_REPORT_FIELDS = \[[\s\S]*?\n  \];/
);
if (!fieldsMatch) {
  throw new Error('CONSTRUCTION_REPORT_FIELDS not found in 337');
}

let base = fs.readFileSync(path.join(src328, 'pc-list-modal.js'), 'utf8');
base = base.replace(
  /var CONSTRUCTION_REPORT_FIELDS = \[[\s\S]*?\n  \];/,
  fieldsMatch[0]
);

base = base.replace(
  /window\.__karteListModalVersion = '[^']+';/,
  "window.__karteListModalVersion = 'karte-list-modal-open-from-351-2026-08-28-v26';"
);

const maybeOpenBlock = `
  function maybeOpenKarteFromQuery() {
    try {
      var params = new URLSearchParams(location.search);
      var recordId = params.get('openKarte');
      if (!recordId) return;
      if (window.__karteAutoOpened === recordId) return;
      window.__karteAutoOpened = recordId;
      params.delete('openKarte');
      var nextSearch = params.toString();
      history.replaceState(null, '', location.pathname + (nextSearch ? '?' + nextSearch : '') + location.hash);
      openKarteModalByRecordId(recordId);
    } catch (error) {
      console.warn('[karte-list-modal] openKarte query failed', error);
    }
  }
`;

if (!base.includes('function maybeOpenKarteFromQuery')) {
  base = base.replace(
    "kintone.events.on('app.record.index.show', function (event) {\n    latestIndexRecords = event.records || [];\n    return event;\n  });",
    "kintone.events.on('app.record.index.show', function (event) {\n    latestIndexRecords = event.records || [];\n    maybeOpenKarteFromQuery();\n    return event;\n  });"
  );
  base = base.replace(
    '  function getRecordId(record) {',
    maybeOpenBlock + '\n  function getRecordId(record) {'
  );
}

base = base.replace(
  "'建物詳細': 'constructionDetail',",
  "'建物詳細': 'constructionDetail',"
);

if (!base.includes('js-karte-image-zoom')) {
  base = base.replace(
    "event.target.closest('.js-estimate-link') ||",
    "event.target.closest('.js-estimate-link') ||\n      event.target.closest('.js-karte-image-zoom') ||\n      event.target.closest('.js-karte-stack-jump') ||\n      event.target.closest('.karte-image-lightbox') ||"
  );
}

fs.writeFileSync(path.join(src337, 'pc-list-modal.js'), base, 'utf8');
fs.copyFileSync(path.join(src328, 'pc-list-modal.css'), path.join(src337, 'pc-list-modal.css'));

console.log('restored 337 list-modal from 328 baseline');

// 337 -> 214
const replacements = [
  [/294/g, '97'],
  [/290/g, '123'],
  [/289/g, '141'],
  [/302/g, '89'],
  [/karte-list-modal-open-from-351-2026-08-28-v26/g, 'karte-list-modal-open-from-96-2026-08-28-v3'],
];

for (const file of ['pc-list-modal.js', 'pc-list-modal.css']) {
  let text = fs.readFileSync(path.join(src337, file), 'utf8');
  replacements.forEach(([re, to]) => {
    text = text.replace(re, to);
  });
  fs.writeFileSync(path.join(src214, file), text, 'utf8');
  console.log('wrote 214', file);
}

console.log('done');
