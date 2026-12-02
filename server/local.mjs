import {execFile} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {basename, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import mysql from 'mysql2/promise';
import {readBackup} from '../backup.js';
import {pagesAccess, pagesOrigin} from './pages-access.mjs';

const host = '127.0.0.1';
const port = Number(process.env.WORKBENCH_PORT || 8765);
const authority = `${host}:${port}`;
const origin = `http://${authority}`;
const maxBody = 16_000_000;
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const runFile = promisify(execFile);
const database = process.env.WORKBENCH_MYSQL_DATABASE || 'development_platform';
const powershell = process.env.WORKBENCH_POWERSHELL || 'pwsh';
const backupScript = fileURLToPath(new URL('../local-workbench.ps1', import.meta.url));
const approvalScript = fileURLToPath(new URL('./approve-pages.ps1', import.meta.url));
const dataDirectory = process.env.WORKBENCH_DATA_DIRECTORY || fileURLToPath(new URL('../../development-platform-data', import.meta.url));
const pagesApiPrefix = '/api/pages/';
const remoteApi = new Set(['/api/connect', '/api/pair', '/api/state', '/api/health', '/api/backup']);
const staticFiles = new Set([
  'index.html', 'app.js', 'state-store.js', 'backup.js', 'model.js', 'views.js', 'git.js', 'style.css',
  'sw.js', 'icon.svg', 'json-format.js', 'json-page.js', 'book-formats.js', 'book-reader.css',
  'book-reader.js', 'book-store.js', 'books-page.js', 'pdf-text.js',
  'note-markdown.js', 'vendor/markdown-it.min.js',
]);
const contentTypes = {
  html: 'text/html; charset=utf-8', js: 'application/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8', svg: 'image/svg+xml',
};

if (!process.env.WORKBENCH_MYSQL_PASSWORD) throw new Error('请设置 WORKBENCH_MYSQL_PASSWORD。');
const db = mysql.createPool({
  host,
  port: Number(process.env.WORKBENCH_MYSQL_PORT || 3307),
  user: process.env.WORKBENCH_MYSQL_USER || 'workbench',
  password: process.env.WORKBENCH_MYSQL_PASSWORD,
  database,
  charset: 'utf8mb4',
  connectionLimit: 4,
});

await db.query(`CREATE TABLE IF NOT EXISTS workbench_state (
  id TINYINT UNSIGNED PRIMARY KEY,
  revision CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  state JSON NOT NULL
) ENGINE=InnoDB`);
const access = await pagesAccess(join(dataDirectory, 'mysql'));
let approvalPending = false;

function json(response, status, value) {
  response.writeHead(status, {'Content-Type': 'application/json; charset=utf-8'});
  response.end(JSON.stringify(value));
}

async function exportBackup(response) {
  const args = ['-NoProfile', '-NonInteractive', '-File', backupScript, '-Action', 'Backup', '-Database', database];
  if (process.env.WORKBENCH_DATA_DIRECTORY) args.push('-DataDirectory', process.env.WORKBENCH_DATA_DIRECTORY);
  const {stdout} = await runFile(powershell, args, {windowsHide: true, timeout: 35_000});
  const file = stdout.trim();
  const sql = await readFile(file);
  response.writeHead(200, {
    'Content-Type': 'application/sql; charset=utf-8',
    'Content-Disposition': `attachment; filename="${basename(file)}"`,
    'Content-Length': sql.length,
  });
  response.end(sql);
}

async function approveConnection(request, response) {
  if (request.method !== 'POST') return json(response, 405, {error: '请求方法无效。'});
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
    return json(response, 415, {error: '连接请求必须使用 JSON。'});
  }
  if (process.platform !== 'win32') return json(response, 501, {error: '请在运行本机工作台的 Windows 桌面上授权。'});
  if (approvalPending) return json(response, 409, {error: '已有连接请求等待确认。请先查看 Windows 授权弹窗。'});
  request.resume();

  approvalPending = true;
  const controller = new AbortController();
  const cancel = () => controller.abort();
  response.once('close', cancel);
  try {
    await db.query('SELECT 1');
    const {stdout} = await runFile(powershell, ['-NoProfile', '-NonInteractive', '-File', approvalScript], {
      windowsHide: true, signal: controller.signal, timeout: 90_000,
    });
    if (response.destroyed) return;
    if (stdout.trim() !== 'approved') return json(response, 403, {error: '已取消本机 MySQL 授权。'});
    return json(response, 200, {token: access.grant()});
  } catch (error) {
    if (response.destroyed) return;
    if (error.killed) return json(response, 408, {error: '本机授权超时，请重新连接。'});
    throw error;
  } finally {
    approvalPending = false;
    response.off('close', cancel);
  }
}

