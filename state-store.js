export const stateKey = 'dev-workbench-v1';
export const usesMySql = document.body.dataset.storage === 'mysql';

let revision = null;
let pending = Promise.resolve();
let conflict = null;
let hasLocalChanges = false;

async function request(options) {
  const response = await fetch('./api/state', {...options, cache: 'no-store', signal: AbortSignal.timeout(8000)});
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || '无法访问本机数据库服务。');
    error.status = response.status;
    if (response.status === 409) conflict = error;
    throw error;
  }
  return result;
}

export async function loadState() {
  if (usesMySql) {
    const current = await request();
    revision = current.revision;
    return current.state;
  }
  try { return JSON.parse(localStorage.getItem(stateKey)); }
  catch { return null; }
}

export function hasSavedState() {
  return usesMySql ? revision !== null || hasLocalChanges : Boolean(localStorage.getItem(stateKey));
}

export function waitForWrites() {
  return pending;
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
    const result = await request(options).catch(error => {
      if (!(error instanceof TypeError) && error.name !== 'TimeoutError') throw error;
      return request(options);
    });
    revision = result.revision;
  });
  pending = write.catch(() => {});
  return write;
}
