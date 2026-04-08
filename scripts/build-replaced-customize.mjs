import fs from 'fs-extra';
import path from 'path';

const envArg = process.argv.find(arg => arg.startsWith('--env='));
const appArg = process.argv.find(arg => arg.startsWith('--app='));
const targetArg = process.argv.find(arg => arg.startsWith('--target='));

const env = envArg ? envArg.split('=')[1] : 'dev';
const appDirName = appArg ? appArg.split('=')[1] : '289_見積り';
const target = targetArg ? targetArg.split('=')[1] : 'print-only';

const appBaseDir = path.join('customize', 'apps', env, appDirName);
const appExportDir = path.join('apps', env, appDirName);

const manifestPath = path.join(
  appBaseDir,
  'manifests',
  `${target}.replace.${env}.json`
);

const sourceCustomizePath = path.join(appExportDir, 'customize.json');
const outputCustomizePath = path.join(
  appBaseDir,
  'backup',
  `customize.after-${target}.json`
);

function normalizeName(value) {
  return String(value ?? '').trim();
}

function makeFileEntryFromSrc(srcPath) {
  const fileName = path.basename(srcPath);
  const ext = path.extname(fileName).toLowerCase();

  return {
    type: 'FILE',
    file: {
      name: fileName,
      contentType:
        ext === '.js'
          ? 'application/javascript'
          : ext === '.css'
            ? 'text/css'
            : 'application/octet-stream'
    },
    __localSrcPath: srcPath
  };
}

function getFileName(item) {
  if (!item) return '';
  if (item.type === 'FILE') return normalizeName(item.file?.name);
  if (item.type === 'URL') return normalizeName(item.url);
  return '';
}

async function main() {
  console.log(`env: ${env}`);
  console.log(`app: ${appDirName}`);
  console.log(`target: ${target}`);

  if (!(await fs.pathExists(sourceCustomizePath))) {
    throw new Error(`見つかりません: ${sourceCustomizePath}`);
  }

  if (!(await fs.pathExists(manifestPath))) {
    throw new Error(`見つかりません: ${manifestPath}`);
  }

  const currentCustomize = await fs.readJson(sourceCustomizePath);
  const replaceManifest = await fs.readJson(manifestPath);

  const removeDesktopJsByName = new Set(
    (replaceManifest.removeDesktopJsByName || []).map(normalizeName)
  );
  const removeDesktopCssByName = new Set(
    (replaceManifest.removeDesktopCssByName || []).map(normalizeName)
  );

  const currentDesktopJs = currentCustomize.desktop?.js || [];
  const currentDesktopCss = currentCustomize.desktop?.css || [];
  const currentMobileJs = currentCustomize.mobile?.js || [];
  const currentMobileCss = currentCustomize.mobile?.css || [];

  const nextDesktopJs = currentDesktopJs.filter(
    (item) => !removeDesktopJsByName.has(getFileName(item))
  );
  const nextDesktopCss = currentDesktopCss.filter(
    (item) => !removeDesktopCssByName.has(getFileName(item))
  );

  const addDesktopJsFromSrc = replaceManifest.addDesktopJsFromSrc || [];
  const addDesktopCssFromSrc = replaceManifest.addDesktopCssFromSrc || [];

  for (const srcPath of addDesktopJsFromSrc) {
    nextDesktopJs.push(makeFileEntryFromSrc(srcPath));
  }

  for (const srcPath of addDesktopCssFromSrc) {
    nextDesktopCss.push(makeFileEntryFromSrc(srcPath));
  }

  const nextCustomize = {
    app: replaceManifest.appId,
    scope: currentCustomize.scope || 'ALL',
    desktop: {
      js: nextDesktopJs,
      css: nextDesktopCss
    },
    mobile: {
      js: currentMobileJs,
      css: currentMobileCss
    },
    revision: currentCustomize.revision
  };

  await fs.ensureDir(path.dirname(outputCustomizePath));
  await fs.writeJson(outputCustomizePath, nextCustomize, { spaces: 2 });

  console.log(`出力しました: ${outputCustomizePath}`);
  console.log('');
  console.log('desktop js:');
  nextDesktopJs.forEach((item, index) => {
    console.log(`${index + 1}. ${getFileName(item)}${item.__localSrcPath ? ` <- ${item.__localSrcPath}` : ''}`);
  });

  console.log('');
  console.log('desktop css:');
  nextDesktopCss.forEach((item, index) => {
    console.log(`${index + 1}. ${getFileName(item)}${item.__localSrcPath ? ` <- ${item.__localSrcPath}` : ''}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});