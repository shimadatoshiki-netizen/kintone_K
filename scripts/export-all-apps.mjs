import axios from 'axios';
import dotenv from 'dotenv';
import fs from 'fs-extra';
import path from 'path';

const envArg = process.argv.find(arg => arg.startsWith('--env='));
const env = envArg ? envArg.split('=')[1] : 'dev';

dotenv.config({ path: `.env.${env}` });

console.log(`環境: ${env}`);

const baseURL = process.env.KINTONE_BASE_URL;
const username = process.env.KINTONE_USERNAME;
const password = process.env.KINTONE_PASSWORD;

if (!baseURL || !username || !password) {
  throw new Error(`.env.${env} に KINTONE_BASE_URL / KINTONE_USERNAME / KINTONE_PASSWORD を設定してください。`);
}

const cybozuAuth = Buffer.from(`${username}:${password}`).toString('base64');

const client = axios.create({
  baseURL,
  headers: {
    'X-Cybozu-Authorization': cybozuAuth,
    'X-Requested-With': 'XMLHttpRequest'
  }
});

function safeName(name) {
  return String(name || '')
    .replace(/[\\/:*?"<>|]/g, '_')
    .replace(/\s+/g, '_')
    .trim();
}

async function getApps() {
  const res = await client.get('/k/v1/apps.json');
  return res.data.apps || [];
}

async function getCustomize(appId) {
  try {
    const res = await client.get('/k/v1/app/customize.json', {
      params: { app: appId }
    });
    return res.data;
  } catch (e) {
    return { note: 'customize unavailable', error: e.response?.data || e.message };
  }
}

async function getFields(appId) {
  const res = await client.get('/k/v1/app/form/fields.json', {
    params: { app: appId }
  });
  return res.data;
}

async function getLayout(appId) {
  const res = await client.get('/k/v1/app/form/layout.json', {
    params: { app: appId }
  });
  return res.data;
}

async function getViews(appId) {
  const res = await client.get('/k/v1/app/views.json', {
    params: { app: appId }
  });
  return res.data;
}

async function getStatus(appId) {
  try {
    const res = await client.get('/k/v1/app/status.json', {
      params: { app: appId }
    });
    return res.data;
  } catch (e) {
    return { note: 'status unavailable', error: e.response?.data || e.message };
  }
}

async function main() {
  const apps = await getApps();
  console.log(`apps: ${apps.length}`);

  const baseDir = path.join('apps', env);
  await fs.ensureDir(baseDir);

  for (const app of apps) {
    const appId = app.appId;
    const appName = safeName(app.name);
    const dir = path.join(baseDir, `${appId}_${appName}`);

    console.log(`exporting: ${appId} ${app.name}`);
    await fs.ensureDir(dir);

    const [fields, layout, views, status, customize] = await Promise.all([
      getFields(appId),
      getLayout(appId),
      getViews(appId),
      getStatus(appId),
      getCustomize(appId)
    ]);

    await fs.writeJson(path.join(dir, 'app.json'), app, { spaces: 2 });
    await fs.writeJson(path.join(dir, 'fields.json'), fields, { spaces: 2 });
    await fs.writeJson(path.join(dir, 'layout.json'), layout, { spaces: 2 });
    await fs.writeJson(path.join(dir, 'views.json'), views, { spaces: 2 });
    await fs.writeJson(path.join(dir, 'status.json'), status, { spaces: 2 });
    await fs.writeJson(path.join(dir, 'customize.json'), customize, { spaces: 2 });
  }

  console.log('done');
}

main().catch((err) => {
  console.error(err.response?.data || err);
  process.exit(1);
});