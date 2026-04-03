import fs from 'fs-extra';
import path from 'path';

const envArg = process.argv.find(arg => arg.startsWith('--env='));
const env = envArg ? envArg.split('=')[1] : 'dev';

const REPORTS_DIR = path.join('reports', env);
const INPUT_PATH = path.join(REPORTS_DIR, 'ai-light.tsv');
const OUTPUT_DIR = path.join(REPORTS_DIR, 'search-fields');

function safeName(name) {
  return String(name || '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .trim();
}

function escJs(value) {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'");
}

async function main() {
  console.log(`環境: ${env}`);

  if (!(await fs.pathExists(INPUT_PATH))) {
    throw new Error(`見つかりません: ${INPUT_PATH}`);
  }

  await fs.ensureDir(OUTPUT_DIR);

  const text = await fs.readFile(INPUT_PATH, 'utf8');
  const lines = text.split(/\r?\n/).filter(Boolean);

  if (lines.length <= 1) {
    throw new Error(`${INPUT_PATH} にデータがありません。`);
  }

  const header = lines[0].split('\t');
  const idx = {
    appId: header.indexOf('appId'),
    appName: header.indexOf('appName'),
    fieldCode: header.indexOf('fieldCode'),
    label: header.indexOf('label'),
    type: header.indexOf('type'),
    required: header.indexOf('required'),
    searchCandidate: header.indexOf('searchCandidate'),
    searchKind: header.indexOf('searchKind')
  };

  for (const [key, value] of Object.entries(idx)) {
    if (value === -1) {
      throw new Error(`ai-light.tsv のヘッダーに ${key} がありません。`);
    }
  }

  const byApp = new Map();

  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split('\t');

    const appId = cols[idx.appId] || '';
    const appName = cols[idx.appName] || '';
    const fieldCode = cols[idx.fieldCode] || '';
    const label = cols[idx.label] || '';
    const type = cols[idx.type] || '';
    const required = cols[idx.required] || '';
    const searchCandidate = cols[idx.searchCandidate] || '';
    const searchKind = cols[idx.searchKind] || '';

    if (!appId || !appName || !fieldCode) continue;
    if (searchCandidate !== '○') continue;

    if (!byApp.has(appId)) {
      byApp.set(appId, {
        appId,
        appName,
        rows: []
      });
    }

    byApp.get(appId).rows.push({
      fieldCode,
      label,
      type,
      required,
      searchKind
    });
  }

  const summaryRows = [[
    'env',
    'appId',
    'appName',
    'fieldCount',
    'outputFile'
  ]];

  for (const [, app] of byApp) {
    const uniqueRows = [];
    const seen = new Set();

    for (const row of app.rows) {
      if (seen.has(row.fieldCode)) continue;
      seen.add(row.fieldCode);
      uniqueRows.push(row);
    }

    const js = [
      `// env: ${env}`,
      `// appId: ${app.appId}`,
      `// appName: ${app.appName}`,
      '',
      'const SEARCH_FIELDS = [',
      ...uniqueRows.map(row => `  '${escJs(row.fieldCode)}',`),
      '];',
      '',
      'const SEARCH_FIELD_DETAILS = [',
      ...uniqueRows.map(row =>
        `  { code: '${escJs(row.fieldCode)}', label: '${escJs(row.label)}', type: '${escJs(row.type)}', kind: '${escJs(row.searchKind)}', required: '${escJs(row.required)}' },`
      ),
      '];',
      ''
    ].join('\n');

    const fileName = `${app.appId}_${safeName(app.appName)}_SEARCH_FIELDS.js`;
    const outPath = path.join(OUTPUT_DIR, fileName);

    await fs.writeFile(outPath, js, 'utf8');

    summaryRows.push([
      env,
      app.appId,
      app.appName,
      String(uniqueRows.length),
      fileName
    ]);
  }

  const summaryTsv = summaryRows.map(row => row.join('\t')).join('\n');
  await fs.writeFile(path.join(OUTPUT_DIR, 'search-fields-summary.tsv'), summaryTsv, 'utf8');

  console.log(`出力しました: ${OUTPUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});