async function exchangePairing(request, response) {
  if (request.method !== 'POST') return json(response, 405, {error: '请求方法无效。'});
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
    return json(response, 415, {error: '配对请求必须使用 JSON。'});
  }
  let body = '';
  for await (const chunk of request.iterator({destroyOnReturn: false})) {
    body += chunk.toString('utf8');
    if (body.length > 1024) {
      request.resume();
      return json(response, 413, {error: '配对请求过大。'});
    }
  }
  let code;
  try { ({code} = JSON.parse(body)); }
  catch { return json(response, 400, {error: '配对请求无效。'}); }
  const token = access.exchange(code);
  if (!token) return json(response, 400, {error: '配对码有误、已使用或已过期。请在本机工作台生成新的配对码。'});
  return json(response, 200, {token});
}

async function saveState(request, response) {
  if (request.headers['content-type']?.split(';')[0] !== 'application/json') {
    return json(response, 415, {error: '保存请求必须使用 JSON。'});
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request.iterator({destroyOnReturn: false})) {
    length += chunk.length;
    if (length > maxBody) {
      request.resume();
      return json(response, 413, {error: '工作台数据超过单次保存上限。'});
    }
    chunks.push(chunk);
  }
  let revision, nextRevision, state;
  try {
    ({revision, nextRevision, state} = JSON.parse(Buffer.concat(chunks).toString('utf8')));
    if ((revision !== null && (typeof revision !== 'string' || !uuid.test(revision))) ||
        typeof nextRevision !== 'string' || !uuid.test(nextRevision) || revision === nextRevision) {
      throw new Error('存储版本无效。');
    }
    state = JSON.stringify(readBackup(JSON.stringify(state)));
  } catch {
    return json(response, 400, {error: '无法保存，工作台数据或存储版本无效。'});
  }

  if (revision === null) {
    await db.execute(`INSERT INTO workbench_state (id, revision, state) VALUES (1, ?, ?)
      ON DUPLICATE KEY UPDATE id = id`, [nextRevision, state]);
  } else {
    const [result] = await db.execute('UPDATE workbench_state SET revision = ?, state = ? WHERE id = 1 AND revision = ?',
      [nextRevision, state, revision]);
    if (result.affectedRows === 1) return json(response, 200, {revision: nextRevision});
  }

  const [[current]] = await db.execute('SELECT revision FROM workbench_state WHERE id = 1');
  if (current?.revision === nextRevision) return json(response, 200, {revision: nextRevision});
  return json(response, 409, {error: '数据库里的记录已变化。请先导出当前 JSON 备份，再刷新页面读取数据库。', conflict: true});
}

