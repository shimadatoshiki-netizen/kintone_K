import fs from 'fs-extra';
import path from 'path';

const envArg = process.argv.find(arg => arg.startsWith('--env='));
const env = envArg ? envArg.split('=')[1] : 'dev';

const APPS_DIR = path.join('apps', env);
const REPORTS_DIR = path.join('reports', env);

function esc(v) {
  return String(v ?? '').replace(/\t/g, ' ').replace(/\r?\n/g, ' ');
}

async function main() {
  console.log(`環境: ${env}`);

  await fs.ensureDir(REPORTS_DIR);

  const dirs = await fs.readdir(APPS_DIR);

  const rows = [[
    'env',
    'appId',
    'appName',
    'scope',
    'platform',
    'assetType',
    'sourceType',
    'order',
    'fileNameOrUrl',

    // ↓ここから人が埋める
    '内容概要',
    '現在の用途',
    '重要度',
    '優先度',
    '共通化候補',
    '回収要否',

    // Cursor整理用
    'raw保存先',
    'src保存先',

    // 確認
    'dev確認',
    'prod確認',
    '備考'
  ]];

  for (const dir of dirs) {
    const fullDir = path.join(APPS_DIR, dir);
    const stat = await fs.stat(fullDir);
    if (!stat.isDirectory()) continue;

    const appPath = path.join(fullDir, 'app.json');
    const customizePath = path.join(fullDir, 'customize.json');

    if (!(await fs.pathExists(appPath)) || !(await fs.pathExists(customizePath))) {
      continue;
    }

    const app = await fs.readJson(appPath);
    const customize = await fs.readJson(customizePath);

    if (!customize || customize.note === 'customize unavailable') {
      continue;
    }

    const scope = customize.scope || '';

    const targets = [
      { platform: 'desktop', assetType: 'js', items: customize.desktop?.js || [] },
      { platform: 'desktop', assetType: 'css', items: customize.desktop?.css || [] },
      { platform: 'mobile', assetType: 'js', items: customize.mobile?.js || [] },
      { platform: 'mobile', assetType: 'css', items: customize.mobile?.css || [] }
    ];

    for (const t of targets) {
      t.items.forEach((item, index) => {
        const isFile = item.type === 'FILE';
        const nameOrUrl = isFile ? item.file?.name || '' : item.url || '';

        rows.push([
          env,
          esc(app.appId),
          esc(app.name),
          esc(scope),
          t.platform,
          t.assetType,
          esc(item.type),
          String(index + 1),
          esc(nameOrUrl),

          '', '', '', '', '', '',
          '', '',
          '', '', ''
        ]);
      });
    }
  }

  const tsv = rows.map(r => r.join('\t')).join('\n');
  const outPath = path.join(REPORTS_DIR, 'customize-inventory-full.tsv');

  await fs.writeFile(outPath, tsv, 'utf8');

  console.log(`出力完了: ${outPath}`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});