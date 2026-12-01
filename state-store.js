export const stateKey = 'dev-workbench-v1';
export const localWorkbench = 'http://127.0.0.1:8765/';
export const isLocalMySql = document.body.dataset.storage === 'mysql';
export const canPairMySql = location.origin === 'https://lloll7.github.io';
const tokenKey = 'dev-workbench.mysql-pairing';
let token;
if (canPairMySql) {
  try { token = localStorage.getItem(tokenKey); } catch { /* Browsers can block persistent storage. */ }
}
export const usesMySql = isLocalMySql || Boolean(token);

let revision = null;
let pending = Promise.resolve();
let conflict = null;
let hasLocalChanges = false;

async function mysqlRequest(path, {timeout = 8000, ...options} = {}) {
  const apiPath = isLocalMySql ? './api/' : './api/pages/';
  const url = new URL(apiPath + path, isLocalMySql ? location.href : localWorkbench);
  const headers = new Headers(options.headers);
  if (token && path !== 'pair') headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(url, {...options, headers, cache: 'no-store', signal: AbortSignal.timeout(timeout)});
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    const error = new Error(result.error || '无法访问本机数据库服务。');
    error.status = response.status;
    throw error;
  }
  return response;
}

async function requestState(options) {
  try { return await (await mysqlRequest('state', options)).json(); }
  catch (error) {
    if (error.status === 409) conflict = error;
    throw error;
  }
}

export async function issuePairingCode() {
  return (await (await mysqlRequest('pairing-code', {method: 'POST'})).json()).code;
}

export async function pairMySql(code) {
  const response = await mysqlRequest('pair', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({code}),
    timeout: 60_000,
  });
  return (await response.json()).token;
}

export function rememberMySql(pairedToken) {
  localStorage.setItem(tokenKey, pairedToken);
  token = pairedToken;
}

export function forgetMySql() {
  localStorage.removeItem(tokenKey);
}

export async function checkMySqlConnection() {
  await mysqlRequest('health');
}

export async function loadState() {
  if (usesMySql) {
    const current = await requestState();
    revision = current.revision;
    return current.state;
  }
  try { return JSON.parse(localStorage.getItem(stateKey)); }
  catch { return null; }
}

export function hasSavedState() {
  return usesMySql ? revision !== null || hasLocalChanges : Boolean(localStorage.getItem(stateKey));
}

export async function requestSqlBackup() {
  await pending;
  return mysqlRequest('backup', {method: 'POST', timeout: 45_000});
}

export function storeState(state) {
  const snapshot = JSON.stringify(state);
  if (!usesMySql) {
    localStorage.setItem(stateKey, snapshot);
    return;
  }
  hasLocalChanges = true;
  const write = pending.then(async () => {
    if (conflict) throw conflict;
    const nextRevision = crypto.randomUUID();
    const options = {
      method: 'PUT',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({revision, nextRevision, state: JSON.parse(snapshot)}),
    };
    const result = await requestState(options).catch(error => {
      if (!(error instanceof TypeError) && error.name !== 'TimeoutError') throw error;
      return requestState(options);
    });
    revision = result.revision;
  });
  pending = write.catch(() => {});
  return write;
}
