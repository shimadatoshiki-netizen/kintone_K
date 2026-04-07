import fs from 'fs-extra';
import path from 'path';

const envArg = process.argv.find(arg => arg.startsWith('--env='));
const env = envArg ? envArg.split('=')[1] : 'dev';

const APPS_DIR = path.join('apps', env);
const REPORTS_DIR = path.join('reports', env);

function esc(value) {
  return String(value ?? '').replace(/\t/g, ' ').replace(/\r?\n/g, ' ');
}

async function main() {
  console.log(`環境: ${env}`);

  await fs.ensureDir(REPORTS_DIR);

  if (!(await fs.pathExists(APPS_DIR))) {
    throw new Error(`見つかりません: ${APPS_DIR}`);
  }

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
    'contentType',
    'size',
    'revision',
    'note'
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
      rows.push([
        env,
        esc(app.appId),
        esc(app.name),
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        esc(customize?.error || 'customize unavailable')
      ]);
      continue;
    }

    const scope = customize.scope || '';
    const revision = customize.revision || '';

    const targets = [
      { platform: 'desktop', assetType: 'js', items: customize.desktop?.js || [] },
      { platform: 'desktop', assetType: 'css', items: customize.desktop?.css || [] },
      { platform: 'mobile', assetType: 'js', items: customize.mobile?.js || [] },
      { platform: 'mobile', assetType: 'css', items: customize.mobile?.css || [] }
    ];

    let hasAny = false;

    for (const target of targets) {
      target.items.forEach((item, index) => {
        hasAny = true;

        const isFile = item.type === 'FILE';
        const fileNameOrUrl = isFile ? item.file?.name || '' : item.url || '';
        const contentType = isFile ? item.file?.contentType || '' : '';
        const size = isFile ? item.file?.size || '' : '';

        rows.push([
          env,
          esc(app.appId),
          esc(app.name),
          esc(scope),
          target.platform,
          target.assetType,
          esc(item.type || ''),
          String(index + 1),
          esc(fileNameOrUrl),
          esc(contentType),
          esc(size),
          esc(revision),
          ''
        ]);
      });
    }

    if (!hasAny) {
      rows.push([
        env,
        esc(app.appId),
        esc(app.name),
        esc(scope),
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        esc(revision),
        'カスタマイズ設定なし'
      ]);
    }
  }

  const tsv = rows.map(row => row.join('\t')).join('\n');
  const outPath = path.join(REPORTS_DIR, 'customize-inventory.tsv');
  await fs.writeFile(outPath, tsv, 'utf8');

  console.log(`出力しました: ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});