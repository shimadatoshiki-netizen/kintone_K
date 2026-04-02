import fs from 'fs-extra';
import path from 'path';

const REPORTS_DIR = 'reports';
const OUTPUT_DIR = path.join('reports', 'search-fields');

function safeName(name) {
  return String(name || '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .trim();
}

async function main() {
  const inputPath = path.join(REPORTS_DIR, 'ai-light.tsv');

  if (!(await fs.pathExists(inputPath))) {
    throw new Error(`見つかりません: ${inputPath}`);
  }

  await fs.ensureDir(OUTPUT_DIR);

  const text = await fs.readFile(inputPath, 'utf8');
  const lines = text.split(/\r?\n/).filter(Boolean);

  if (lines.length <= 1) {
    throw new Error('ai-light.tsv にデータがありません。');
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

    if (!appId || !fieldCode) continue;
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
    'appId',
    'appName',
    'fieldCount',
    'file'
  ]];

  for (const [, app] of byApp) {
    const uniqueCodes = [...new Set(app.rows.map(r => r.fieldCode))];

    const js = [
      `// appId: ${app.appId}`,
      `// appName: ${app.appName}`,
      '',
      'const SEARCH_FIELDS = [',
      ...uniqueCodes.map(code => `  '${code}',`),
      '];',
      '',
      'const SEARCH_FIELD_DETAILS = [',
      ...app.rows.map(r =>
        `  { code: '${r.fieldCode}', label: '${String(r.label).replace(/'/g, "\\'")}', type: '${r.type}', kind: '${r.searchKind}' },`
      ),
      '];',
      ''
    ].join('\n');

    const fileName = `${app.appId}_${safeName(app.appName)}_SEARCH_FIELDS.js`;
    const outPath = path.join(OUTPUT_DIR, fileName);

    await fs.writeFile(outPath, js, 'utf8');

    summaryRows.push([
      app.appId,
      app.appName,
      String(uniqueCodes.length),
      fileName
    ]);
  }

  const summaryTsv = summaryRows.map(row => row.join('\t')).join('\n');
  await fs.writeFile(path.join(OUTPUT_DIR, 'search-fields-summary.tsv'), summaryTsv, 'utf8');

  console.log(`出力完了: ${OUTPUT_DIR}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});