// 원고 파일 암호화 도구 (lock/lock.js와 같은 형식). 비밀번호 없이 공개키(lock/key.json)만으로 암호화한다.
//   node tools/seal.mjs claude/qual/005930.json claude/queue.json   ← 파일을 그 자리에서 암호문으로 바꿈
//   node tools/seal.mjs --check                                       ← 암호화 안 된 원고가 있으면 목록을 보이고 실패
// 원고를 새로 쓰거나 고친 뒤 커밋 전에 반드시 실행한다. 평문 원고를 커밋하면 공개 저장소 기록에 영구히 남는다.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { webcrypto as wc } from 'node:crypto';
const C = wc.subtle; const EC = { name: 'ECDH', namedCurve: 'P-256' };
const root = new URL('../', import.meta.url).pathname;
const b64 = (u) => Buffer.from(u).toString('base64');

function targets() {
  const out = [];
  for (const d of ['claude/qual', 'claude/queue.d', 'qual']) if (existsSync(root + d)) for (const f of readdirSync(root + d)) if (/^\d{5}[0-9A-Z]\.json$/.test(f)) out.push(d + '/' + f);
  if (existsSync(root + 'claude/queue.json')) out.push('claude/queue.json');
  return out;
}
const isSealed = (p) => { try { return JSON.parse(readFileSync(root + p, 'utf8')).drlock === 1; } catch (e) { return false; } };

const args = process.argv.slice(2);
if (args[0] === '--check') {
  const bad = targets().filter((p) => !isSealed(p));
  if (bad.length) { console.error('암호화 안 된 원고:\n  ' + bad.join('\n  ') + '\n→ node tools/seal.mjs ' + bad.join(' ')); process.exit(1); }
  console.log('모든 원고가 암호화돼 있어요 (' + targets().length + '개).'); process.exit(0);
}
const key = JSON.parse(readFileSync(root + 'lock/key.json', 'utf8'));
if (key.drlock_key !== 1) throw new Error('lock/key.json 형식이 아니에요');
const pub = await C.importKey('jwk', key.pub, EC, true, []);
const files = args.length ? args : targets();
for (const p of files) {
  if (isSealed(p)) { console.log('이미 암호화: ' + p); continue; }
  const value = JSON.parse(readFileSync(root + p, 'utf8'));
  const eph = await C.generateKey(EC, true, ['deriveBits']);
  const salt = wc.getRandomValues(new Uint8Array(16)); const iv = wc.getRandomValues(new Uint8Array(12));
  const bits = await C.deriveBits({ name: 'ECDH', public: pub }, eph.privateKey, 256);
  const h = await C.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  const k = await C.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: new TextEncoder().encode('drlock-v1') }, h, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const ct = await C.encrypt({ name: 'AES-GCM', iv }, k, gzipSync(Buffer.from(JSON.stringify(value))));
  const out = { drlock: 1, v: 1, z: 1, epk: await C.exportKey('jwk', eph.publicKey), salt: b64(salt), iv: b64(iv), ct: b64(new Uint8Array(ct)) };
  writeFileSync(root + p, JSON.stringify(out) + '\n');
  console.log('암호화: ' + p);
}
