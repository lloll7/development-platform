import {createHmac, randomBytes, timingSafeEqual} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

export const pagesOrigin = 'https://lloll7.github.io';
const codeLifetime = 5 * 60_000;
const tokenLifetime = 90 * 24 * 60 * 60_000;
const tokenPattern = /^Bearer (\d{13}\.[\w-]{22})\.([\w-]{43})$/;

async function loadKey(directory) {
  await mkdir(directory, {recursive: true});
  const file = join(directory, 'pages-pairing.key');
  try { return await readFile(file); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }

  const key = randomBytes(32);
  try { await writeFile(file, key, {flag: 'wx', mode: 0o600}); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    return readFile(file);
  }
  return key;
}

export async function pagesAccess(directory) {
  const key = await loadKey(directory);
  if (key.length !== 32) throw new Error('本机配对密钥无效。');
  const sign = payload => createHmac('sha256', key).update(payload).digest('base64url');
  let pairing;

  function grant() {
    const payload = `${Date.now() + tokenLifetime}.${randomBytes(16).toString('base64url')}`;
    return `${payload}.${sign(payload)}`;
  }

  return {
    grant,
    issueCode() {
      pairing = {code: randomBytes(9).toString('base64url'), expires: Date.now() + codeLifetime};
      return pairing.code;
    },
    exchange(code) {
      if (!pairing || pairing.expires <= Date.now() || code !== pairing.code) return null;
      pairing = null;
      return grant();
    },
    permits(authorization) {
      const match = tokenPattern.exec(authorization || '');
      if (!match) return false;
      const [, payload, signature] = match;
      return Number(payload.split('.')[0]) > Date.now() &&
        timingSafeEqual(Buffer.from(signature), Buffer.from(sign(payload)));
    },
  };
}
