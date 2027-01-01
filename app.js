/* 심층 기업분석 화면
 * 숫자: 우리 대시보드(kcosmetics-dashboard)가 매일 자동으로 모아 GitHub Pages에 올린 공개 파일을 읽기만 한다.
 *   - report/data/list.json        전체 종목 목록
 *   - report/data/c/<코드>.json     회사별 공시 실적·지분·배당·주가·뉴스·IR
 *   - <업종>/data/valuation.json    시세·PER·5년 시나리오·자동 체크리스트
 *   - live-data 브랜치 <업종>/valuation.json  장중 시세 사본(더 최근이면 이쪽 사용)
 * 정성 분석: 제미나이가 만든 JSON을 붙여 넣으면 이 브라우저(localStorage)에 저장, 저장소 qual/<코드>.json은 모든 기기 공유본.
 * 모든 글은 textContent/escape로만 그린다(붙여 넣은 HTML·스크립트는 실행되지 않음).
 */
(function () {
  'use strict';

  // ---------- 설정 ----------
  const PAGES = 'https://lifeisgreathehe-cyber.github.io/kcosmetics-dashboard/';
  const LIVE = 'https://raw.githubusercontent.com/lifeisgreathehe-cyber/kcosmetics-dashboard/live-data/';
  const isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const qs = new URLSearchParams(location.search);
  const BASE = (isLocal && qs.get('base')) ? qs.get('base')
    : (location.hostname === 'lifeisgreathehe-cyber.github.io' ? '/kcosmetics-dashboard/' : PAGES);
  // 같은 화면을 다른 정성 분석 출처로 쓰는 별도 대시보드(예: claude/)는 페이지에서 window.DR_CFG를 먼저 정한다.
  // auto: 붙여넣기 없이 그 폴더의 qual/<코드>.json만 읽음(이 브라우저 저장값을 쓰지 않음).
  const CFG = window.DR_CFG || {};
  const WHO = CFG.who || '제미나이';          // 정성 분석을 쓴 쪽 이름(화면 표시용)
  const AUTO = !!CFG.auto;
  const LS = CFG.ls || 'drd:';             // 이 화면의 저장값 이름 앞머리(우리 대시보드 저장값과 겹치지 않게)
  const DEFAULT_CODES = CFG.codes || ['002350', '102710', '014830', '005930'];
  const SCHEMA = 'dr-qual-1';
  const SCHEMA2 = 'dr-qual-2';            // 6부 나눠 받기(섹션별 긴 글)

  // ---------- 작은 도구 ----------
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const fin = (x) => typeof x === 'number' && isFinite(x);
  const nf = (x, d = 0) => fin(x) ? x.toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d }) : '–';
  const eok = (mil) => fin(mil) ? nf(mil / 100) : '–';             // 백만원 → 억원
  const won = (x) => fin(x) ? nf(Math.round(x)) + '원' : '–';
  const pct = (x, d = 1) => fin(x) ? nf(x, d) + '%' : '–';
  const big = (mil) => { if (!fin(mil)) return '–'; const e = mil / 100; return Math.abs(e) >= 10000 ? nf(e / 10000, 1) + '조원' : nf(e) + '억원'; };
  const safeUrl = (u) => { try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };
  const link = (u, t) => { const s = safeUrl(u); return s ? `<a href="${esc(s)}" target="_blank" rel="noopener noreferrer">${esc(t || s)}</a>` : esc(t || ''); };
  const para = (s) => String(s || '').split(/\n{2,}|\n/).filter((x) => x.trim()).map((x) => `<p>${esc(x.trim())}</p>`).join('');
  const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(LS + k) || 'null'); } catch (e) { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(LS + k, JSON.stringify(v)); return true; } catch (e) { return false; } };
  const lsDel = (k) => { try { localStorage.removeItem(LS + k); } catch (e) {} };
  const hours = (t) => { const d = Date.parse(String(t || '').replace(' ', 'T') + (String(t).length <= 16 ? ':00+09:00' : '')); return isFinite(d) ? (Date.now() - d) / 36e5 : NaN; };

  async function J(url, opt) {
    const r = await fetch(url, Object.assign({ cache: 'no-cache' }, opt || {}));
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    const j = await r.json();
    return (j && j.drlock === 1 && window.DRLock) ? window.DRLock.open(j) : j;  // 암호화된 원고는 비밀번호로 푼 열쇠로 연다(lock/lock.js)
  }
  const H = () => Math.floor(Date.now() / 36e5);  // 한 시간 단위 캐시 깨기

  function banner(html, err) { const b = $('banner'); b.className = 'banner' + (err ? ' err' : ''); b.innerHTML = html; }
  function hideBanner() { $('banner').className = 'banner hidden'; }
  function msg(id, text, kind) { const m = $(id); m.className = 'msg ' + (kind || ''); m.textContent = text; }

  // ---------- 상태 ----------
  const S = { list: null, code: null, c: null, v: null, vSrc: '', ind: null, qual: null, qualSrc: '', charts: {} };
  const indCache = {};

  // ---------- 종목 목록·검색 ----------
  async function loadList() {
    try {
      S.list = await J(BASE + 'report/data/list.json?v=' + H());
      const dl = $('coList');
      dl.innerHTML = S.list.companies.map((x) => `<option value="${esc(x.name)} (${esc(x.code)})"></option>`).join('');
      $('syncBadge').textContent = `종목 ${nf(S.list.n)}개 · 자료 ${S.list.built}`;
    } catch (e) {
      $('syncBadge').textContent = '우리 대시보드 자료를 못 읽었어요';
      banner('우리 대시보드(kcosmetics-dashboard)의 종목 목록을 읽지 못했어요. 잠시 뒤 새로고침(Ctrl+F5) 해 주세요.', true);
    }
  }
  function findCode(q) {
    q = String(q || '').trim(); if (!q || !S.list) return null;
    const m = q.match(/\b(\d{6}|\d{5}[A-Z])\b/); const cs = S.list.companies;
    if (m && cs.some((x) => x.code === m[1])) return m[1];
    const exact = cs.find((x) => x.name === q); if (exact) return exact.code;
    const part = cs.filter((x) => x.name.includes(q)).sort((a, b) => (b.mcap || 0) - (a.mcap || 0));
    return part.length ? part[0].code : null;
  }
  function meta(code) { return S.list && S.list.companies.find((x) => x.code === code); }

  function renderRecent() {
    const rec = lsGet('recent') || DEFAULT_CODES;
    $('recent').innerHTML = '<span class="muted">최근 본 종목:</span>' + rec.map((c) => {
      const m = meta(c); return `<button data-code="${esc(c)}" class="${c === S.code ? 'on' : ''}">${esc(m ? m.name : c)}</button>`;
    }).join('');
  }
  function pushRecent(code) {
    const rec = (lsGet('recent') || DEFAULT_CODES).filter((c) => c !== code); rec.unshift(code); lsSet('recent', rec.slice(0, 10));
  }

  // ---------- 회사 열기 ----------
  async function industryVal(ind) {
    if (indCache[ind]) return indCache[ind];
    const seg = ind === 'cosmetics' ? '' : ind + '/';   // 화장품은 우리 대시보드 맨 앞 화면(docs/data)
    const [a, b] = await Promise.allSettled([
      J(BASE + seg + 'data/valuation.json?v=' + H()),
      J(LIVE + seg + 'valuation.json?t=' + Math.floor(Date.now() / 3e5)),
    ]);
    return (indCache[ind] = { saved: a.status === 'fulfilled' ? a.value : null, live: b.status === 'fulfilled' ? b.value : null });
  }
  function pickVal(iv, code) {
    const s = iv.saved && iv.saved.companies && iv.saved.companies[code];
    const l = iv.live && iv.live.companies && iv.live.companies[code];
    if (s && l) return (String(l.price_date || '') > String(s.price_date || '')) ? [l, '장중 시세 사본'] : [s, '저장본'];
    return s ? [s, '저장본'] : l ? [l, '장중 시세 사본'] : [null, ''];
  }

  async function openCode(code) {
    if (!code) return;
    S.code = code; pushRecent(code); renderRecent(); lsSet('last', code);
    const u = new URLSearchParams(location.search); u.set('code', code);
    history.replaceState(null, '', '?' + u.toString() + location.hash);
    hideBanner();
    const m = meta(code);
    $('title').textContent = (m ? m.name : code) + ' (' + code + ')';
    $('subtitle').textContent = '불러오는 중…';
    try {
      S.c = await J(BASE + 'report/data/c/' + code + '.json?v=' + H());
    } catch (e) {
      S.c = null; $('subtitle').textContent = '';
      banner(`우리 대시보드에 ${esc(code)} 회사 자료가 아직 없어요. 다른 종목을 골라 주세요.`, true);
      return;
    }
    S.ind = S.c.industry || (m && m.ind);
    S.v = null; S.vSrc = '';
    try { const iv = await industryVal(S.ind); [S.v, S.vSrc] = pickVal(iv, code); } catch (e) {}
    await loadQual(code);
    renderAll();
  }

  // ---------- 정성 분석 저장·공유 ----------
  async function loadQual(code) {
    let local = AUTO ? null : lsGet('qual:' + code);
    if (!local && !AUTO) { // 예전 첫 화면(dr_qual_<코드>)에 붙여 넣은 것 옮기기
      try {
        const old = localStorage.getItem('dr_qual_' + code);
        if (old) { const r = normalize(old, code); if (r.data) { local = { saved_at: new Date().toISOString(), data: r.data }; lsSet('qual:' + code, local); } }
      } catch (e) {}
    }
    let shared = null;
    try {
      const raw = await J('qual/' + code + '.json?v=' + H()); const r = normalize(JSON.stringify(raw), code); if (r.data) shared = { saved_at: raw.saved_at || raw.asof || '', data: r.data }; } catch (e) {}
    if (local && (!shared || String(local.saved_at) >= String(shared.saved_at))) { S.qual = local.data; S.qualSrc = '이 브라우저에 붙여 넣은 분석 · ' + String(local.saved_at).slice(0, 16).replace('T', ' '); }
    else if (shared) { S.qual = shared.data; S.qualSrc = (AUTO ? WHO + ' 작성 원고(' + (CFG.dir || '') + 'qual/' : '저장소 공유본(qual/') + code + '.json)' + (shared.saved_at ? ' · ' + String(shared.saved_at).slice(0, 16).replace('T', ' ') : ''); }
    else { S.qual = null; S.qualSrc = ''; }
  }

  // 제미나이 답변 → 검증된 정성 분석 객체
  const TEXT_FIELDS = [['summary', '한 줄 요약'], ['business', '사업 구조와 돈 버는 방식'], ['products', '주요 제품·서비스'], ['industry', '산업 구조·경쟁'], ['moat', '경제적 해자 (버핏)'], ['fisher', '성장성·경영진 (피셔)'], ['lynch', '사이클·종류 (린치)'], ['management', '경영진·지배구조·주주환원'], ['outlook', '전망'], ['opinion', '투자 판단']];
  const LIST_FIELDS = [['catalysts', '투자 포인트'], ['risks', '핵심 리스크'], ['signals', '확인할 신호(매수·매도)']];
  const LIST_FIELDS2 = [['evidence', '판단의 근거'], ['counter_evidence', '반대 근거'], ['moat_strong', '경쟁사가 쉽게 따라올 수 없는 점'], ['moat_weak', '약해지고 있는 점'], ['drivers', '1~3년 실적을 좌우할 변수'], ['wrong_if', '이 판단이 틀릴 수 있는 경우'], ['unverified', '확인 못 한 내용']];
  const NUM_KEYS = /^(price|per|pbr|roe|eps|bps|revenue|sales|op|ni|mcap|market_cap|net_cash|debt|financials|quant|numbers|fair_value|target_price)$/i;
  const KNOWN = new Set(['schema', 'ticker', 'code', 'name', 'asof', 'saved_at', 'model', 'sections', 'part', 'parts', '_warn', 'headline', 'scenarios', 'gurus', 'sources', 'product_table', 'earnings_change', 'confidence'].concat(TEXT_FIELDS.map((x) => x[0]), LIST_FIELDS.map((x) => x[0]), LIST_FIELDS2.map((x) => x[0])));

  // 문자열 안의 실제 줄바꿈·탭을 \n·\t로 바꾼다(긴 설명을 엔터로 끊어 보낸 답 살리기)
  function repairStrings(s) {
    let out = '', inStr = false, escp = false;
    for (const ch of s) {
      if (inStr) {
        if (escp) { escp = false; out += ch; continue; }
        if (ch === '\\') { escp = true; out += ch; continue; }
        if (ch === '"') { inStr = false; out += ch; continue; }
        if (ch === '\n') { out += '\\n'; continue; }
        if (ch === '\r') continue;
        if (ch === '\t') { out += '\\t'; continue; }
        out += ch;
      } else { if (ch === '"') inStr = true; out += ch; }
    }
    return out;
  }
  // 문자열 안에 이스케이프 없이 들어간 큰따옴표를 고친다. 따옴표 뒤에 , } ] : 가 오면 문자열 끝, 아니면 글 안의 따옴표로 본다.
  function fixQuotes(s) {
    let out = '', inStr = false, escp = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (!inStr) { if (ch === '"') inStr = true; out += ch; continue; }
      if (escp) { escp = false; out += ch; continue; }
      if (ch === '\\') { escp = true; out += ch; continue; }
      if (ch === '"') {
        let j = i + 1; while (j < s.length && /\s/.test(s[j])) j++;
        const nx = s[j];
        const end = nx === undefined || nx === '}' || nx === ']' || nx === ':' || (nx === ',' && /^,\s*["{\[\]}0-9tfn-]/.test(s.slice(j)));
        if (end) { inStr = false; out += ch; } else out += '\\"';
        continue;
      }
      if (ch === '\n') { out += '\\n'; continue; }
      out += ch;
    }
    return out;
  }
  function extractJson(raw) {
    let s = String(raw || '').replace(/^\uFEFF/, '').trim();
    const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i); if (fence) s = fence[1].trim();
    const a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a >= 0 && b <= a) return { err: 'JSON이 중간에 잘렸어요({ 로 시작했는데 } 로 끝나지 않아요). 지금 요청문은 JSON이 아니라 @@섹션 표식으로 답을 받아요. 새로고침한 뒤 P1 복사로 요청문을 새로 복사해 제미나이 새 채팅에 붙여 넣어 주세요.' };
    if (a < 0) return { err: '중괄호 { } 로 된 JSON을 찾지 못했어요. 제미나이 답변 중 { 로 시작해 } 로 끝나는 부분을 붙여 넣어 주세요.' };
    s = s.slice(a, b + 1);
    try { return { obj: JSON.parse(s) }; } catch (e1) {
      const fixed = repairStrings(s.replace(/[\u201C\u201D]/g, '"')).replace(/,\s*([}\]])/g, '$1');
      try { return { obj: JSON.parse(fixed), fixedNote: '글 안의 줄바꿈, 둥근 따옴표(“ ”), 끝의 쉼표를 자동으로 고쳐서 읽었어요.' }; } catch (e2) {
        try { return { obj: JSON.parse(fixQuotes(fixed)), fixedNote: '글 안에 그대로 들어간 큰따옴표(")와 줄바꿈을 자동으로 고쳐서 읽었어요.' }; } catch (e3) {}
        const pos = (String(e1.message).match(/position (\d+)/) || [])[1];
        let where = '';
        if (pos) { const p = +pos; where = `\n문제 위치 근처: …${s.slice(Math.max(0, p - 30), p + 30).replace(/\s+/g, ' ')}…`; }
        return { err: 'JSON 형식이 맞지 않아 읽지 못했어요. 지금 요청문은 JSON이 아니라 @@섹션 표식으로 답을 받아요. 이 화면을 새로고침한 뒤 표에서 P1 복사를 눌러 요청문을 새로 복사하고, 제미나이 새 채팅에 붙여 넣어 주세요. 답이 @@DRQ2로 시작하면 맞게 온 거예요.' + where };
      }
    }
  }
  const str = (x, max = 20000) => typeof x === 'string' ? x.trim().slice(0, max) : (fin(x) ? String(x) : '');
  function toList(x) {
    if (Array.isArray(x)) return x.map((i) => typeof i === 'string' ? i : (i && typeof i === 'object' ? [i.title || i.name || '', i.detail || i.desc || i.note || ''].filter(Boolean).join(' — ') : str(i))).map((i) => str(i, 2000)).filter(Boolean).slice(0, 30);
    if (typeof x === 'string') return x.split(/\n+/).map((i) => i.replace(/^\s*[-•·\d.)]+\s*/, '').trim()).filter(Boolean).slice(0, 30);
    return [];
  }
  function num(x) { if (fin(x)) return x; if (typeof x === 'string') { const n = parseFloat(x.replace(/[,원%\s]/g, '')); return isFinite(n) ? n : null; } return null; }

  function normalize(raw, code) {
    let r;
    if (typeof raw === 'string') { const mk = parseMarked(raw); r = mk ? { obj: mk, marked: true } : extractJson(raw); } else r = { obj: raw };
    if (r.err) return { error: r.err };
    let o = r.obj;
    if (Array.isArray(o)) o = o[0];
    if (!o || typeof o !== 'object') return { error: 'JSON 안에 { "summary": … } 같은 칸이 없어요. 요청문의 양식대로 다시 받아 주세요.' };
    const warn = []; if (r.fixedNote) warn.push(r.fixedNote);
    const tk = str(o.ticker || o.code).replace(/^A/, '');
    if (tk && code && tk !== code) return { error: `이 분석은 종목코드 ${tk} 것이에요. 지금 화면은 ${code}예요. 위에서 ${tk} 회사를 연 뒤 다시 적용해 주세요.` };
    const d = { schema: SCHEMA, ticker: code || tk, name: str(o.name, 100), asof: str(o.asof, 20), model: str(o.model, 60) };
    if (str(o.headline, 200)) d.headline = str(o.headline, 200);
    if (r.marked && !tk) warn.push('첫 줄(@@DRQ2 종목=…)이 없어 지금 화면의 회사 분석으로 적용했어요.');
    if (Array.isArray(o._warn)) warn.push(...o._warn);
    if (o.sections && typeof o.sections === 'object') {
      const arr = Array.isArray(o.sections) ? o.sections : Object.entries(o.sections).map(([id, x]) => Object.assign({ id }, x && typeof x === 'object' ? x : { body: x }));
      const secs = {}; const unk = [];
      for (const x of arr) {
        if (!x || typeof x !== 'object') continue;
        let id = str(x.id, 60).toLowerCase();
        if (!SEC[id]) { const f = Object.values(SEC).find((y) => y.title === str(x.title, 200)); if (f) id = f.id; }
        if (!SEC[id]) { unk.push(id || str(x.title, 40)); continue; }
        const body = str(x.body || x.text || x.content, 80000); const na = str(x.na_reason || x.na, 2000);
        if (body || na) secs[id] = { title: str(x.title, 200) || SEC[id].title, body, na_reason: body ? '' : na, at: str(x.at, 30) };
      }
      if (unk.length) warn.push(`요청한 항목 목록에 없는 항목(${unk.slice(0, 6).join(', ')})은 표시하지 않았어요.`);
      if (Object.keys(secs).length) {
        d.schema = SCHEMA2; d.sections = secs;
        const pp = str(o.part, 10).toUpperCase(); const inParts = [...new Set(Object.keys(secs).map((id) => SEC[id].part))];
        d.part = /^(P[1-6]|FIX)$/.test(pp) ? pp : (inParts.length === 1 ? inParts[0] : '');
        if (o.parts && typeof o.parts === 'object') { d.parts = {}; for (const [k, t] of Object.entries(o.parts)) if (/^P[1-6]$/.test(k)) d.parts[k] = str(t, 30); }
      }
    }
    for (const [k] of TEXT_FIELDS) { const v = o[k]; const t = Array.isArray(v) ? v.map((i) => str(i)).join('\n') : str(v); if (t) d[k] = t; }
    for (const [k] of LIST_FIELDS.concat(LIST_FIELDS2)) { const l = toList(o[k]); if (l.length) d[k] = l; }
    if (Array.isArray(o.product_table)) {
      d.product_table = o.product_table.slice(0, 20).filter((r) => r && typeof r === 'object').map((r) => ({
        product: str(r.product || r.name, 200), use: str(r.use, 2000), how_made: str(r.how_made || r.process, 2000), share: str(r.share, 100),
        customers: str(Array.isArray(r.customers) ? r.customers.join(', ') : r.customers, 1000), competitors: str(Array.isArray(r.competitors) ? r.competitors.join(', ') : r.competitors, 1000) }))
        .filter((r) => r.product || r.use);
      if (!d.product_table.length) delete d.product_table;
    }
    if (o.confidence) { const cf = typeof o.confidence === 'object' ? o.confidence : { level: o.confidence }; const c2 = { level: str(cf.level, 20), reason: str(cf.reason, 3000) }; if (c2.level || c2.reason) d.confidence = c2; }
    if (o.earnings_change && typeof o.earnings_change === 'object') {
      const e = o.earnings_change, ec = { period: str(e.period, 100), volume: str(e.volume, 3000), price: str(e.price, 3000), cost: str(e.cost, 3000), verdict: str(e.verdict, 40), reason: str(e.reason, 3000) };
      if (ec.volume || ec.price || ec.cost || ec.reason) d.earnings_change = ec;
    }
    if (Array.isArray(o.scenarios)) {
      d.scenarios = o.scenarios.slice(0, 6).map((s) => ({ label: str(s && (s.label || s.name), 40), prob: num(s && (s.prob ?? s.probability)), price: num(s && (s.price ?? s.target ?? s.fair_value)), note: str(s && (s.note || s.assumption || s.reason), 2000) })).filter((s) => s.label || s.note);
      const ps = d.scenarios.map((s) => s.prob).filter(fin);
      if (ps.length === d.scenarios.length && ps.length) { const sum = ps.reduce((a, b) => a + b, 0); if (sum > 0 && sum <= 1.001) d.scenarios.forEach((s) => { s.prob = Math.round(s.prob * 1000) / 10; }); else if (Math.abs(sum - 100) > 1) warn.push(`시나리오 확률 합이 ${nf(sum, 1)}%예요(100%가 아님). 그대로 보여 줘요.`); }
      if (!d.scenarios.length) delete d.scenarios;
    }
    if (o.gurus && typeof o.gurus === 'object') {
      const g = {}; const arr = Array.isArray(o.gurus) ? o.gurus : Object.entries(o.gurus).map(([k, v]) => Object.assign({ who: k }, typeof v === 'object' ? v : { score: v }));
      for (const it of arr) {
        const who = String(it.who || it.name || '').toLowerCase();
        const key = /buffett|버핏/.test(who) ? 'buffett' : /fisher|피셔/.test(who) ? 'fisher' : /lynch|린치/.test(who) ? 'lynch' : null;
        if (!key) continue; let sc = num(it.score); if (fin(sc) && sc > 5) sc = Math.round(sc / 20 * 10) / 10;
        g[key] = { score: fin(sc) ? Math.max(0, Math.min(5, sc)) : null, reason: str(it.reason || it.comment || it.note, 3000) };
      }
      if (Object.keys(g).length) d.gurus = g;
    }
    if (o.sources) d.sources = (Array.isArray(o.sources) ? o.sources : [o.sources]).slice(0, 40).map((s) => typeof s === 'string' ? { title: str(s, 300), url: safeUrl(s) } : { title: str(s && (s.title || s.name), 300), url: safeUrl(s && (s.url || s.link)), date: str(s && (s.date || s.published), 30) }).filter((s) => s.title || s.url);
    const nums = Object.keys(o).filter((k) => NUM_KEYS.test(k)); if (nums.length) warn.push(`숫자 칸(${nums.join(', ')})은 쓰지 않았어요. 화면의 숫자는 언제나 공시·시세 자동 숫자예요.`);
    const unknown = Object.keys(o).filter((k) => !KNOWN.has(k) && !NUM_KEYS.test(k)); if (unknown.length) warn.push(`양식에 없는 칸(${unknown.slice(0, 8).join(', ')})은 표시하지 않았어요.`);
    const hasText = d.sections || TEXT_FIELDS.some(([k]) => d[k]) || LIST_FIELDS.concat(LIST_FIELDS2).some(([k]) => d[k]) || d.product_table || d.earnings_change;
    if (!hasText) return { error: '분석 글이 하나도 없어요. summary, business, moat 같은 칸에 글이 들어 있어야 해요. 요청문의 양식대로 다시 받아 주세요.' };
    if (/<\s*(script|iframe|img|svg|on\w+=)/i.test(JSON.stringify(o))) warn.push('글 안에 HTML 태그가 있었어요. 실행하지 않고 글자로만 보여 줘요.');
    return { data: d, warnings: warn };
  }

  // ---------- 그리기 ----------
  // ---------- 가나다순 분석 기업 탭: 한글(가나다) → 영문(ABC) → 그 밖 순서, 첫 글자 묶음 ----------
  const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', CHO1 = 'ㄱㄱㄴㄷㄷㄹㅁㅂㅂㅅㅅㅇㅈㅈㅊㅋㅌㅍㅎ';
  function initial(name) {
    const ch = String(name || '').trim().charAt(0), k = ch.charCodeAt(0);
    if (k >= 0xAC00 && k <= 0xD7A3) { const i = Math.floor((k - 0xAC00) / 588); return [0, CHO.indexOf(CHO1[i]), CHO1[i]]; }
    if (/[A-Za-z]/.test(ch)) { const u = ch.toUpperCase(); return [1, u.charCodeAt(0), u]; }
    return [2, 0, '기타'];
  }
  function analyzedList() {  // [{code, name, head}]
    const out = [];
    if (AUTO) {
      const qu = S.queue || {}; const heads = qu.heads || {};
      (qu.done || []).forEach((c) => out.push({ code: c, head: heads[c] || '' }));
    } else {  // 제미나이 화면: 이 브라우저에 붙여 넣어 저장한 분석
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i) || ''; const m = k.match(/^(?:.*qual:|dr_qual_)(\d{5}[0-9A-Z])$/);
          if (!m || !(k.startsWith(LS + 'qual:') || k.startsWith('dr_qual_')) || out.some((x) => x.code === m[1])) continue;
          let head = ''; try { const v = JSON.parse(localStorage.getItem(k)); const d = (v && v.data) || v || {}; head = d.headline || ''; } catch (e) {}
          out.push({ code: m[1], head });
        }
      } catch (e) {}
    }
    out.forEach((x) => { const mm = meta(x.code); x.name = mm ? mm.name : x.code; x.grp = mm ? (mm.ind_name || '') + (mm.group ? ' · ' + mm.group : '') : ''; x.ini = initial(x.name); });
    return out.sort((a, b) => a.ini[0] - b.ini[0] || a.name.localeCompare(b.name, a.ini[0] === 1 ? 'en' : 'ko'));
  }
  function renderList() {
    const body = $('listBody'); if (!body) return;
    const q = String(($('listFilter') || {}).value || '').trim().toLowerCase();
    const all = analyzedList();
    const rows = q ? all.filter((x) => (x.name + ' ' + x.code + ' ' + x.head + ' ' + x.grp).toLowerCase().includes(q)) : all;
    $('listTitle').textContent = (AUTO ? WHO + ' 원고가 있는 기업 ' : '이 브라우저에 분석을 저장한 기업 ') + all.length + '개 (가나다 → ABC 순)';
    if (!all.length) { body.innerHTML = `<p class="muted">${AUTO ? '아직 원고가 있는 기업이 없어요.' : '아직 붙여 넣어 저장한 분석이 없어요. 4번 탭에서 제미나이 답을 붙여 넣으면 여기에 모여요.'}</p>`; return; }
    if (!rows.length) { body.innerHTML = '<p class="muted">찾는 이름이 목록에 없어요.</p>'; return; }
    const groups = []; rows.forEach((x) => { const g = groups[groups.length - 1]; if (g && g.key === x.ini[2]) g.items.push(x); else groups.push({ key: x.ini[2], items: [x] }); });
    body.innerHTML = groups.map((g) => `<div class="lgrp"><h3>${esc(g.key)}</h3><div class="litems">` + g.items.map((x) =>
      `<button class="litem" data-code="${esc(x.code)}"><b>${esc(x.name)}</b><span class="c">${esc(x.code)}</span>${x.head ? `<span class="h">${esc(x.head)}</span>` : ''}${x.grp ? `<span class="g">${esc(x.grp)}</span>` : ''}</button>`).join('') + '</div></div>').join('');
  }

  // 자동 원고 화면(claude/): 작성 안내와 원고가 있는 회사 목록
  function queueNote() {
    const qu = S.queue; const name = (meta(S.code) || {}).name || S.code;
    const done = new Set((qu && qu.done) || []); const order = ((qu && qu.order) || []).filter((c) => !done.has(c)); const i = order.indexOf(S.code);
    return `${name}의 ${WHO} 정성 분석은 아직 쓰지 않았어요.` + (i >= 0 ? ` 다음 작성 목록 ${i + 1}번째예요.` : '') + ' 나머지 화면의 숫자는 지금도 자동으로 나와요.';
  }
  function renderDone() {
    const el = $('doneList'); if (!el || !S.queue) return;
    const done = S.queue.done || [];
    el.innerHTML = done.length ? `<span class="muted">${WHO} 원고가 있는 회사 ${done.length}개:</span>` + done.map((c) => `<button data-code="${esc(c)}">${esc((meta(c) || {}).name || c)}</button>`).join('') : '';
  }

  function renderAll() {
    const c = S.c, v = S.v;
    const m = meta(S.code) || {};
    const price = v && fin(v.price) ? v.price : c.price;
    const pTime = v && v.price_date ? v.price_date : c.price_time;
    const stale = hours(pTime) > 72;
    $('title').textContent = `${c.name} (${c.code})`;
    $('subtitle').textContent = [c.market, c.industry_name, c.group].filter(Boolean).join(' · ');
    $('syncBadge').textContent = `시세 ${pTime || '–'}${stale ? ' (오래됨)' : ''} · 공시 ${c.latest && c.latest.period || '–'} · 자료 ${c.built || ''}`;
    $('syncBadge').className = 'badge ' + (stale ? 'amber' : 'gray');

    // KPI
    const er5 = v && v.lens && v.lens.er5;
    const k = [
      ['현재가', won(price), (pTime || '') + (S.vSrc ? ' · ' + S.vSrc : '')],
      ['시가총액', big(v && v.mcap_eff || c.mcap), '보통주+우선주'],
      ['PER (최근 4분기)', v && fin(v.per) ? nf(v.per, 1) + '배' : '–', v && v.ttm ? v.ttm.period : ''],
      ['PBR', v && fin(v.pbr) ? nf(v.pbr, 2) + '배' : '–', v && v.equity_source || ''],
      ['ROE (최근 4분기)', v ? pct(v.roe) : '–', ''],
      ['순현금', v ? big(v.net_cash) : '–', '음수면 순차입'],
      ['배당수익률', v && v.metrics ? pct(v.metrics.div_yield, 2) : '–', v && v.metrics && v.metrics.dps ? '주당 ' + won(v.metrics.dps) : ''],
      ['5년 연 기대수익률', er5 && fin(er5.weighted) ? pct(er5.weighted) : '–', er5 ? '우리 대시보드 모델 판단' : '계산 안 됨'],
    ];
    $('kpis').innerHTML = k.map(([a, b, s]) => `<div class="kpi"><div class="k">${esc(a)}</div><div class="v">${esc(b)}</div><div class="s">${esc(s)}</div></div>`).join('');

    renderOverview(); renderFin('annual'); renderCharts(); renderVal(price); renderQual(); renderParts(); renderGurus(); renderSources(pTime);
    if (!v) banner('이 회사는 업종 가치평가 자료(시세·PER·시나리오)가 아직 없어요. 공시 실적과 뉴스는 아래에서 볼 수 있어요.');
  }

  function renderOverview() {
    const c = S.c, q = S.qual || {};
    const cover = (c.manual && c.manual.cover) || {};
    const deep = (c.src && c.src.deep) || {};
    const mAsof = c.manual && c.manual.asof ? ` (${c.manual.asof} 작성, 이후 숫자는 위 자동 숫자가 맞아요)` : '';
    const ours = (t, from) => t ? `<div class="item"><div class="t">우리 대시보드 판단 <span class="badge blue">기존 대시보드</span></div>${para(t)}<div class="src">출처: ${esc(from)}</div></div>` : '';
    const gem = (t) => t ? `<div class="item"><div class="t">${WHO} 분석 <span class="badge amber">${WHO}</span></div>${para(t)}</div>` : '';
    const sec = (id, n) => q.sections && q.sections[id] && q.sections[id].body ? DRReport.plain(q.sections[id].body, n) : '';
    $('ovBiz').innerHTML = gem(q.summary || sec('one_page', 700) || q.business) + (ours(cover.overview, '우리 대시보드 리포트 원고' + mAsof) || ours(deep.products, '우리 대시보드 업종 심층 원고') || (AUTO ? `<p class="muted">아직 ${WHO} 원고가 없어요.</p>` : '<p class="muted">아직 원고가 없어요. 6번 탭에서 제미나이 분석을 붙여 넣으면 여기에 나와요.</p>'));
    const gOut = q.outlook || sec('outlook_factors', 700), gOp = q.opinion || sec('conclusion', 700);
    $('ovOutlook').innerHTML = gem(gOut) + (ours(cover.outlook, '우리 대시보드 리포트 원고' + mAsof) || (gOut ? '' : '<p class="muted">전망 원고가 없어요.</p>'));
    $('ovOpinion').innerHTML = gem(gOp) + (ours(cover.opinion, '우리 대시보드 리포트 원고' + mAsof) || (gOp ? '' : '<p class="muted">투자 판단 원고가 없어요.</p>'));

    const h = c.holders;
    $('ovHolders').innerHTML = h && h.list && h.list.length
      ? `<table><thead><tr><th>이름</th><th class="l">관계</th><th>지분</th></tr></thead><tbody>${h.list.slice(0, 10).map((x) => `<tr><td>${esc(x.nm)}</td><td class="l">${esc(x.rel)}</td><td>${pct(x.pct, 2)}</td></tr>`).join('')}<tr class="hl"><td>합계</td><td></td><td>${pct(h.total, 2)}</td></tr></tbody></table><div class="src">출처: ${esc(h.year)}년 사업보고서 최대주주 현황</div>`
        + ((c.major5 || []).length ? `<div class="note" style="margin-top:8px">5% 이상 대량보유: ${(c.major5 || []).slice(0, 4).map((x) => `${esc(x.nm)} ${pct(x.pct, 2)} (${esc(x.date)})`).join(', ')}</div>` : '')
      : '<p class="muted">지분 자료가 아직 없어요.</p>';

    const news = (c.news || []).slice(0, 10);
    $('ovNews').innerHTML = news.length ? `<div class="news">${news.map((n) => `<div><span class="muted">${esc(n.date)} ${esc(n.office || '')}</span><br>${link(n.url, n.title)}</div>`).join('')}</div>` : '<p class="muted">최근 뉴스가 없어요.</p>';

    const ir = (c.ir || []).slice(0, 6);
    const ds = c.dart_sections;
    $('ovIr').innerHTML = (ir.length ? `<div class="news">${ir.map((x) => `<div><span class="muted">${esc(x.date)} ${esc(x.kind || '')}</span><br>${link(x.pdf || x.page, x.title)}${x.pages ? ` <span class="muted">(${esc(x.pages)}쪽)</span>` : ''}</div>`).join('')}</div>` : '<p class="muted">IR 자료가 없어요.</p>')
      + (ds && ds.url ? `<p class="note">공시 원문: ${link(ds.url, ds.report_nm || '사업보고서')}</p>` : '');

    const dv = c.dividends || {}; const ys = Object.keys(dv).sort().slice(-6);
    $('ovDiv').innerHTML = ys.length ? `<table><thead><tr><th>연도</th><th>주당 배당</th><th>배당성향</th><th>당시 수익률</th></tr></thead><tbody>${ys.map((y) => `<tr><td>${esc(y)}</td><td>${won(dv[y].dps)}</td><td>${pct(dv[y].payout)}</td><td>${pct(dv[y].yield)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">배당 자료가 없어요.</p>';
  }

  // 재무 표: 연간·분기 열 + 맨 오른쪽 '최근 4개 분기 합' 열. 매출액·영업이익은 증가율 줄과 색(증가 붉은색, 감소 파란색).
  const qKey = (q) => { const m = /^(\d{4})Q([1-4])$/.exec(q); return m ? +m[1] * 4 + (+m[2] - 1) : null; };
  const qName = (n) => Math.floor(n / 4) + 'Q' + (n % 4 + 1);
  function qIndex() { const by = {}; Object.keys(S.c.quarterly || {}).forEach((q) => { const n = qKey(q); if (n != null) by[n] = S.c.quarterly[q]; }); return by; }
  // n번 분기에서 끝나는 4개 분기 합. 하나라도 비면 null.
  function sum4(by, n, k) { let t = 0; for (let i = 0; i < 4; i++) { const v = (by[n - i] || {})[k]; if (!fin(v)) return null; t += v; } return t; }
  function ttmInfo() {
    const by = qIndex(); const ks = Object.keys(by).map(Number).sort((x, y) => x - y);
    for (let i = ks.length - 1; i >= 0; i--) { const n = ks[i]; if (fin(sum4(by, n, 'rev')) || fin(sum4(by, n, 'op'))) return { by, n, from: qName(n - 3), to: qName(n) }; }
    return null;
  }
  // 증가율 글자와 방향. 적자가 끼면 흑자전환·적자전환·적자확대·적자축소.
  function growth(cur, prev) {
    if (!fin(cur) || !fin(prev)) return { t: '–', d: 0 };
    const d = cur > prev ? 1 : cur < prev ? -1 : 0;
    if (prev > 0 && cur > 0) return { t: (cur / prev * 100 - 100 >= 0 ? '+' : '') + (cur / prev * 100 - 100).toFixed(1) + '%', d };
    if (prev <= 0 && cur > 0) return { t: '흑자전환', d: 1 };
    if (prev > 0 && cur <= 0) return { t: '적자전환', d: -1 };
    if (prev === 0 && cur === 0) return { t: '–', d: 0 };
    return { t: cur < prev ? '적자확대' : '적자축소', d };
  }
  function finRows(kind) {
    const c = S.c; const T = ttmInfo(); const TT = '__ttm';
    const bs = c.bs_latest || {}; const lt = c.latest || {};
    const bsv = (k) => !['equity_parent', 'debt', 'cash', 'st_fin'].includes(k) ? null : fin(bs[k === 'equity_parent' ? 'equity' : k]) ? bs[k === 'equity_parent' ? 'equity' : k] : (lt.period === (T && T.to) && fin(lt[k]) ? lt[k] : null);
    const ttmHead = T ? `최근 4분기 합\n(${T.from}~${T.to})` : '최근 4분기 합';
    // 열 값 읽기: get(col, key), prevOf(col, key) = 비교 대상(전년·전년동기·직전 4분기 합)
    let cols, get, prev;
    if (kind === 'quarter') {
      const by = qIndex();
      cols = Object.keys(c.quarterly || {}).filter((q) => qKey(q) != null).sort().slice(-12);
      get = (q, k) => { if (q === TT) return T && ['rev', 'gp', 'op', 'ni', 'sga'].includes(k) ? sum4(T.by, T.n, k) : (T ? bsv(k) : null); return (c.quarterly[q] || {})[k]; };
      prev = (q, k) => q === TT ? (T ? sum4(T.by, T.n - 4, k) : null) : (by[qKey(q) - 4] || {})[k];
    } else {
      cols = Object.keys(c.annual || {}).sort().slice(-10);
      get = (y, k) => { if (y === TT) return T && ['rev', 'gp', 'op', 'ni', 'sga'].includes(k) ? sum4(T.by, T.n, k) : (T ? bsv(k) : null); return (c.annual[y] || {})[k]; };
      prev = (y, k) => y === TT ? (T ? sum4(T.by, T.n - 4, k) : null) : (c.annual[String(+y - 1)] || {})[k];
    }
    if (T) cols = cols.concat(TT);
    const head = (col) => col === TT ? ttmHead : col;
    const ratio = (col, n, d) => { const x = get(col, n), y = get(col, d); return fin(x) && y ? pct(x / y * 100) : '–'; };
    const nd = (col) => fin(get(col, 'debt')) ? get(col, 'debt') - (get(col, 'cash') || 0) - (get(col, 'st_fin') || 0) : null;
    const amt = (k) => (col) => eok(get(col, k));
    const col4 = (k) => (col) => { const g = growth(get(col, k), prev(col, k)); return g.d > 0 ? 'up' : g.d < 0 ? 'dn' : ''; };
    const gr = (k) => (col) => growth(get(col, k), prev(col, k)).t;
    const yLab = kind === 'quarter' ? '전년동기 대비' : '전년 대비';
    if (kind === 'cash') {
      const fcf = (col) => fin(get(col, 'ocf')) && fin(get(col, 'capex')) ? get(col, 'ocf') - Math.abs(get(col, 'capex')) : null;
      return { cols, head, rows: [
        ['영업활동현금흐름', amt('ocf'), 1], ['유형자산 투자(CAPEX)', (y) => eok(fin(get(y, 'capex')) ? -Math.abs(get(y, 'capex')) : null)], ['잉여현금흐름(FCF)', (y) => eok(fcf(y)), 1],
        ['투자활동현금흐름', amt('icf')], ['재무활동현금흐름', amt('fincf')], ['배당금 지급', amt('div_paid')], ['자사주 매입', amt('buyback')],
        ['차입금(리스 제외)', amt('debt')], ['현금+단기금융', (y) => eok(fin(get(y, 'cash')) ? get(y, 'cash') + (get(y, 'st_fin') || 0) : null)], ['순차입금', (y) => eok(nd(y)), 1],
      ] };
    }
    const rows = [
      ['매출액', amt('rev'), 1, col4('rev')], [`└ 증가율(${yLab})`, gr('rev'), 0, col4('rev'), 'g'],
      ['매출총이익', amt('gp')], ['매출총이익률', (col) => ratio(col, 'gp', 'rev')],
    ];
    if (kind !== 'quarter') rows.push(['판매관리비', amt('sga')]);
    rows.push(['영업이익', amt('op'), 1, col4('op')], [`└ 증가율(${yLab})`, gr('op'), 0, col4('op'), 'g'], ['영업이익률', (col) => ratio(col, 'op', 'rev')]);
    if (kind === 'quarter') { rows.push(['순이익', amt('ni')]); return { cols, head, rows }; }
    const fcf = (col) => fin(get(col, 'ocf')) && fin(get(col, 'capex')) ? get(col, 'ocf') - Math.abs(get(col, 'capex')) : null;
    rows.push(['순이익(지배)', amt('ni'), 1], ['자본(지배)', amt('equity_parent')],
      ['ROE', (col) => fin(get(col, 'ni')) && get(col, 'equity_parent') > 0 ? pct(get(col, 'ni') / get(col, 'equity_parent') * 100) : '–'],
      ['순차입금', (col) => eok(nd(col))], ['FCF', (col) => eok(fcf(col))], ['주당 배당', (y) => y !== TT && S.c.dividends && S.c.dividends[y] ? won(S.c.dividends[y].dps) : '–']);
    return { cols, head, rows };
  }
  function renderFin(kind) {
    document.querySelectorAll('#finSeg button').forEach((b) => b.classList.toggle('on', b.dataset.f === kind));
    const { cols, rows, head } = finRows(kind);
    const T = ttmInfo();
    $('finTable').innerHTML = cols.length ? `<table class="fint"><thead><tr><th>항목</th>${cols.map((y) => `<th class="${y === '__ttm' ? 'ttm' : ''}">${esc(head(y)).replace('\n', '<br>')}</th>`).join('')}</tr></thead><tbody>${rows.map(([n, f, hl, cf, g]) => `<tr class="${hl ? 'hl' : ''}${g ? ' gr' : ''}"><td>${esc(n)}</td>${cols.map((y) => `<td class="${y === '__ttm' ? 'ttm ' : ''}${cf ? cf(y) : ''}">${esc(f(y))}</td>`).join('')}</tr>`).join('')}</tbody></table>` : '<p class="muted">공시 실적이 아직 없어요.</p>';
    $('finTtmNote').textContent = !T ? '' : kind === 'cash'
      ? `최근 4분기 합 열(${T.from}~${T.to}): 분기 현금흐름 자료가 없어 차입금·현금·순차입금만 ${T.to} 말 재무상태표로 적었어요.`
      : `최근 4분기 합 열 = ${T.from}~${T.to} 4개 분기 실적을 더한 값. 증가율은 그 직전 4개 분기 합(${qName(T.n - 7)}~${qName(T.n - 4)})과 비교해요. 이익률은 4분기 합끼리, ROE는 4분기 순이익 ÷ ${T.to} 말 자본, 순차입금은 ${T.to} 말 재무상태표로 계산했어요. 분기 자료가 없는 판매관리비·FCF·배당은 비워 뒀어요. 증가는 붉은색, 감소는 파란색이에요.`;
  }

  // 막대·점마다 값 표시(오르내림을 바로 읽을 수 있게). 점이 많으면 생략.
  const valueLabels = { id: 'valueLabels', afterDatasetsDraw(ch) {
    if (ch.config.options.noLabels) return; const ctx = ch.ctx; ctx.save(); ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; const boxes = [];
    ch.data.datasets.forEach((ds, i) => { const meta = ch.getDatasetMeta(i); if (meta.hidden || ds.data.length > 16) return;
      meta.data.forEach((el, j) => { const v = ds.data[j]; if (!fin(v)) return; ctx.fillStyle = ds.type === 'line' || ch.config.type === 'line' ? '#b91c1c' : '#334155';
        const t = ds.yAxisID === 'y1' || /%/.test(ds.label) ? v.toFixed(1) + '%' : (Math.abs(v) >= 10000 ? nf(v / 10000, 1) + '조' : nf(v));
        // 겹치면 점 아래 → 더 위 순서로 옮겨 숫자끼리 겹치지 않게
        const w = ctx.measureText(t).width + 2, h = 11, area = ch.chartArea;
        const hit = (y) => boxes.some((b) => Math.abs(b.x - el.x) * 2 < (b.w + w) && Math.abs(b.y - y) < h);
        let y = el.y - 4;
        for (const cand of [el.y - 4, el.y + 13, el.y - 15, el.y + 24, el.y - 26]) { if (cand - h >= area.top - 2 && cand <= area.bottom && !hit(cand)) { y = cand; break; } }
        boxes.push({ x: el.x, y, w }); ctx.fillText(t, el.x, y); }); });
    ctx.restore(); } };
  function chart(id, cfg) {
    if (S.charts[id]) S.charts[id].destroy();
    if (typeof Chart === 'undefined') return;
    cfg.plugins = [valueLabels];
    S.charts[id] = new Chart($(id), cfg);
  }
  function renderCharts() {
    const c = S.c;
    const ys = Object.keys(c.annual || {}).sort().slice(-12);
    const A = (y, k) => (c.annual[y] || {})[k];
    chart('chAnnual', { data: { labels: ys, datasets: [
      { type: 'bar', label: '매출액', data: ys.map((y) => fin(A(y, 'rev')) ? A(y, 'rev') / 100 : null), backgroundColor: '#93c5fd', yAxisID: 'y' },
      { type: 'bar', label: '영업이익', data: ys.map((y) => fin(A(y, 'op')) ? A(y, 'op') / 100 : null), backgroundColor: '#2563eb', yAxisID: 'y' },
      { type: 'line', label: '영업이익률(%)', data: ys.map((y) => fin(A(y, 'op')) && A(y, 'rev') ? +(A(y, 'op') / A(y, 'rev') * 100).toFixed(1) : null), borderColor: '#dc2626', yAxisID: 'y1', tension: .2 },
    ] }, options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { ticks: { callback: (x) => nf(x) } }, y1: { position: 'right', grid: { drawOnChartArea: false }, ticks: { callback: (x) => x + '%' } } } } });
    const qs2 = Object.keys(c.quarterly || {}).sort().slice(-16);
    const Q = (q, k) => (c.quarterly[q] || {})[k];
    chart('chQuarter', { type: 'bar', data: { labels: qs2, datasets: [
      { label: '매출액', data: qs2.map((q) => fin(Q(q, 'rev')) ? Q(q, 'rev') / 100 : null), backgroundColor: '#a7f3d0' },
      { label: '영업이익', data: qs2.map((q) => fin(Q(q, 'op')) ? Q(q, 'op') / 100 : null), backgroundColor: '#059669' },
    ] }, options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { ticks: { callback: (x) => nf(x) } } } } });
    // 최근 4개 분기 합(연환산 아님, 실제 4개 분기 합계). 연속 4개 분기가 다 있을 때만 점을 만든다.
    const qk = (q) => { const m = /^(\d{4})Q([1-4])$/.exec(q); return m ? +m[1] * 4 + (+m[2] - 1) : null; };
    const allQ = Object.keys(c.quarterly || {}).filter((q) => qk(q) != null).sort();
    const byK = {}; allQ.forEach((q) => { byK[qk(q)] = c.quarterly[q]; });
    const ttm = (q, k) => { const n = qk(q); let s = 0; for (let i = 0; i < 4; i++) { const v = (byK[n - i] || {})[k]; if (!fin(v)) return null; s += v; } return s; };
    const tq = allQ.filter((q) => fin(ttm(q, 'rev')) && fin(ttm(q, 'op'))).slice(-16);
    const has = tq.length > 0;
    $('ttmEmpty').textContent = has ? '' : '연속된 4개 분기 실적이 없어 그릴 수 없어요.';
    chart('chTTM', { data: { labels: tq, datasets: [
      { type: 'bar', label: '매출액(4분기 합)', data: tq.map((q) => ttm(q, 'rev') / 100), backgroundColor: '#c4b5fd', yAxisID: 'y' },
      { type: 'bar', label: '영업이익(4분기 합)', data: tq.map((q) => ttm(q, 'op') / 100), backgroundColor: '#7c3aed', yAxisID: 'y' },
      { type: 'line', label: '영업이익률(%)', data: tq.map((q) => { const r = ttm(q, 'rev'); return r ? +(ttm(q, 'op') / r * 100).toFixed(1) : null; }), borderColor: '#dc2626', yAxisID: 'y1', tension: .2 },
    ] }, options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { ticks: { callback: (x) => nf(x) } }, y1: { position: 'right', grid: { drawOnChartArea: false }, ticks: { callback: (x) => x + '%' } } } } });
    const p = c.prices || {};
    const pts = (p.months || []).map((mo, i) => [mo, p.close && p.close[i]]).filter((x) => fin(x[1]) && x[1] > 0);
    // EPS: 순이익 ÷ 지금 주식수. 월말 주가가 분할·병합을 반영한 수정주가라 같은 주식 기준이 된다.
    const shN = (S.v && S.v.shares) || c.shares;
    const labels = pts.map((x) => x[0]); const at = {}; labels.forEach((m, i) => { at[m] = i; });
    const qEnd = (q) => { const m = /^(\d{4})Q([1-4])$/.exec(q); return m ? m[1] + '-' + String(+m[2] * 3).padStart(2, '0') : null; };
    const epsQ = labels.map(() => null), epsT = labels.map(() => null);
    if (shN > 0) allQ.forEach((q) => { const i = at[qEnd(q)]; if (i == null) return;
      const n = Q(q, 'ni'); if (fin(n)) epsQ[i] = Math.round(n * 1e6 / shN);
      const t = ttm(q, 'ni'); if (fin(t)) epsT[i] = Math.round(t * 1e6 / shN); });
    const showT = $('epsT').checked, showQ = $('epsQ').checked, anyEps = epsQ.some(fin) || epsT.some(fin);
    $('epsNote').textContent = !shN ? '주식수 자료가 없어 EPS를 계산하지 못했어요.' : !anyEps ? '분기 순이익 자료가 없어 EPS를 그리지 못했어요.'
      : `EPS = 순이익(지배주주) ÷ 지금 주식수 ${nf(shN)}주(${S.v && S.v.shares ? '우리 대시보드 적정가 계산과 같은 주식수' : '공시 주식수'}). 과거 주가가 분할·병합을 반영한 수정주가라 같은 기준으로 맞췄어요. 분기 값은 분기 끝 달에 찍었어요. 오른쪽 눈금(원)이에요.`;
    const dsets = [{ label: '월말 종가(원)', data: pts.map((x) => x[1]), borderColor: '#0f172a', pointRadius: 0, borderWidth: 1.5, yAxisID: 'y' }];
    if (showT) dsets.push({ label: '최근 4개 분기 합 EPS(원)', data: epsT, borderColor: '#7c3aed', backgroundColor: '#7c3aed', pointRadius: 2, borderWidth: 2, spanGaps: true, yAxisID: 'y1' });
    if (showQ) dsets.push({ label: '분기 EPS(원)', data: epsQ, borderColor: '#f59e0b', backgroundColor: '#f59e0b', pointRadius: 2.5, borderWidth: 1, borderDash: [4, 3], spanGaps: true, yAxisID: 'y1' });
    const useY1 = anyEps && (showT || showQ);
    chart('chPrice', { type: 'line', data: { labels, datasets: dsets },
      options: { noLabels: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { y: { type: 'logarithmic', ticks: { callback: (x) => nf(x) } }, x: { ticks: { maxTicksLimit: 12 } },
        y1: { display: useY1, position: 'right', grid: { drawOnChartArea: true, color: (cx) => cx.tick && cx.tick.value === 0 ? '#64748b' : 'transparent', lineWidth: (cx) => cx.tick && cx.tick.value === 0 ? 1.5 : 0 }, ticks: { callback: (x) => nf(x) } } } } });
  }

  function renderVal(price) {
    const v = S.v, c = S.c, q = S.qual || {};
    const er5 = v && v.lens && v.lens.er5;
    const N = { bear: '비관', base: '기준', bull: '낙관' };
    if (er5 && er5.sc) {
      const w = er5.weights || {};
      $('valScen').innerHTML = `<table><thead><tr><th>시나리오</th><th>확률</th><th>이익 성장(연)</th><th>5년 뒤 PER</th><th>5년 뒤 주당가치</th><th>주당 현금·배당</th><th>연 기대수익률</th></tr></thead><tbody>${['bear', 'base', 'bull'].filter((k) => er5.sc[k]).map((k) => { const s = er5.sc[k]; return `<tr><td>${N[k]}</td><td>${fin(w[k]) ? pct(w[k] * 100, 0) : '–'}</td><td>${pct(s.g)}</td><td>${nf(s.per, 1)}배</td><td>${won(s.value_ps)}</td><td>${won(s.cash_ps)}</td><td class="${s.ret >= 0 ? 'pos' : 'neg'}">${pct(s.ret)}</td></tr>`; }).join('')}<tr class="hl"><td>확률 가중</td><td>100%</td><td></td><td></td><td></td><td></td><td>${pct(er5.weighted)}</td></tr></tbody></table>
      <p class="note">요구수익률 ${pct(er5.r)} · 출발 이익(정상 이익) ${big(er5.sc.base.E1)} · PER 기준: ${esc(er5.per_src || '')} 평균 ${nf(er5.per_mean, 1)}배. 우리 대시보드의 적정가 모델이 공시와 시세로 매일 다시 계산한 값이에요.</p>
      ${v.dcf && v.dcf.note ? `<div class="item"><div class="t">정상 이익을 이렇게 잡은 이유</div>${para(v.dcf.note)}</div>` : ''}`;
    } else {
      $('valScen').innerHTML = `<p class="muted">${esc(v && (v.skip || v.pending) || '이 회사는 5년 시나리오를 계산하지 않았어요(적자·시세 미수집·금융사 등). 숫자를 지어내지 않고 비워 둬요.')}</p>`;
    }
    // 시뮬레이터: 목표주가 = EPS×PER + 조정(초과 순현금 등), 총가치 = 목표주가 + 5년 주주 현금 → 연환산
    const sh = (v && v.shares) || c.shares; const b = er5 && er5.sc && er5.sc.base;
    let eps0 = 0, per0 = 10, cash0 = 0, adj = 0;
    if (b && sh) { eps0 = b.E_T * 1e6 / sh; per0 = b.per; cash0 = b.cash_ps || 0; adj = fin(b.value_ps) ? b.value_ps - eps0 * per0 : 0; if (Math.abs(adj) < 1) adj = 0; }
    else if (v && v.ttm && v.ttm.ni > 0 && sh) eps0 = v.ttm.ni * 1e6 / sh;
    if (!fin(price) || !sh) { $('valSim').innerHTML = '<p class="muted">시세나 주식수가 없어 계산할 수 없어요.</p>'; }
    else {
      const epsMax = Math.max(eps0 * 3, price / 3), cashMax = Math.max(cash0 * 3, price * 0.6);
      $('valSim').innerHTML = `<div class="sim"><p class="note">${b ? '처음 값은 기준 시나리오와 같아요.' : '처음 값은 최근 4분기 EPS와 PER 10배예요.'} 움직이면 바로 다시 계산돼요.</p>
        <label><span>5년 뒤 EPS</span><b id="soE"></b></label><input id="siE" type="range" min="0" max="${Math.round(epsMax)}" step="any" value="${eps0}">
        <label><span>5년 뒤 PER</span><b id="soP"></b></label><input id="siP" type="range" min="2" max="40" step="any" value="${per0}">
        <label><span>5년 동안 받는 주당 현금(배당 등)</span><b id="soC"></b></label><input id="siC" type="range" min="${Math.min(0, Math.floor(cash0 * 2))}" max="${Math.round(cashMax)}" step="any" value="${cash0}">
        <div class="res"><div>5년 뒤 주당가치 + 현금<b id="soT"></b></div><div>연 기대수익률<b id="soR"></b></div></div>
        <p class="note">현재가 ${won(price)} 기준. ${adj ? '주당가치에는 초과 순현금 등 ' + won(adj) + '이 더해져 있어요.' : ''}</p></div>`;
      const upd = () => { const e = +$('siE').value, p = +$('siP').value, cc = +$('siC').value; const t = e * p + adj + cc; const r = t > 0 ? (Math.pow(t / price, 1 / 5) - 1) * 100 : NaN;
        $('soE').textContent = won(e); $('soP').textContent = nf(p, 1) + '배'; $('soC').textContent = won(cc); $('soT').textContent = won(t); $('soR').textContent = fin(r) ? pct(r) : '–'; $('soR').className = r >= 0 ? 'pos' : 'neg'; };
      ['siE', 'siP', 'siC'].forEach((id) => $(id).addEventListener('input', upd)); upd();
    }
    // 이익률 충격
    const sh2 = c.shocks || [];
    if (sh2.length) {
      const maxLen = Math.max(...sh2.map((s) => (s.path || []).length));
      const colors = ['#dc2626', '#2563eb', '#059669', '#d97706', '#7c3aed'];
      chart('chShock', { type: 'line', data: { labels: Array.from({ length: maxLen }, (_, i) => 't+' + i), datasets: sh2.slice(0, 5).map((s, i) => ({ label: `${s.start} 충격`, data: s.path.map((p) => p[1]), borderColor: colors[i], tension: .2 })) },
        options: { maintainAspectRatio: false, scales: { y: { ticks: { callback: (x) => x + '%' } } } } });
      $('valShock').innerHTML = sh2.slice(0, 5).map((s) => `${esc(s.start)}: 매출총이익률 ${pct(s.start_gpm)} → ${esc(s.trough)} ${pct(s.trough_gpm)} (−${nf(s.drop, 1)}%p), ${s.recovered ? esc(s.recovered) + '에 회복(' + esc(s.quarters) + '개 분기)' : '아직 회복 전'}`).join('<br>');
    } else { chart('chShock', { type: 'line', data: { labels: [], datasets: [] } }); $('valShock').textContent = '분기 매출총이익률이 크게 꺾였던 구간이 없어요(또는 분기 자료 부족).'; }
    // 민감도
    const se = v && v.lens && v.lens.sens;
    $('valSens').innerHTML = se && se.grid ? `<table><thead><tr><th>매출 성장 \\ 매출총이익률</th>${se.ms.map((m) => `<th>${pct(m)}</th>`).join('')}</tr></thead><tbody>${se.gs.map((g, i) => `<tr><td>${pct(g)}</td>${se.grid[i].map((x) => `<td>${eok(x)}</td>`).join('')}</tr>`).join('')}</tbody></table><p class="note">최근 4분기 매출 ${big(se.base_rev)}, 판관비 ${big(se.sga)} 기준으로 1년 뒤 영업이익을 계산했어요.</p>` : '<p class="muted">민감도 자료가 없어요.</p>';
    // 제미나이 시나리오(별도 표시)
    const gs = q.scenarios || [];
    $('valGem').innerHTML = gs.length ? `<table><thead><tr><th>시나리오</th><th>확률</th><th>적정가</th><th class="l">핵심 가정</th></tr></thead><tbody>${gs.map((s) => `<tr class="est"><td>${esc(s.label)}</td><td>${fin(s.prob) ? pct(s.prob, 0) : '–'}</td><td>${fin(s.price) ? won(s.price) : '–'}${fin(s.price) && fin(price) ? ` <span class="muted">(${pct((s.price / price - 1) * 100, 0)})</span>` : ''}</td><td class="l">${esc(s.note)}</td></tr>`).join('')}</tbody></table><p class="note">${WHO}가 낸 숫자예요. 위의 자동 계산과 다를 수 있고, 자동 숫자를 바꾸지 않아요.</p>` : `<p class="muted">${WHO} 분석에 시나리오가 없어요.</p>`;
  }

  function renderQual() {
    const q = S.qual;
    if (!q && AUTO) { $('qualHead').innerHTML = esc(queueNote()); $('qualBody').innerHTML = ''; return; }
    if (!q) { $('qualHead').innerHTML = '아직 붙여 넣은 제미나이 분석이 없어요. <b>6. 제미나이 연결</b> 탭에서 부별 요청문을 복사해 제미나이에 붙여 넣고, 답을 다시 붙여 넣어 주세요.'; $('qualBody').innerHTML = ''; return; }
    $('qualHead').innerHTML = `<span class="badge amber">${WHO} 분석</span> ${esc(S.qualSrc)}${q.asof ? ' · 작성 기준일 ' + esc(q.asof) : ''}${q.model ? ' · ' + esc(q.model) : ''}`;
    const card = (label, inner, id) => `<div class="card"${id ? ` id="${id}"` : ''}><h2>${esc(label)}</h2>${inner}</div>`;
    const ul = (l) => `<ul class="txt list">${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    const B = {
      product_table: () => q.product_table ? card('주요 제품별 쓰임새·만드는 방식·비중·고객·경쟁사', `<div class="tablewrap"><table><thead><tr><th>제품</th><th class="l">쓰임새</th><th class="l">만드는 방식</th><th>매출 비중</th><th class="l">주요 고객</th><th class="l">경쟁사</th></tr></thead><tbody>${q.product_table.map((r) => `<tr><td class="l"><b>${esc(r.product)}</b></td><td class="l">${esc(r.use)}</td><td class="l">${esc(r.how_made)}</td><td>${esc(r.share)}</td><td class="l">${esc(r.customers)}</td><td class="l">${esc(r.competitors)}</td></tr>`).join('')}</tbody></table></div>`) : '',
      earnings_change: () => { const ec = q.earnings_change; if (!ec) return ''; const vb = /구조/.test(ec.verdict) && /일시/.test(ec.verdict) ? 'gray' : /구조/.test(ec.verdict) ? 'red' : /일시/.test(ec.verdict) ? 'blue' : 'gray';
        return card('최근 실적이 변한 이유' + (ec.period ? ' (' + ec.period + ')' : ''), `<div class="grid3">${[['판매량', ec.volume], ['가격', ec.price], ['원가', ec.cost]].map(([a, b]) => `<div class="item"><div class="t">${a}</div><div class="txt">${para(b || '–')}</div></div>`).join('')}</div>${ec.verdict || ec.reason ? `<div class="item"><div class="t">판단 ${ec.verdict ? `<span class="badge ${vb}">${esc(ec.verdict)}</span>` : ''}</div><div class="txt">${para(ec.reason)}</div></div>` : ''}`); },
      moat: () => q.moat_strong || q.moat_weak ? `<div class="grid2">${card('경쟁사가 쉽게 따라올 수 없는 점', q.moat_strong ? ul(q.moat_strong) : '<p class="muted">–</p>')}${card('약해지고 있는 점', q.moat_weak ? ul(q.moat_weak) : '<p class="muted">–</p>')}</div>` : '',
      drivers: () => q.drivers || q.wrong_if ? `<div class="grid2">${card('1~3년 실적을 좌우할 변수', q.drivers ? ul(q.drivers) : '<p class="muted">–</p>')}${card('이 판단이 틀릴 수 있는 경우', q.wrong_if ? ul(q.wrong_if) : '<p class="muted">–</p>')}</div>` : '',
      confidence: () => q.confidence ? card('판단의 확신 정도', `<div class="txt"><span class="badge ${/높/.test(q.confidence.level) ? 'green' : /낮/.test(q.confidence.level) ? 'red' : 'amber'}">${esc(q.confidence.level || '–')}</span>${para(q.confidence.reason)}</div>`) : '',
      evidence: () => q.evidence || q.counter_evidence ? `<div class="grid2">${card('판단의 근거', q.evidence ? ul(q.evidence) : '<p class="muted">–</p>')}${card('반대 근거', q.counter_evidence ? ul(q.counter_evidence) : '<p class="muted">–</p>')}</div>` : '',
      lists: () => { const l = LIST_FIELDS.filter(([k]) => q[k]); return l.length ? `<div class="grid3">${l.map(([k, label]) => card(label, ul(q[k]))).join('')}</div>` : ''; },
      unverified: () => q.unverified ? card('확인 못 한 내용', ul(q.unverified)) : '',
      sources: () => q.sources && q.sources.length ? card(`${WHO}가 밝힌 출처 (${q.sources.length}개)`, `<ul class="txt list">${q.sources.map((x) => `<li>${x.date ? `<span class="muted">${esc(x.date)}</span> ` : ''}${link(x.url, x.title || x.url)}</li>`).join('')}</ul>`) : '',
    };
    let h = '';
    if (q.sections) {
      const PX = { P1: ['product_table', 'earnings_change'], P2: ['moat'], P5: ['drivers'], P6: ['evidence', 'confidence', 'lists', 'unverified'] };
      const c = S.c, v = S.v || {};
      const ys = Object.keys(c.annual || {}).sort().slice(-6); const A = (y, k) => (c.annual[y] || {})[k];
      const dv = c.dividends || {};
      const cover = {
        name: c.name, code: c.code, date: q.asof || '', headline: q.headline || '', by: WHO,
        summary: q.summary || (q.sections.one_page && q.sections.one_page.body ? DRReport.plain(q.sections.one_page.body, 600) : ''),
        stats: [['현재가', won(v.price || c.price)], ['시가총액', big(v.mcap_eff || c.mcap)], ['PER(최근 4분기)', fin(v.per) ? nf(v.per, 1) + '배' : '–'], ['PBR', fin(v.pbr) ? nf(v.pbr, 2) + '배' : '–'],
          ['ROE(최근 4분기)', pct(v.roe)], ['순현금', big(v.net_cash)], ['배당수익률', v.metrics ? pct(v.metrics.div_yield, 2) : '–']].filter((x) => x[1] !== '–'),
        table: { cols: ys, rows: [['매출액', ...ys.map((y) => eok(A(y, 'rev')))], ['영업이익', ...ys.map((y) => eok(A(y, 'op')))], ['영업이익률', ...ys.map((y) => fin(A(y, 'op')) && A(y, 'rev') ? pct(A(y, 'op') / A(y, 'rev') * 100) : '–')],
          ['지배주주 순이익', ...ys.map((y) => eok(A(y, 'ni')))], ['주당 배당(원)', ...ys.map((y) => dv[y] && fin(dv[y].dps) ? nf(dv[y].dps) : '–')]] },
      };
      const badge = (id) => { const st = secStatus(q, id); return st.st === 'short' ? ` <span class="badge red">짧음 ${nf(st.len)}/${nf(SEC[id].min)}자</span>` : ''; };
      const rpParts = WHO === '제미나이' ? PARTS : JSON.parse(JSON.stringify(PARTS).replace(/"title":"제미나이 /g, '"title":"' + WHO + ' '));
      h += DRReport.render({ parts: rpParts, sections: q.sections, cover, sources: q.sources || [], statusBadge: badge,
        extras: (pid) => { const x = (PX[pid] || []).map((k) => B[k]()).join(''); return x ? `<div class="rp-extra">${x}</div>` : ''; } });
    }
    // 예전 형식(한 번에 받은 JSON) 글 칸
    const T = (k) => q[k] ? card(TEXT_FIELDS.find((x) => x[0] === k)[1], `<div class="txt">${para(q[k])}</div>`) : '';
    const legacy = TEXT_FIELDS.filter(([k]) => k !== 'summary').map(([k]) => T(k)).join('');
    if (!q.sections) {
      h += T('summary') + T('business') + B.product_table() + T('products') + T('industry') + B.earnings_change() + B.moat();
      for (const k of ['moat', 'fisher', 'lynch', 'management', 'outlook']) h += T(k);
      h += B.drivers() + B.confidence() + T('opinion') + B.evidence() + B.lists() + B.unverified();
    } else if (legacy) h += `<div class="card"><h2>예전 형식으로 받은 분석</h2><p class="note">6부 나눠 받기 전에 붙여 넣은 글이에요.</p></div>` + legacy;
    if (!q.sections) h += B.sources();
    $('qualBody').innerHTML = h; DRReport.bindToc($('qualBody'));
  }

  // 6번 탭: 부별 요청문 표와 받은 상태
  function renderParts() {
    if (!$('partsTable')) return;  // 붙여넣기 탭이 없는 화면(claude/)
    const q = S.qual && S.qual.sections ? S.qual : null;
    const ps = partStatus(q);
    const cell = (n, cls, t) => n ? `<span class="badge ${cls}">${t} ${n}</span> ` : '';
    $('partsTable').innerHTML = `<table><thead><tr><th>부</th><th class="l">다루는 내용</th><th>항목</th><th class="l">받은 상태</th><th></th></tr></thead><tbody>${ps.map((r) => {
      const p = PARTS.find((x) => x.id === r.id); const total = p.sections.length; const min = p.sections.reduce((a, x) => a + x.min, 0);
      const state = !q || r.missing === total ? '<span class="muted">아직 안 받음</span>' : cell(r.ok, 'green', '완료') + cell(r.short, 'red', '짧음') + cell(r.missing, 'amber', '빠짐') + cell(r.na, 'gray', '해당 없음') + (r.at ? `<span class="muted">${esc(r.at.slice(5, 16).replace('T', ' '))}</span>` : '');
      return `<tr><td><b>${esc(r.id)}</b></td><td class="l">${esc(p.title)}${p.id === 'P1' ? ' <span class="badge amber">가장 중요</span>' : ''}<div class="muted">최소 ${nf(min)}자 · ${esc(p.sections.map((x) => x.title).join(', '))}</div></td><td>${total}</td><td class="l">${state}</td><td><button class="btn primary sm" data-copy="${esc(r.id)}">${esc(r.id)} 복사</button></td></tr>`;
    }).join('')}</tbody></table>`;
    const weak = weakIds(q);
    const got = q ? Object.keys(q.sections).length : 0;
    $('btnFix').disabled = !q || !weak.length;
    $('fixNote').textContent = !q ? '아직 받은 부가 없어요. P1부터 시작해 주세요.' : weak.length ? `짧거나 빠진 항목 ${weak.length}개: ${weak.slice(0, 8).map((id) => SEC[id].title).join(', ')}${weak.length > 8 ? ` 외 ${weak.length - 8}개(한 번에 8개씩 요청해요)` : ''}` : `받은 항목 ${got}개 모두 최소 분량을 넘었어요.`;
    $('storeNote').textContent = `이 브라우저에 저장한 분석 크기: 약 ${nf(storageKB())}KB (브라우저 한도는 보통 5,000KB). 다른 기기에서 보려면 '파일로 내려받기' 후 저장소에 올려 주세요.`;
  }
  async function copyPrompt(text, btn, label) {
    $('promptBox').value = text;
    try { await navigator.clipboard.writeText(text); if (btn) { btn.textContent = '복사했어요 ✓'; setTimeout(() => { btn.textContent = label; }, 2000); } msg('copyMsg', `요청문(${nf(text.length)}자)을 복사했어요. 제미나이 채팅에 붙여 넣고 보내 주세요.`, 'ok'); }
    catch (e) { $('promptBox').classList.remove('hidden'); $('promptBox').select(); msg('copyMsg', '자동 복사가 막혀 있어요. 아래 칸의 글을 Ctrl+C로 복사해 주세요.', 'warn'); }
  }

  function renderGurus() {
    const v = S.v, q = S.qual || {};
    const ck = (v && v.checks) || {};
    const G = [['buffett', '워런 버핏 (해자·자본배분)'], ['fisher', '필립 피셔 (성장·경영진)'], ['lynch', '피터 린치 (가격·사이클)']];
    $('guruBody').innerHTML = G.map(([k, name]) => {
      const list = ck[k] || []; const ok = list.filter((x) => x.ok).length;
      const g = q.gurus && q.gurus[k];
      return `<div class="card"><h2>${esc(name)}</h2>
        <div class="row between"><div><div class="muted">우리 대시보드 자동 점검</div><div class="score">${list.length ? ok + ' / ' + list.length : '–'}</div></div>
        <div style="text-align:right"><div class="muted">${WHO} 점수</div><div class="score" style="color:#92400e">${g && fin(g.score) ? nf(g.score, 1) + ' / 5' : '–'}</div></div></div>
        ${list.map((x) => `<div class="check"><span class="ic ${x.ok ? 'ok' : 'no'}">${x.ok ? '✓' : '✗'}</span><div>${esc(x.name)} <b>${esc(x.val)}</b>${x.note ? `<div class="note">${esc(x.note)}</div>` : ''}</div></div>`).join('') || '<p class="muted">자동 점검 자료가 없어요.</p>'}
        ${g && g.reason ? `<div class="item" style="margin-top:10px"><div class="t">${WHO} 판단 <span class="badge amber">${WHO}</span></div>${para(g.reason)}</div>` : ''}</div>`;
    }).join('');
  }

  function renderSources(pTime) {
    const c = S.c, v = S.v;
    const rows = [
      ['공시 실적·재무', '우리 대시보드 report/data/c/' + c.code + '.json (DART 연결 사업·분기보고서)', '최근 분기 ' + (c.latest && c.latest.period || '–') + ' · 자료 ' + (c.built || '')],
      ['시세·시가총액', S.vSrc ? '우리 대시보드 ' + S.ind + ' 가치평가 파일(' + S.vSrc + ')' : '회사 자료의 시세', (pTime || '–') + (v && v.price_source ? ' · ' + v.price_source : '')],
      ['5년 시나리오·민감도·자동 점검', '우리 대시보드 적정가 모델(lens·checks)', v ? '시세 갱신 때마다 다시 계산' : '없음'],
      ['지분·배당', 'DART 최대주주 현황·배당 공시', c.holders ? c.holders.year + '년' : '–'],
      ['뉴스', '네이버 뉴스(우리 대시보드 수집)', (c.news && c.news[0] && c.news[0].date) || '–'],
      ['IR 자료', 'IRGO(우리 대시보드 수집)', (c.ir && c.ir[0] && c.ir[0].date) || '–'],
      ['정성 분석', S.qual ? S.qualSrc : '아직 없음', S.qual && S.qual.asof ? '작성 ' + S.qual.asof : ''],
    ];
    $('srcTable').innerHTML = `<table><thead><tr><th>영역</th><th class="l">출처</th><th class="l">기준 시각</th></tr></thead><tbody>${rows.map((r) => `<tr><td>${esc(r[0])}</td><td class="l">${esc(r[1])}</td><td class="l">${esc(r[2])}</td></tr>`).join('')}</tbody></table>
      <p class="note">공시 원문: ${c.dart_sections && c.dart_sections.url ? link(c.dart_sections.url, c.dart_sections.report_nm) : '–'} · ${link('https://lifeisgreathehe-cyber.github.io/kcosmetics-dashboard/' + (S.ind && S.ind !== 'cosmetics' ? S.ind + '/' : '') + '?co=' + c.code, '우리 대시보드에서 이 회사 보기')}</p>`;
  }

  // ---------- 제미나이 요청문 (6부 나눠 받기) ----------
  // 한 번에 JSON 하나로 받으면 짧아져서, 주제별 6부로 나눠 받는다(parts.js). 긴 글은 JSON 대신 표식(@@섹션) 사이의 마크다운으로 받는다.
  // 요청문에는 확인된 사실(실적·재무·시세·지분·배당·뉴스 제목)만 넣는다.
  // 우리 대시보드의 판단(시나리오·적정가·기대수익률·거장 점수·사이클 위치·업종 분류·비교 회사·원고·뉴스 해석)은 넣지 않는다.
  const PARTS = window.DR_PARTS || [];
  const SEC = {}; PARTS.forEach((p) => p.sections.forEach((s, i) => { SEC[s.id] = Object.assign({ part: p.id, order: i }, s); }));
  const SHORT = 0.6; // 최소 분량의 60%보다 짧으면 '짧음'
  const EXTRA_FMT = {
    summary: '"summary": "회사와 지금 상황을 두세 문장으로"',
    headline: '"headline": "리포트 제목 한 줄(이 회사의 지금 상황과 핵심 쟁점, 30자 안팎)"',
    product_table: '"product_table": [{"product": "제품 이름", "use": "어디에 쓰이는지", "how_made": "어떻게 만드는지", "share": "매출 비중(출처 연도)", "customers": "주요 고객", "competitors": "경쟁사"}]',
    earnings_change: '"earnings_change": {"period": "비교 기간", "volume": "판매량 변화와 이유", "price": "가격 변화와 이유", "cost": "원가 변화와 이유", "verdict": "일시적 / 구조적 / 섞여 있음", "reason": "판단 근거"}',
    moat_strong: '"moat_strong": ["경쟁사가 쉽게 따라올 수 없는 점과 근거"]', moat_weak: '"moat_weak": ["약해지고 있는 점과 근거"]',
    drivers: '"drivers": ["1~3년 실적을 좌우할 변수"]', wrong_if: '"wrong_if": ["이 판단이 틀릴 수 있는 경우"]',
    scenarios: '"scenarios": [{"label": "비관", "prob": 30, "price": 0, "note": "가정"}, {"label": "기준", "prob": 50, "price": 0, "note": ""}, {"label": "낙관", "prob": 20, "price": 0, "note": ""}]',
    gurus: '"gurus": {"buffett": {"score": 3, "reason": "1~5점과 이유"}, "fisher": {"score": 3, "reason": ""}, "lynch": {"score": 3, "reason": ""}}',
    evidence: '"evidence": ["투자 판단의 핵심 근거(출처, 날짜)"]', counter_evidence: '"counter_evidence": ["반대 근거(출처, 날짜)"]',
    confidence: '"confidence": {"level": "높음 / 중간 / 낮음", "reason": "이유"}', signals: '"signals": ["비중을 늘리거나 줄일 확인 신호"]', unverified: '"unverified": ["확인 못 한 내용"]',
  };

  function factsBlock() {
    const c = S.c, v = S.v; const L = [];
    const price = v && fin(v.price) ? v.price : c.price;
    const shN = (v && v.shares) || c.shares;
    L.push('## 확정 숫자 (공시·시세에서 자동으로 모은 값, 단위 억원)');
    L.push(`- 현재가 ${won(price)} (${(v && v.price_date) || c.price_time || ''}), 시가총액 ${big(v && v.mcap_eff || c.mcap)}${shN ? ', 주식수 ' + nf(shN) + '주' : ''}`);
    if (v) L.push(`- PER ${fin(v.per) ? nf(v.per, 1) + '배' : '–'}, PBR ${fin(v.pbr) ? nf(v.pbr, 2) + '배' : '–'}, ROE ${pct(v.roe)}, 순현금 ${big(v.net_cash)}${v.metrics && fin(v.metrics.div_yield) ? ', 배당수익률 ' + pct(v.metrics.div_yield, 2) : ''}`);
    const ys = Object.keys(c.annual || {}).sort().slice(-10);
    const A = (y, k) => (c.annual[y] || {})[k];
    if (ys.length) {
      const nd = (y) => fin(A(y, 'debt')) ? A(y, 'debt') - (A(y, 'cash') || 0) - (A(y, 'st_fin') || 0) : null;
      const fcf = (y) => fin(A(y, 'ocf')) && fin(A(y, 'capex')) ? A(y, 'ocf') - Math.abs(A(y, 'capex')) : null;
      const r = (n, d) => (y) => fin(A(y, n)) && A(y, d) ? pct(A(y, n) / A(y, d) * 100) : '–';
      const dv = c.dividends || {};
      const rows = [['매출액', (y) => eok(A(y, 'rev'))], ['매출총이익', (y) => eok(A(y, 'gp'))], ['매출총이익률', r('gp', 'rev')], ['판매관리비', (y) => eok(A(y, 'sga'))],
        ['영업이익', (y) => eok(A(y, 'op'))], ['영업이익률', r('op', 'rev')], ['순이익(지배)', (y) => eok(A(y, 'ni'))], ['자본(지배)', (y) => eok(A(y, 'equity_parent'))],
        ['ROE', (y) => fin(A(y, 'ni')) && A(y, 'equity_parent') > 0 ? pct(A(y, 'ni') / A(y, 'equity_parent') * 100) : '–'],
        ['차입금(리스 제외)', (y) => eok(A(y, 'debt'))], ['현금+단기금융', (y) => eok(fin(A(y, 'cash')) ? A(y, 'cash') + (A(y, 'st_fin') || 0) : null)], ['순차입금', (y) => eok(nd(y))],
        ['영업활동현금흐름', (y) => eok(A(y, 'ocf'))], ['설비투자', (y) => eok(fin(A(y, 'capex')) ? Math.abs(A(y, 'capex')) : null)], ['잉여현금흐름', (y) => eok(fcf(y))],
        ['매출채권', (y) => eok(A(y, 'ar'))], ['재고자산', (y) => eok(A(y, 'inv'))], ['매입채무', (y) => eok(A(y, 'ap'))],
        ['주당 배당(원)', (y) => dv[y] && fin(dv[y].dps) ? nf(dv[y].dps) : '–'], ['배당성향', (y) => dv[y] ? pct(dv[y].payout) : '–']];
      L.push('', '### 연간 실적·재무 (연결)', '| 항목 | ' + ys.join(' | ') + ' |', '|---|' + ys.map(() => '---:').join('|') + '|');
      rows.forEach(([n, f]) => { const cells = ys.map(f); if (cells.some((x) => x !== '–')) L.push(`| ${n} | ${cells.join(' | ')} |`); });
    }
    const qs8 = Object.keys(c.quarterly || {}).sort().slice(-8);
    if (qs8.length) {
      const Q = (q, k) => (c.quarterly[q] || {})[k];
      L.push('', '### 분기 실적 (연결)', '| 항목 | ' + qs8.join(' | ') + ' |', '|---|' + qs8.map(() => '---:').join('|') + '|');
      L.push('| 매출액 | ' + qs8.map((q) => eok(Q(q, 'rev'))).join(' | ') + ' |', '| 매출총이익 | ' + qs8.map((q) => eok(Q(q, 'gp'))).join(' | ') + ' |',
        '| 영업이익 | ' + qs8.map((q) => eok(Q(q, 'op'))).join(' | ') + ' |', '| 영업이익률 | ' + qs8.map((q) => fin(Q(q, 'op')) && Q(q, 'rev') ? pct(Q(q, 'op') / Q(q, 'rev') * 100) : '–').join(' | ') + ' |',
        '| 순이익 | ' + qs8.map((q) => eok(Q(q, 'ni'))).join(' | ') + ' |');
    }
    const p = c.prices || {}; const dec = {};
    (p.months || []).forEach((m, i) => { const y = m.slice(0, 4); if (fin(p.close && p.close[i]) && (!dec[y] || m > dec[y][0])) dec[y] = [m, p.close[i]]; });
    const py = Object.keys(dec).sort().slice(-12);
    if (py.length) L.push('', '### 연말(또는 최근 달) 종가 (분할·병합 반영 수정주가, 원)', py.map((y) => `${dec[y][0]} ${nf(dec[y][1])}`).join(' / '));
    if (c.holders && c.holders.list) { L.push('', `### 최대주주 및 특수관계인 (${c.holders.year || ''}년 사업보고서, 합계 ${pct(c.holders.total, 2)})`); c.holders.list.slice(0, 10).forEach((h) => L.push(`- ${h.nm} (${h.rel || ''}) ${pct(h.pct, 2)}`)); }
    if ((c.major5 || []).length) { L.push('', '### 5% 이상 대량보유 공시'); c.major5.slice(0, 6).forEach((x) => L.push(`- ${x.nm} ${pct(x.pct, 2)} (${x.date || ''})`)); }
    const ir = (c.ir || []).slice(0, 8);
    if (ir.length) { L.push('', '### IR 자료 목록 (직접 찾아 읽어 줘)'); ir.forEach((x) => L.push(`- ${x.date || ''} ${x.title || ''}${x.pages ? ' (' + x.pages + '쪽)' : ''}${safeUrl(x.pdf || x.page) ? ' ' + safeUrl(x.pdf || x.page) : ''}`)); }
    if (c.dart_sections && safeUrl(c.dart_sections.url)) L.push('', `### 최신 공시 원문: ${c.dart_sections.report_nm || '사업보고서'} ${safeUrl(c.dart_sections.url)}`);
    const news = (c.news || []).slice(0, 15);
    if (news.length) { L.push('', '### 최근 뉴스 (제목·날짜·언론사만 줬어. 해석은 직접 해 줘)'); news.forEach((n) => L.push(`- ${n.date} ${n.title} (${n.office || ''})`)); }
    return L;
  }

  // pid: 'P1'~'P6' 또는 'FIX'. ids: FIX일 때 다시 받을 섹션 id 목록.
  function buildPartPrompt(pid, ids) {
    const c = S.c; if (!c) return '';
    const part = PARTS.find((p) => p.id === pid);
    const secs = pid === 'FIX' ? ids.map((id) => SEC[id]).filter(Boolean) : part.sections;
    const extras = pid === 'FIX' ? [] : (part.extra || []);
    const total = secs.reduce((a, s) => a + s.min, 0);
    const L = [];
    L.push(`너는 20년 경력의 한국 주식 애널리스트이자 산업 전문가야. ${c.name}(종목코드 ${c.code}${c.market ? ', ' + c.market : ''})의 심층 기업분석 보고서를 너의 독자적인 판단으로 써 줘.`);
    L.push(pid === 'FIX'
      ? `이번 요청은 앞서 받은 보고서에서 빠졌거나 너무 짧았던 항목 ${secs.length}개를 다시 받는 거야. 각 항목을 처음부터 새로, 훨씬 자세하게 써 줘.`
      : `보고서는 6부로 나눠 받아. 이번은 **${part.id}. ${part.title}** 이야(${PARTS.map((p) => p.id + ' ' + p.title).join(' / ')}). ${part.note || ''}`);
    if (pid !== 'P1') L.push('같은 채팅에서 앞 부를 이미 썼다면 그 내용을 되풀이하지 말고, 필요한 곳에서만 「P1 비즈니스 모델 참고」처럼 짧게 가리켜 줘.');
    L.push('');
    L.push('## 독자 분석 원칙');
    L.push('- 아래에는 공시와 시세에서 확인된 사실만 줬어. 결론, 적정가, 업종 분류, 경쟁사 목록은 일부러 주지 않았어.');
    L.push('- 사업보고서(사업의 내용·주석), 분기보고서, IR 자료, 실적발표, 뉴스, 증권사 리포트, 업계 자료, 경쟁사·고객사·공급사 공시를 구글 검색으로 직접 찾아 읽고 스스로 판단해.');
    L.push('- kcosmetics-dashboard(lifeisgreathehe-cyber.github.io/kcosmetics-dashboard)나 이 요청을 만든 화면의 분석·판단은 검색되더라도 참고하거나 인용하지 마.');
    L.push('');
    L.push(...factsBlock());
    L.push('');
    L.push(`## 써야 할 항목 (${secs.length}개, 합계 최소 ${nf(total)}자)`);
    secs.forEach((s, i) => {
      const subs = Math.max(3, Math.round(s.min / 600));
      L.push(`${i + 1}. [${s.id}] ${s.title} — 최소 ${nf(s.min)}자, ### 소제목 ${subs}개 이상`);
      L.push(`   - 다룰 내용: ${s.ask}`);
      if (s.table) L.push(`   - 꼭 넣을 표: ${s.table}`);
      if (s.na) L.push('   - 이 회사에 맞지 않는 항목이면 본문 대신 @@해당없음 줄에 이유를 적어.');
    });
    L.push('');
    L.push('## 분량을 줄이지 말 것 (가장 중요)');
    L.push('- 한 답에 다 들어가지 않으면 **항목을 줄이거나 요약하지 말고**, 완성한 항목까지만 쓰고 코드 상자 마지막 줄에 @@계속 이라고 써.');
    L.push('- 내가 "이어서"라고 하면 새 코드 상자에 @@DRQ2 줄부터 다시 쓰고, 아직 안 쓴 항목부터 이어서 써. 이렇게 여러 번에 나눠 써도 괜찮아.');
    L.push(`- @@데이터 부분은 이 부의 마지막 항목을 쓴 답에만 붙여.`);
    L.push('');
    L.push('## 쓰는 방법 (반드시 지켜 줘)');
    L.push('- **요약하지 마.** 이건 증권사 애널리스트의 심층 기업분석 리포트야. 그 항목의 최소 글자 수를 반드시 넘기고, 소제목마다 문단 2~4개를 써. 길어지는 것은 전혀 괜찮아.');
    L.push('- 문체: 증권사 리포트처럼 「~입니다/~합니다」로 쓰고, 한 문단은 3~4문장으로 짧게 끊고 문단 사이에는 빈 줄을 넣어.');
    L.push('- 항목 첫 줄은 그 항목의 결론을 한두 문장으로: > 핵심: …');
    L.push('- 숫자 비교는 마크다운 표(| 칸 | 칸 |)로 정리하고, 표 뒤에는 그 표가 뜻하는 바를 문장으로 풀어 줘.');
    L.push('- 처음 보는 사람도 이해하도록 전문 용어는 쉬운 말로 풀어 줘. 피상적인 숫자·문장 나열, 같은 내용 반복, 근거 없는 말로 분량 채우기는 하지 마.');
    L.push('- **본문에는 출처 괄호를 넣지 마.** 본문에는 분석 내용만 써. 대신 항목 본문이 끝나면 @@출처 줄을 쓰고 그 아래에 그 항목에서 쓴 자료를 「- 자료 이름, 날짜(YYYY-MM-DD), 주소」로 모두 적어(IR 자료는 쪽 번호까지). 출처는 화면에서 리포트 맨 끝에 모아 보여 줘.');
    L.push('- 확인하지 못한 내용은 지어내지 말고 "확인 못 함"이라고 적어.');
    L.push("- 숫자 규칙: 이 회사의 과거·현재 실적과 주가(매출·이익·이익률·PER·주가·시가총액 등)는 위 '확정 숫자'만 써. 경쟁사 숫자, 점유율·판매량·생산능력 같은 사업 숫자는 @@출처에 자료를 적으면 써도 돼. 앞으로의 숫자는 모두 (추정)이라고 표시하고 가정을 적어.");
    L.push('');
    L.push('## 답을 붙여 넣기 쉽게 (꼭 지켜 줘)');
    L.push('- 답 전체를 **코드 상자 하나**(```text 로 시작해 ``` 로 끝나는 상자)에 넣어. 상자 밖에는 아무 말도 쓰지 마. 그래야 상자의 복사 버튼 한 번으로 그대로 붙여 넣을 수 있어.');
    L.push('- 상자 안에서는 ``` 를 다시 쓰지 마. JSON이 아니라 아래 표식 형식이야.');
    L.push(`- 상자 안 첫 줄: @@DRQ2 종목=${c.code} 부=${pid}`);
    L.push('- 항목은 @@섹션 항목id 제목 줄로 시작하고, 그 아래에 본문(마크다운), 그다음 @@출처 줄과 자료 목록.');
    L.push('- 맞지 않는 항목은 본문 대신 @@해당없음 이유 한 줄.');
    if (extras.length) {
      L.push('- @@데이터 줄 아래에는 다음 칸만 있는 JSON 하나(글 안 큰따옴표는 「 」로, 마지막 쉼표 없이):');
      L.push('{' + extras.map((k) => EXTRA_FMT[k]).filter(Boolean).join(', ') + '}');
    }
    L.push('- 상자 안 마지막 줄: 이 부를 다 썼으면 @@끝, 아직 남았으면 @@계속');
    L.push('- 답이 중간에 끊기면 내가 "이어서"라고 할게. 그러면 새 코드 상자에 @@DRQ2 줄부터 다시 쓰고, 끊긴 항목을 처음부터 다시 써.');
    L.push('- 예시(코드 상자 안의 모양):');
    L.push('```text');
    L.push(`@@DRQ2 종목=${c.code} 부=${pid}`);
    L.push(`@@섹션 ${secs[0].id} ${secs[0].title}`);
    L.push('> 핵심: 이 항목의 결론을 한두 문장으로 씁니다.');
    L.push('');
    L.push('### 소제목');
    L.push('첫 문단입니다. 세 문장 안팎으로 짧게 씁니다.');
    L.push('');
    L.push('둘째 문단입니다.');
    L.push('');
    L.push('| 구분 | 2024 | 2025 |');
    L.push('|---|---:|---:|');
    L.push('| … | … | … |');
    L.push('@@출처');
    L.push('- 2025 사업보고서 II. 사업의 내용, 2026-03-18, https://dart.fss.or.kr/…');
    if (extras.length) { L.push('@@데이터'); L.push('{ … }'); }
    L.push('@@끝');
    L.push('```');
    return L.join('\n');
  }

  // 표식(@@섹션) 형식 답 → 객체 { ticker, part, sections:[…], …@@데이터 칸 }
  // 여러 답을 이어 붙여도 읽는다: @@DRQ2(머리) / @@섹션(새 항목) / @@해당없음 / @@데이터(작은 JSON) / @@끝(그 답 끝, 이후 인사말 무시)
  function parseMarked(raw) {
    let s = String(raw || '').replace(/^\uFEFF/, '').replace(/\r/g, '');
    s = s.replace(/^[ \t]*```[a-zA-Z]*[ \t]*$/gm, '');
    // 제미나이 화면에서 복사하면 표식 앞뒤에 #·*·>·\ 가 붙기도 한다: '### **@@섹션 …**' → '@@섹션 …'
    s = s.replace(/\\@/g, '@').replace(/^[ \t>#*_`]*@@[ \t]*(DRQ2|섹션|해당[ \t]*없음|데이터|끝|계속)(.*)$/gim, (m, k, rest) => '@@' + k + rest.replace(/[*_`]+\s*$/, '').replace(/^\s*[*_`]+/, ' '));
    if (!/^@@섹션/m.test(s)) return null;
    const o = { sections: [] }; const warn = [];
    let cur = null, mode = 'skip', data = [];
    const flushData = () => {
      if (!data.length) return; const txt = data.join('\n'); data = [];
      if (!txt.trim()) return;
      const r = extractJson(txt);
      if (r.obj && typeof r.obj === 'object') { for (const [k, v] of Object.entries(r.obj)) { if (['sections', 'ticker', 'part'].includes(k)) continue; if (k === 'sources' && Array.isArray(o.sources) && Array.isArray(v)) o.sources = o.sources.concat(v); else o[k] = v; } }
      else warn.push('@@데이터 부분(JSON)을 읽지 못해 표·시나리오 칸은 빼고 글만 적용했어요.');
    };
    const close = () => { if (cur) { cur.body = cur.lines.join('\n').trim(); delete cur.lines; o.sections.push(cur); cur = null; } };
    for (const ln of s.split('\n')) {
      let m;
      if ((m = ln.match(/^@@DRQ2(.*)$/i))) {
        close(); flushData(); mode = 'skip';
        const t = m[1].match(/종목\s*=\s*A?(\d{5}[0-9A-Z])/); const p = m[1].match(/부\s*=\s*(P[1-6]|FIX)/i);
        if (t) { if (o.ticker && o.ticker !== t[1]) warn.push('여러 종목의 답이 섞여 있어요. 첫 종목 것으로 읽었어요.'); else o.ticker = t[1]; }
        if (p && !o.part) o.part = p[1].toUpperCase();
        continue;
      }
      if ((m = ln.match(/^@@섹션\s+\[?([A-Za-z0-9_]+)\]?\s*(.*)$/))) { close(); flushData(); cur = { id: m[1].toLowerCase(), title: m[2].trim(), lines: [], na_reason: '' }; mode = 'sec'; continue; }
      if ((m = ln.match(/^@@해당[ \t]*없음\s*[:：]?\s*(.*)$/))) { if (cur) cur.na_reason = m[1].trim() || '이 회사에는 맞지 않음'; continue; }
      if (/^@@데이터/.test(ln)) { close(); mode = 'data'; continue; }
      if (/^@@(끝|계속)/.test(ln)) { close(); flushData(); mode = 'skip'; continue; }
      if (mode === 'sec' && cur) cur.lines.push(ln); else if (mode === 'data') data.push(ln);
    }
    close(); flushData();
    o.sections.forEach((x) => { if (x.na_reason && x.body.replace(/\s/g, '').length < 30) x.body = ''; });
    // 같은 항목이 두 번 오면(이어서·다시 쓰기) 긴 쪽을 쓴다
    const by = {}; o.sections.forEach((x) => { if (!by[x.id] || (x.body || '').length > (by[x.id].body || '').length) by[x.id] = x; }); o.sections = Object.values(by);
    o._warn = warn;
    return o;
  }

  // 섹션 상태: ok / short / missing / na
  function secStatus(d, id) {
    const s = d && d.sections && d.sections[id]; const spec = SEC[id];
    if (!s) return { st: 'missing', len: 0 };
    if (s.na_reason && !s.body) return { st: 'na', len: 0 };
    const len = DRReport.splitCites(s.body || '').body.replace(/\s+/g, ' ').length;  // 출처 목록은 분량에서 뺀다
    return { st: len < spec.min * SHORT ? 'short' : 'ok', len };
  }
  function partStatus(d) {
    return PARTS.map((p) => { const r = { id: p.id, title: p.title, ok: 0, short: 0, missing: 0, na: 0, at: d && d.parts && d.parts[p.id] || '' };
      p.sections.forEach((s) => { r[secStatus(d, s.id).st]++; }); return r; });
  }
  function weakIds(d) { return PARTS.flatMap((p) => p.sections.map((s) => s.id)).filter((id) => ['short', 'missing'].includes(secStatus(d, id).st)); }

  // 새로 붙여 넣은 부를 기존 분석에 합친다. 들어온 항목만 바꾸고, 나머지 부·항목은 그대로 둔다.
  function mergeQual(old, nw) {
    const o = old && old.sections ? JSON.parse(JSON.stringify(old)) : Object.assign({}, old || {}, { sections: {}, parts: {} });
    o.schema = SCHEMA2; o.ticker = nw.ticker || o.ticker; o.name = nw.name || o.name; o.asof = nw.asof || o.asof || new Date().toISOString().slice(0, 10);
    if (nw.model) o.model = nw.model;
    o.sections = o.sections || {}; o.parts = o.parts || {};
    const now = new Date().toISOString(); const changed = [];
    for (const [id, s] of Object.entries(nw.sections || {})) {
      const prev = o.sections[id];
      // 다시 받은 글이 비었거나 이전보다 훨씬 짧으면(끊긴 답) 이전 글을 지키지 않고 새 글을 쓰되, 빈 글은 무시
      if (!s.body && !s.na_reason) continue;
      o.sections[id] = Object.assign({}, s, { at: now }); changed.push(id);
      if (prev && prev.body && s.body && s.body.length < prev.body.length * 0.5) o.sections[id].shorter_than_before = true;
    }
    if (nw.part && nw.part !== 'FIX') o.parts[nw.part] = now;
    for (const k of ['summary', 'headline', 'product_table', 'earnings_change', 'confidence', 'scenarios', 'gurus'].concat(LIST_FIELDS.map((x) => x[0]), LIST_FIELDS2.map((x) => x[0]))) if (nw[k]) o[k] = nw[k];
    if (nw.sources) { const seen = new Set((o.sources || []).map((x) => x.url || x.title)); o.sources = (o.sources || []).concat(nw.sources.filter((x) => !seen.has(x.url || x.title))).slice(0, 200); }
    return { data: o, changed };
  }

  function storageKB() { let n = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(LS)) n += (k.length + (localStorage.getItem(k) || '').length) * 2; } } catch (e) {} return Math.round(n / 1024); }

  // ---------- 붙여넣기 적용 ----------
  function applyRaw(raw, origin) {
    if (!S.c) { msg('pasteMsg', '먼저 위에서 회사를 열어 주세요.', 'err'); return false; }
    if (String(raw).length > 600000) { msg('pasteMsg', '글이 너무 길어요(60만 자 초과). 한 부씩 붙여 넣어 주세요.', 'err'); return false; }
    const r = typeof raw === 'string' || !raw.sections ? normalize(raw, S.code) : { data: raw, warnings: [] };
    if (r.error) { msg('pasteMsg', r.error, 'err'); return false; }
    let data = r.data; let head = '적용했어요. 4번 탭에서 볼 수 있어요.';
    if (data.sections) {
      const old = S.qual && (!S.qual.ticker || S.qual.ticker === S.code) ? S.qual : null;
      const m = mergeQual(old, data); data = m.data;
      const ps = partStatus(data); const got = m.changed.map((id) => SEC[id].title);
      head = `${r.data.part && r.data.part !== 'FIX' ? r.data.part + ' ' : ''}항목 ${m.changed.length}개를 합쳤어요(다른 부는 그대로예요): ${got.slice(0, 8).join(', ')}${got.length > 8 ? ' 외' : ''}.`;
      const weak = weakIds(data); const doneParts = ps.filter((x) => x.missing + x.short === 0).length;
      head += `\n지금까지 6부 중 ${doneParts}부 완료. ${weak.length ? `짧거나 빠진 항목 ${weak.length}개가 남았어요(아래 표 참고).` : '모든 항목이 최소 분량을 넘었어요.'}`;
      if (m.changed.some((id) => data.sections[id].shorter_than_before)) head += '\n참고: 이전에 받은 글보다 절반 넘게 짧은 항목이 있어요. 답이 끊겼다면 제미나이에 "이어서"라고 해 주세요.';
    }
    const rec = { saved_at: new Date().toISOString(), data };
    const ok = lsSet('qual:' + S.code, rec);
    S.qual = data; S.qualSrc = '이 브라우저에 붙여 넣은 분석 · ' + rec.saved_at.slice(0, 16).replace('T', ' ');
    renderAll();
    msg('pasteMsg', (ok ? head : head + '\n주의: 브라우저 저장 공간이 부족해 저장하지 못했어요. 화면을 닫기 전에 \'파일로 내려받기\'를 눌러 주세요.') + (origin ? ' (' + origin + ')' : '') + (r.warnings.length ? '\n참고: ' + r.warnings.join('\n참고: ') : ''), !ok ? 'err' : r.warnings.length ? 'warn' : 'ok');
    return true;
  }

  // ---------- Gemini API (선택) ----------
  // 키는 기본으로 이 탭의 메모리에만 둔다. "기억하기"를 켰을 때만 localStorage(drd:gemkey)에 둔다.
  let memKey = '';
  function getKey() { return ($('gemKey').value || '').trim() || memKey; }
  async function pickModel(key) {
    try {
      const r = await J('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': key }, cache: 'no-store' });
      const ms = (r.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent'))
        .map((m) => m.name).filter((n) => /gemini/.test(n) && /flash/.test(n) && !/(lite|image|tts|live|audio|embed|exp)/.test(n));
      const ver = (n) => parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1] || '0');
      ms.sort((a, b) => ver(b) - ver(a) || (/preview/.test(a) - /preview/.test(b)));
      if (ms.length) return ms[0];
    } catch (e) { if (e.status === 400 || e.status === 403) throw e; }
    return 'models/gemini-flash-latest';
  }
  async function runGemini() {
    const key = getKey();
    if (!S.c) { msg('gemMsg', '먼저 회사를 열어 주세요.', 'err'); return; }
    if (!/^[A-Za-z0-9_\-]{20,}$/.test(key)) { msg('gemMsg', 'Gemini API 키를 넣어 주세요(보통 AIza로 시작해요).', 'err'); return; }
    memKey = key;
    if ($('gemRemember').checked) lsSet('gemkey', key); else lsDel('gemkey');
    const btn = $('btnGemRun'); btn.disabled = true;
    // 아직 안 받았거나 짧은 부를 차례로 요청하고, 끝에 남은 짧은 항목을 한 번 더 요청한다. 부마다 바로 합쳐 저장한다.
    const call = async (model, prompt) => {
      const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0.4, maxOutputTokens: 65536 } };
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/${model}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        const st = r.status, reason = (j.error && j.error.status) || '';
        const e = new Error(st === 400 && /key/i.test(JSON.stringify(j.error || {})) ? '키가 맞지 않아요. 키를 다시 확인해 주세요.'
          : st === 429 ? '오늘 무료 사용 한도를 넘었거나 너무 자주 요청했어요. 잠시 뒤 다시 하거나 채팅으로 해 주세요. 이미 받은 부는 저장돼 있어요.'
          : st === 403 ? '이 키로는 Gemini API를 쓸 수 없어요(권한·지역 제한).' : `제미나이 요청이 실패했어요 (${st} ${reason}).`); e.api = true; throw e;
      }
      const cand = (j.candidates || [])[0] || {};
      const text = ((cand.content && cand.content.parts) || []).map((p) => p.text || '').join('');
      const chunks = ((cand.groundingMetadata || {}).groundingChunks || []).map((g) => g.web).filter(Boolean);
      return { text, chunks };
    };
    try {
      const model = await pickModel(key); const mname = model.replace('models/', '');
      const todo = partStatus(S.qual && S.qual.sections ? S.qual : null).filter((r) => r.missing + r.short > 0).map((r) => r.id);
      const jobs = todo.map((id) => [id, null]);
      let done = 0;
      const runJob = async (pid, ids) => {
        msg('gemMsg', `${pid === 'FIX' ? '짧은 항목 다시 요청' : pid + ' 요청'} 중이에요(부마다 1~4분)… ${done}/${jobs.length} 완료`, '');
        const { text, chunks } = await call(model, buildPartPrompt(pid, ids));
        const r2 = normalize(text, S.code);
        if (r2.error || !r2.data.sections) { $('pasteBox').value = text; throw new Error(`${pid} 답이 양식과 달라요. 오른쪽 위 칸에 답을 넣어 두었어요. ` + (r2.error || '')); }
        const obj = Object.assign({}, r2.data, { model: mname, part: r2.data.part || pid });
        if (chunks.length) obj.sources = (obj.sources || []).concat(chunks.map((w) => ({ title: w.title || w.uri, url: safeUrl(w.uri) }))).slice(0, 60);
        applyRaw(obj, mname); done++;
      };
      for (const [pid] of jobs) await runJob(pid);
      const weak = weakIds(S.qual && S.qual.sections ? S.qual : null);
      if (weak.length) { jobs.push(['FIX']); await runJob('FIX', weak.slice(0, 8)); }
      const left = weakIds(S.qual).length;
      msg('gemMsg', `완료했어요 (${mname}). ${left ? `아직 짧거나 빠진 항목 ${left}개가 있어요. 한 번 더 누르면 이어서 요청해요.` : '모든 항목을 받았어요. 4번 탭에서 볼 수 있어요.'}`, left ? 'warn' : 'ok');
    } catch (e) {
      msg('gemMsg', e.api || /양식/.test(e.message) ? e.message : e.status === 400 || e.status === 403 ? '키가 맞지 않거나 이 키로는 Gemini API를 쓸 수 없어요.' : '제미나이에 연결하지 못했어요. 인터넷 연결을 확인하거나 채팅 방식으로 해 주세요.', 'err');
    } finally { btn.disabled = false; }
  }

  // ---------- 이벤트 ----------
  function switchTab(t) {
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === t));
    document.querySelectorAll('main .panel').forEach((p) => p.classList.toggle('hidden', p.id !== 'p-' + t));
    document.body.classList.toggle('tab-qual', t === 'qual');  // 리포트 탭: 머리말을 고정하지 않아 위로 올라가게
    document.body.classList.toggle('tab-list', t === 'list'); if (t === 'list') renderList();
    try { history.replaceState(null, '', location.search + '#' + t); } catch (e) {}
  }
  function on(id, ev, fn) { const el = $(id); if (el) el.addEventListener(ev, fn); }  // 없는 칸은 건너뜀
  function bind() {
    ['epsT', 'epsQ'].forEach((id) => $(id).addEventListener('change', () => { if (S.c) renderCharts(); }));
    on('tabs', 'click', (e) => { const b = e.target.closest('button'); if (b) switchTab(b.dataset.tab); });
    on('recent', 'click', (e) => { const b = e.target.closest('button[data-code]'); if (b) openCode(b.dataset.code); });
    on('doneList', 'click', (e) => { const b = e.target.closest('button[data-code]'); if (b) openCode(b.dataset.code); });
    on('listBody', 'click', async (e) => { const b = e.target.closest('button[data-code]'); if (!b) return; switchTab('qual'); window.scrollTo(0, 0); await openCode(b.dataset.code); });
    on('listFilter', 'input', renderList);
    on('searchForm', 'submit', (e) => { e.preventDefault(); const code = findCode($('searchInput').value); if (code) { $('searchInput').value = ''; openCode(code); } else banner('그 이름이나 코드의 종목을 우리 대시보드 목록에서 찾지 못했어요.', true); });
    on('finSeg', 'click', (e) => { const b = e.target.closest('button'); if (b && S.c) renderFin(b.dataset.f); });
    on('partsTable', 'click', (e) => { const b = e.target.closest('button[data-copy]'); if (!b || !S.c) return; copyPrompt(buildPartPrompt(b.dataset.copy), b, b.textContent); });
    on('btnFix', 'click', () => { if (!S.c || !S.qual) return; const w = weakIds(S.qual).slice(0, 8); if (!w.length) return; copyPrompt(buildPartPrompt('FIX', w), $('btnFix'), '빠진·짧은 항목 다시 요청 복사'); });
    on('btnShowPrompt', 'click', () => { if (!$('promptBox').value && S.c) $('promptBox').value = buildPartPrompt('P1'); $('promptBox').classList.toggle('hidden'); });
    on('btnApply', 'click', () => { const raw = $('pasteBox').value; if (!raw.trim()) { msg('pasteMsg', '붙여 넣은 글이 없어요.', 'err'); return; } applyRaw(raw); });
    on('fileIn', 'change', async (e) => { const f = e.target.files && e.target.files[0]; if (!f) return; if (f.size > 300000) { msg('pasteMsg', '파일이 너무 커요(300KB 초과).', 'err'); return; } const t = await f.text(); $('pasteBox').value = t; applyRaw(t, '파일 ' + f.name); e.target.value = ''; });
    on('btnDownload', 'click', async () => {
      if (!S.qual) { msg('pasteMsg', '내려받을 분석이 없어요. 먼저 붙여 넣어 주세요.', 'err'); return; }
      const out = Object.assign({ saved_at: new Date().toISOString() }, S.qual);
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify((window.DRLock && window.DRLock.hasKey()) ? await window.DRLock.seal(out) : out, null, 2)], { type: 'application/json' })); a.download = S.code + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    on('btnClear', 'click', async () => { if (!S.code) return; lsDel('qual:' + S.code); try { localStorage.removeItem('dr_qual_' + S.code); } catch (e) {} await loadQual(S.code); renderAll(); msg('pasteMsg', S.qual ? '이 브라우저의 분석을 지웠어요. 저장소 공유본이 있어 그것을 보여 줘요.' : '이 브라우저의 분석을 지웠어요.', 'ok'); });
    on('btnGemRun', 'click', runGemini);
    on('btnGemForget', 'click', () => { memKey = ''; $('gemKey').value = ''; $('gemRemember').checked = false; lsDel('gemkey'); msg('gemMsg', '키를 지웠어요.', 'ok'); });
  }

  async function init() {
    if (window.DRLock) await window.DRLock.ready;  // 비밀번호를 넣기 전에는 아무것도 읽지 않는다
    bind();
    // 예전 v3 화면이 'gemini_api_key'로 저장해 둔 키: 사용자가 저장을 고른 것이므로 새 이름으로 옮기고 옛 이름은 지운다.
    try { const old = localStorage.getItem('gemini_api_key'); if (old) { lsSet('gemkey', old); localStorage.removeItem('gemini_api_key'); } } catch (e) {}
    const saved = $('gemKey') ? lsGet('gemkey') : null; if (saved) { memKey = saved; $('gemKey').value = saved; $('gemRemember').checked = true; }
    const h = (location.hash || '').slice(1); if (h && document.getElementById('p-' + h)) switchTab(h);
    await loadList(); renderRecent();
    if (AUTO) {
      try { S.queue = await J('queue.json?v=' + H()); } catch (e) { S.queue = null; }
      // 새 원고는 queue.json(암호문)을 고치지 않고 queue.d/<코드>.json({code, head}, 암호문) 한 조각만 더한다. config.js codes에 있는 코드만 찾아본다.
      const q = S.queue || (S.queue = { order: [], done: [], heads: {} }); q.done = q.done || []; q.heads = q.heads || {}; q.order = q.order || [];
      await Promise.all((CFG.codes || []).filter((c) => !q.done.includes(c)).map(async (c) => {
        try { const x = await J('queue.d/' + c + '.json?v=' + H()); if (x && x.code === c) { q.done.push(c); if (!q.order.includes(c)) q.order.push(c); if (x.head) q.heads[c] = x.head; } } catch (e) {}
      }));
      renderDone();
    }
    renderList();
    const code = (qs.get('code') || '').match(/^\d{5}[0-9A-Z]$/) ? qs.get('code') : (lsGet('last') || '005930');
    openCode(code);
  }
  init();
})();
