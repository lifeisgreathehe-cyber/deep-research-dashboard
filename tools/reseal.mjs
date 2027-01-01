// 비밀번호를 바꿀 때: 옛 비밀번호로 원고를 풀고, 새 lock/key.json(새 열쇠 쌍)의 공개키로 다시 암호화한다.
//   1) 새 key.json을 lock/key.json.new 로 저장  2) DRLOCK_OLD_PW='옛 비밀번호' node tools/reseal.mjs
//   3) 끝나면 key.json.new가 key.json을 대신한다. 옛 비밀번호는 환경 변수로만 주고 파일·커밋·로그에 남기지 않는다.
// 새 열쇠 쌍으로 다시 암호화하므로, 옛 비밀번호를 아는 사람도 이후 원고는 못 연다.
import { readFileSync, writeFileSync, renameSync, readdirSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { webcrypto as wc } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const C = wc.subtle; const EC = { name: 'ECDH', namedCurve: 'P-256' };
const root = new URL('../', import.meta.url).pathname; const ub = (s) => Buffer.from(s, 'base64');
const pw = process.env.DRLOCK_OLD_PW; if (!pw) { console.error('DRLOCK_OLD_PW가 필요해요'); process.exit(1); }
if (!existsSync(root + 'lock/key.json.new')) { console.error('lock/key.json.new가 없어요'); process.exit(1); }
const old = JSON.parse(readFileSync(root + 'lock/key.json', 'utf8'));
const k0 = await C.importKey('raw', new TextEncoder().encode(pw.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
const aes = await C.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: ub(old.salt), iterations: old.iter }, k0, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
let jwk; try { jwk = JSON.parse(new TextDecoder().decode(await C.decrypt({ name: 'AES-GCM', iv: ub(old.priv.iv) }, aes, ub(old.priv.ct)))); } catch (e) { console.error('옛 비밀번호가 맞지 않아요'); process.exit(1); }
const priv = await C.importKey('jwk', jwk, EC, false, ['deriveBits']);
const files = [];
for (const d of ['claude/qual', 'claude/queue.d', 'qual']) if (existsSync(root + d)) for (const f of readdirSync(root + d)) if (/^\d{5}[0-9A-Z]\.json$/.test(f)) files.push(d + '/' + f);
if (existsSync(root + 'claude/queue.json')) files.push('claude/queue.json');
for (const p of files) {
  const o = JSON.parse(readFileSync(root + p, 'utf8')); if (o.drlock !== 1) continue;
  const epk = await C.importKey('jwk', o.epk, EC, false, []);
  const bits = await C.deriveBits({ name: 'ECDH', public: epk }, priv, 256);
  const h = await C.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  const k = await C.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: ub(o.salt), info: new TextEncoder().encode('drlock-v1') }, h, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  let plain = Buffer.from(await C.decrypt({ name: 'AES-GCM', iv: ub(o.iv) }, k, ub(o.ct))); if (o.z) plain = gunzipSync(plain);
  writeFileSync(root + p, plain);
}
renameSync(root + 'lock/key.json.new', root + 'lock/key.json');
execFileSync('node', [root + 'tools/seal.mjs', ...files], { stdio: 'inherit' });
console.log('새 열쇠로 다시 암호화했어요 (' + files.length + '개). 산업 대시보드 저장소의 docs/shared/lock/key.json도 같은 파일로 바꿔 주세요.');