const server = createServer(async (request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  try {
    if (request.headers.host !== authority) return json(response, 403, {error: '请通过本机工作台地址访问。'});
    const urlPath = new URL(request.url, origin).pathname;
    const pagesApi = urlPath.startsWith(pagesApiPrefix);
    const pathname = pagesApi ? `/api/${urlPath.slice(pagesApiPrefix.length)}` : urlPath;
    const caller = request.headers.origin;
    const fetchSite = request.headers['sec-fetch-site'];
    const sameOrigin = fetchSite !== 'cross-site' && (caller === origin ||
      (fetchSite === 'same-origin' && (!caller || caller === 'null')));
    const authPreflight = request.method === 'OPTIONS' && request.headers['access-control-request-headers']
      ?.split(',').some(header => header.trim().toLowerCase() === 'authorization');
    const legacyPagesApi = remoteApi.has(pathname) &&
      (caller === pagesOrigin || pathname === '/api/pair' || request.headers.authorization || authPreflight);
    if (pagesApi || legacyPagesApi) {
      // Some browsers omit Origin. Hosted data requests still require a token.
      if (!remoteApi.has(pathname)) return json(response, 404, {error: '接口不存在。'});
      if (caller && caller !== pagesOrigin && caller !== origin && caller !== 'null') {
        return json(response, 403, {error: '网页来源未获授权。请通过指定的 GitHub Pages 地址连接。'});
      }
      response.setHeader('Access-Control-Allow-Origin', pagesOrigin);
      response.setHeader('Vary', 'Origin');
      if (request.method === 'OPTIONS') {
        response.setHeader('Access-Control-Allow-Methods', 'GET, PUT, POST');
        response.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        if (request.headers['access-control-request-private-network'] === 'true') {
          response.setHeader('Access-Control-Allow-Private-Network', 'true');
        }
        return response.writeHead(204).end();
      }
      if (pathname === '/api/connect') return await approveConnection(request, response);
      if (pathname === '/api/pair') return await exchangePairing(request, response);
      if (!access.permits(request.headers.authorization)) {
        return json(response, 401, {error: '本机 MySQL 配对已失效。请重新输入配对码。'});
      }
      response.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    } else if (pathname.startsWith('/api/') && !sameOrigin && (caller || fetchSite === 'cross-site')) {
      return json(response, 403, {error: '只接受本机工作台和已配对网页的请求。'});
    }
    if (pathname === '/api/pairing-code') {
      if (request.method !== 'POST') return json(response, 405, {error: '请求方法无效。'});
      if (!sameOrigin) return json(response, 403, {error: '请在本机工作台生成配对码。'});
      return json(response, 200, {code: access.issueCode()});
    }
    if (pathname === '/api/health') {
      if (request.method !== 'GET') return json(response, 405, {error: '请求方法无效。'});
      await db.query('SELECT 1');
      return response.writeHead(204).end();
    }
    if (pathname === '/api/backup') {
      if (request.method !== 'POST') return json(response, 405, {error: '请求方法无效。'});
      return await exportBackup(response);
    }
    if (pathname === '/api/state') {
      if (request.method === 'PUT') return await saveState(request, response);
      if (request.method !== 'GET') return json(response, 405, {error: '请求方法无效。'});
      const [[current]] = await db.execute('SELECT revision, state FROM workbench_state WHERE id = 1');
      return json(response, 200, current || {revision: null, state: null});
    }

    const file = pathname === '/' ? 'index.html' : pathname.slice(1);
    if (request.method !== 'GET' || !staticFiles.has(file)) return json(response, 404, {error: '页面不存在。'});
    let content = await readFile(new URL(`../${file}`, import.meta.url), 'utf8');
    if (file === 'index.html') content = content.replace('<body>', '<body data-storage="mysql">');
    response.writeHead(200, {'Content-Type': contentTypes[file.split('.').at(-1)]});
    response.end(content);
  } catch (error) {
    console.error('Workbench request failed:', error.code || error.name);
    if (!response.headersSent) json(response, 503, {error: '本机服务暂时无法读取或写入数据。'});
    else response.end();
  }
});

server.on('error', error => {
  console.error('Workbench could not start:', error.code || error.name);
  process.exitCode = 1;
  void db.end();
});
server.listen(port, host, () => console.log(`开发工作台 ${origin}/`));
