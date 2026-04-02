import fs from 'fs-extra';
import path from 'path';

const APPS_DIR = 'apps';
const REPORTS_DIR = 'reports';

const SEARCHABLE_TYPES = new Set([
  'SINGLE_LINE_TEXT',
  'MULTI_LINE_TEXT',
  'RICH_TEXT',
  'NUMBER',
  'LINK',
  'DATE',
  'DATETIME',
  'TIME',
  'DROP_DOWN',
  'RADIO_BUTTON',
  'CHECK_BOX',
  'MULTI_SELECT',
  'USER_SELECT',
  'ORGANIZATION_SELECT',
  'GROUP_SELECT',
  'STATUS',
  'CREATOR',
  'MODIFIER',
  'CREATED_TIME',
  'UPDATED_TIME',
  'RECORD_NUMBER'
]);

function esc(value) {
  return String(value ?? '').replace(/\t/g, ' ').replace(/\r?\n/g, ' ');
}

async function main() {
  await fs.ensureDir(REPORTS_DIR);

  const dirs = await fs.readdir(APPS_DIR);
  const rows = [[
    'appId',
    'appName',
    'fieldCode',
    'label',
    'type',
    'required',
    'searchCandidate',
    'searchKind'
  ]];

  for (const dir of dirs) {
    const fullDir = path.join(APPS_DIR, dir);
    const stat = await fs.stat(fullDir);
    if (!stat.isDirectory()) continue;

    const appPath = path.join(fullDir, 'app.json');
    const fieldsPath = path.join(fullDir, 'fields.json');

    if (!(await fs.pathExists(appPath)) || !(await fs.pathExists(fieldsPath))) {
      continue;
    }

    const app = await fs.readJson(appPath);
    const fields = await fs.readJson(fieldsPath);
    const properties = fields.properties || {};

    for (const [code, f] of Object.entries(properties)) {
      const searchCandidate = SEARCHABLE_TYPES.has(f.type) ? '○' : '';
      let searchKind = '';

      if (['USER_SELECT', 'ORGANIZATION_SELECT', 'GROUP_SELECT', 'CREATOR', 'MODIFIER'].includes(f.type)) {
        searchKind = 'ユーザー';
      } else if (['DATE', 'DATETIME', 'TIME', 'CREATED_TIME', 'UPDATED_TIME'].includes(f.type)) {
        searchKind = '日付';
      } else if (f.type === 'STATUS') {
        searchKind = '状態';
      } else if (searchCandidate) {
        searchKind = '文字列';
      }

      rows.push([
        esc(app.appId),
        esc(app.name),
        esc(code),
        esc(f.label),
        esc(f.type),
        f.required === true ? 'true' : 'false',
        searchCandidate,
        searchKind
      ]);
    }
  }

  const tsv = rows.map(row => row.join('\t')).join('\n');
  await fs.writeFile(path.join(REPORTS_DIR, 'ai-light.tsv'), tsv, 'utf8');

  console.log('reports/ai-light.tsv を出力しました');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});