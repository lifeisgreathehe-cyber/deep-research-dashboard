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
  const LS = 'drd:';                       // 이 화면의 저장값 이름 앞머리(우리 대시보드 저장값과 겹치지 않게)
  const DEFAULT_CODES = ['002350', '102710', '014830', '005930'];
  const SCHEMA = 'dr-qual-1';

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
    return r.json();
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
    let local = lsGet('qual:' + code);
    if (!local) { // 예전 첫 화면(dr_qual_<코드>)에 붙여 넣은 것 옮기기
      try {
        const old = localStorage.getItem('dr_qual_' + code);
        if (old) { const r = normalize(old, code); if (r.data) { local = { saved_at: new Date().toISOString(), data: r.data }; lsSet('qual:' + code, local); } }
      } catch (e) {}
    }
    let shared = null;
    try {
      const raw = await J('qual/' + code + '.json?v=' + H()); const r = normalize(JSON.stringify(raw), code); if (r.data) shared = { saved_at: raw.saved_at || raw.asof || '', data: r.data }; } catch (e) {}
    if (local && (!shared || String(local.saved_at) >= String(shared.saved_at))) { S.qual = local.data; S.qualSrc = '이 브라우저에 붙여 넣은 분석 · ' + String(local.saved_at).slice(0, 16).replace('T', ' '); }
    else if (shared) { S.qual = shared.data; S.qualSrc = '저장소 공유본(qual/' + code + '.json)' + (shared.saved_at ? ' · ' + String(shared.saved_at).slice(0, 16).replace('T', ' ') : ''); }
    else { S.qual = null; S.qualSrc = ''; }
  }

  // 제미나이 답변 → 검증된 정성 분석 객체
  const TEXT_FIELDS = [['summary', '한 줄 요약'], ['business', '사업 구조와 돈 버는 방식'], ['products', '주요 제품·서비스'], ['industry', '산업 구조·경쟁'], ['moat', '경제적 해자 (버핏)'], ['fisher', '성장성·경영진 (피셔)'], ['lynch', '사이클·종류 (린치)'], ['management', '경영진·지배구조·주주환원'], ['outlook', '전망'], ['opinion', '투자 판단']];
  const LIST_FIELDS = [['catalysts', '투자 포인트'], ['risks', '핵심 리스크'], ['signals', '확인할 신호(매수·매도)']];
  const LIST_FIELDS2 = [['evidence', '판단의 근거'], ['counter_evidence', '반대 근거'], ['moat_strong', '경쟁사가 쉽게 따라올 수 없는 점'], ['moat_weak', '약해지고 있는 점'], ['drivers', '1~3년 실적을 좌우할 변수'], ['wrong_if', '이 판단이 틀릴 수 있는 경우'], ['unverified', '확인 못 한 내용']];
  const NUM_KEYS = /^(price|per|pbr|roe|eps|bps|revenue|sales|op|ni|mcap|market_cap|net_cash|debt|financials|quant|numbers|fair_value|target_price)$/i;
  const KNOWN = new Set(['schema', 'ticker', 'code', 'name', 'asof', 'saved_at', 'model', 'scenarios', 'gurus', 'sources', 'product_table', 'earnings_change', 'confidence'].concat(TEXT_FIELDS.map((x) => x[0]), LIST_FIELDS.map((x) => x[0]), LIST_FIELDS2.map((x) => x[0])));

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
  function extractJson(raw) {
    let s = String(raw || '').replace(/^\uFEFF/, '').trim();
    const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i); if (fence) s = fence[1].trim();
    const a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a >= 0 && b <= a) return { err: 'JSON이 중간에 잘렸어요({ 로 시작했는데 } 로 끝나지 않아요). 제미나이 답변을 끝까지 복사했는지 확인하거나, "JSON만 다시 보내줘"라고 해 주세요.' };
    if (a < 0) return { err: '중괄호 { } 로 된 JSON을 찾지 못했어요. 제미나이 답변 중 { 로 시작해 } 로 끝나는 부분을 붙여 넣어 주세요.' };
    s = s.slice(a, b + 1);
    try { return { obj: JSON.parse(s) }; } catch (e1) {
      const fixed = repairStrings(s.replace(/[\u201C\u201D]/g, '"')).replace(/,\s*([}\]])/g, '$1');
      try { return { obj: JSON.parse(fixed), fixedNote: '글 안의 줄바꿈, 둥근 따옴표(“ ”), 끝의 쉼표를 자동으로 고쳐서 읽었어요.' }; } catch (e2) {
        const pos = (String(e1.message).match(/position (\d+)/) || [])[1];
        let where = '';
        if (pos) { const p = +pos; where = `\n문제 위치 근처: …${s.slice(Math.max(0, p - 30), p + 30).replace(/\s+/g, ' ')}…`; }
        return { err: 'JSON 형식이 맞지 않아요. 글 안에 큰따옴표(")가 그대로 들어갔거나, 따옴표가 빠졌거나, 글이 중간에 잘렸을 수 있어요. 제미나이에게 "글 안의 큰따옴표는 「 」로 바꿔서 JSON 전체를 다시 보내줘"라고 하면 대부분 해결돼요.' + where };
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
    const r = typeof raw === 'string' ? extractJson(raw) : { obj: raw };
    if (r.err) return { error: r.err };
    let o = r.obj;
    if (Array.isArray(o)) o = o[0];
    if (!o || typeof o !== 'object') return { error: 'JSON 안에 { "summary": … } 같은 칸이 없어요. 요청문의 양식대로 다시 받아 주세요.' };
    const warn = []; if (r.fixedNote) warn.push(r.fixedNote);
    const tk = str(o.ticker || o.code).replace(/^A/, '');
    if (tk && code && tk !== code) return { error: `이 분석은 종목코드 ${tk} 것이에요. 지금 화면은 ${code}예요. 위에서 ${tk} 회사를 연 뒤 다시 적용해 주세요.` };
    const d = { schema: SCHEMA, ticker: code || tk, name: str(o.name, 100), asof: str(o.asof, 20), model: str(o.model, 60) };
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
    const hasText = TEXT_FIELDS.some(([k]) => d[k]) || LIST_FIELDS.concat(LIST_FIELDS2).some(([k]) => d[k]) || d.product_table || d.earnings_change;
    if (!hasText) return { error: '분석 글이 하나도 없어요. summary, business, moat 같은 칸에 글이 들어 있어야 해요. 요청문의 양식대로 다시 받아 주세요.' };
    if (/<\s*(script|iframe|img|svg|on\w+=)/i.test(JSON.stringify(o))) warn.push('글 안에 HTML 태그가 있었어요. 실행하지 않고 글자로만 보여 줘요.');
    return { data: d, warnings: warn };
  }

  // ---------- 그리기 ----------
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

    renderOverview(); renderFin('annual'); renderCharts(); renderVal(price); renderQual(); renderGurus(); renderSources(pTime);
    if (!v) banner('이 회사는 업종 가치평가 자료(시세·PER·시나리오)가 아직 없어요. 공시 실적과 뉴스는 아래에서 볼 수 있어요.');
  }

  function renderOverview() {
    const c = S.c, q = S.qual || {};
    const cover = (c.manual && c.manual.cover) || {};
    const deep = (c.src && c.src.deep) || {};
    const mAsof = c.manual && c.manual.asof ? ` (${c.manual.asof} 작성, 이후 숫자는 위 자동 숫자가 맞아요)` : '';
    const ours = (t, from) => t ? `<div class="item"><div class="t">우리 대시보드 판단 <span class="badge blue">기존 대시보드</span></div>${para(t)}<div class="src">출처: ${esc(from)}</div></div>` : '';
    const gem = (t) => t ? `<div class="item"><div class="t">제미나이 분석 <span class="badge amber">제미나이</span></div>${para(t)}</div>` : '';
    $('ovBiz').innerHTML = gem(q.summary || q.business) + (ours(cover.overview, '우리 대시보드 리포트 원고' + mAsof) || ours(deep.products, '우리 대시보드 업종 심층 원고') || '<p class="muted">아직 원고가 없어요. 6번 탭에서 제미나이 분석을 붙여 넣으면 여기에 나와요.</p>');
    $('ovOutlook').innerHTML = gem(q.outlook) + (ours(cover.outlook, '우리 대시보드 리포트 원고' + mAsof) || (q.outlook ? '' : '<p class="muted">전망 원고가 없어요.</p>'));
    $('ovOpinion').innerHTML = gem(q.opinion) + (ours(cover.opinion, '우리 대시보드 리포트 원고' + mAsof) || (q.opinion ? '' : '<p class="muted">투자 판단 원고가 없어요.</p>'));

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
    $('valGem').innerHTML = gs.length ? `<table><thead><tr><th>시나리오</th><th>확률</th><th>적정가</th><th class="l">핵심 가정</th></tr></thead><tbody>${gs.map((s) => `<tr class="est"><td>${esc(s.label)}</td><td>${fin(s.prob) ? pct(s.prob, 0) : '–'}</td><td>${fin(s.price) ? won(s.price) : '–'}${fin(s.price) && fin(price) ? ` <span class="muted">(${pct((s.price / price - 1) * 100, 0)})</span>` : ''}</td><td class="l">${esc(s.note)}</td></tr>`).join('')}</tbody></table><p class="note">제미나이가 낸 숫자예요. 위의 자동 계산과 다를 수 있고, 자동 숫자를 바꾸지 않아요.</p>` : '<p class="muted">제미나이 분석에 시나리오가 없어요.</p>';
  }

  function renderQual() {
    const q = S.qual;
    if (!q) { $('qualHead').innerHTML = '아직 붙여 넣은 제미나이 분석이 없어요. <b>6. 제미나이 연결</b> 탭에서 요청문을 복사해 제미나이에 붙여 넣고, 답을 다시 붙여 넣어 주세요.'; $('qualBody').innerHTML = ''; return; }
    $('qualHead').innerHTML = `<span class="badge amber">제미나이 분석</span> ${esc(S.qualSrc)}${q.asof ? ' · 작성 기준일 ' + esc(q.asof) : ''}${q.model ? ' · ' + esc(q.model) : ''}`;
    let h = '';
    const card = (label, inner) => `<div class="card"><h2>${esc(label)}</h2>${inner}</div>`;
    const ul = (l) => `<ul class="txt list">${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
    const T = (k) => q[k] ? card(TEXT_FIELDS.find((x) => x[0] === k)[1], `<div class="txt">${para(q[k])}</div>`) : '';
    h += T('summary') + T('business');
    if (q.product_table) h += card('주요 제품별 쓰임새·만드는 방식·비중·고객·경쟁사', `<div class="tablewrap"><table><thead><tr><th>제품</th><th class="l">쓰임새</th><th class="l">만드는 방식</th><th>매출 비중</th><th class="l">주요 고객</th><th class="l">경쟁사</th></tr></thead><tbody>${q.product_table.map((r) => `<tr><td class="l"><b>${esc(r.product)}</b></td><td class="l">${esc(r.use)}</td><td class="l">${esc(r.how_made)}</td><td>${esc(r.share)}</td><td class="l">${esc(r.customers)}</td><td class="l">${esc(r.competitors)}</td></tr>`).join('')}</tbody></table></div>`);
    h += T('products') + T('industry');
    const ec = q.earnings_change;
    if (ec) { const vb = /구조/.test(ec.verdict) && /일시/.test(ec.verdict) ? 'gray' : /구조/.test(ec.verdict) ? 'red' : /일시/.test(ec.verdict) ? 'blue' : 'gray';
      h += card('최근 실적이 변한 이유' + (ec.period ? ' (' + ec.period + ')' : ''), `<div class="grid3">${[['판매량', ec.volume], ['가격', ec.price], ['원가', ec.cost]].map(([a, b]) => `<div class="item"><div class="t">${a}</div><div class="txt">${para(b || '–')}</div></div>`).join('')}</div>${ec.verdict || ec.reason ? `<div class="item"><div class="t">판단 ${ec.verdict ? `<span class="badge ${vb}">${esc(ec.verdict)}</span>` : ''}</div><div class="txt">${para(ec.reason)}</div></div>` : ''}`); }
    if (q.moat_strong || q.moat_weak) h += `<div class="grid2">${card('경쟁사가 쉽게 따라올 수 없는 점', q.moat_strong ? ul(q.moat_strong) : '<p class="muted">–</p>')}${card('약해지고 있는 점', q.moat_weak ? ul(q.moat_weak) : '<p class="muted">–</p>')}</div>`;
    for (const k of ['moat', 'fisher', 'lynch', 'management', 'outlook']) h += T(k);
    if (q.drivers || q.wrong_if) h += `<div class="grid2">${card('1~3년 실적을 좌우할 변수', q.drivers ? ul(q.drivers) : '<p class="muted">–</p>')}${card('이 판단이 틀릴 수 있는 경우', q.wrong_if ? ul(q.wrong_if) : '<p class="muted">–</p>')}</div>`;
    if (q.confidence) h += card('판단의 확신 정도', `<div class="txt"><span class="badge ${/높/.test(q.confidence.level) ? 'green' : /낮/.test(q.confidence.level) ? 'red' : 'amber'}">${esc(q.confidence.level || '–')}</span>${para(q.confidence.reason)}</div>`);
    h += T('opinion');
    if (q.evidence || q.counter_evidence) h += `<div class="grid2">${card('판단의 근거', q.evidence ? ul(q.evidence) : '<p class="muted">–</p>')}${card('반대 근거', q.counter_evidence ? ul(q.counter_evidence) : '<p class="muted">–</p>')}</div>`;
    const lists = LIST_FIELDS.filter(([k]) => q[k]);
    if (lists.length) h += `<div class="grid3">${lists.map(([k, label]) => `<div class="card"><h2>${esc(label)}</h2><ul class="txt list">${q[k].map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>`).join('')}</div>`;
    if (q.unverified) h += card('확인 못 한 내용', ul(q.unverified));
    if (q.sources && q.sources.length) h += `<div class="card"><h2>제미나이가 밝힌 출처</h2><ul class="txt list">${q.sources.map((s) => `<li>${s.date ? `<span class="muted">${esc(s.date)}</span> ` : ''}${link(s.url, s.title || s.url)}</li>`).join('')}</ul></div>`;
    $('qualBody').innerHTML = h;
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
        <div style="text-align:right"><div class="muted">제미나이 점수</div><div class="score" style="color:#92400e">${g && fin(g.score) ? nf(g.score, 1) + ' / 5' : '–'}</div></div></div>
        ${list.map((x) => `<div class="check"><span class="ic ${x.ok ? 'ok' : 'no'}">${x.ok ? '✓' : '✗'}</span><div>${esc(x.name)} <b>${esc(x.val)}</b>${x.note ? `<div class="note">${esc(x.note)}</div>` : ''}</div></div>`).join('') || '<p class="muted">자동 점검 자료가 없어요.</p>'}
        ${g && g.reason ? `<div class="item" style="margin-top:10px"><div class="t">제미나이 판단 <span class="badge amber">제미나이</span></div>${para(g.reason)}</div>` : ''}</div>`;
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

  // ---------- 제미나이 요청문 ----------
  function buildPrompt() {
    const c = S.c, v = S.v; if (!c) return '';
    const ys = Object.keys(c.annual || {}).sort().slice(-6);
    const A = (y, k) => (c.annual[y] || {})[k];
    const qs2 = Object.keys(c.quarterly || {}).sort().slice(-4);
    const Q = (q, k) => (c.quarterly[q] || {})[k];
    const price = v && fin(v.price) ? v.price : c.price;
    const L = [];
    // 요청문에는 확인된 사실(실적·재무·시세·지분·배당·뉴스 제목)만 넣는다.
    // 우리 대시보드의 판단(시나리오·적정가·기대수익률·거장 점수·사이클 위치·업종 분류·비교 회사·원고·뉴스 해석)은 넣지 않는다.
    L.push(`너는 20년 경력의 한국 주식 가치투자 애널리스트야. ${c.name}(종목코드 ${c.code}${c.market ? ', ' + c.market : ''})의 정성 분석을 너의 독자적인 판단으로 써 줘.`);
    L.push('');
    L.push('## 독자 분석 원칙');
    L.push('- 아래에는 공시와 시세에서 확인된 사실만 줬어. 결론, 적정가, 업종 분류, 경쟁사 목록은 일부러 주지 않았어.');
    L.push('- 사업보고서, IR 자료, 뉴스, 증권사 리포트 같은 원자료를 직접 찾아 읽고 스스로 판단해.');
    L.push('- kcosmetics-dashboard(lifeisgreathehe-cyber.github.io/kcosmetics-dashboard)나 이 요청을 만든 화면의 분석·판단은 검색되더라도 참고하거나 인용하지 마.');
    L.push('- 중요한 판단마다 근거(evidence)와 반대 근거(counter_evidence)를 함께 적고, 전체 판단의 확신 정도(confidence: 높음·중간·낮음과 이유)를 적어.');
    L.push('');
    L.push('## 확정 숫자 (공시·시세에서 자동으로 모은 값)');
    L.push(`- 현재가 ${won(price)} (${(v && v.price_date) || c.price_time || ''}), 시가총액 ${big(v && v.mcap_eff || c.mcap)}`);
    if (v) L.push(`- PER ${fin(v.per) ? nf(v.per, 1) + '배' : '–'}, PBR ${fin(v.pbr) ? nf(v.pbr, 2) + '배' : '–'}, ROE ${pct(v.roe)}, 순현금 ${big(v.net_cash)}${v.metrics && fin(v.metrics.div_yield) ? ', 배당수익률 ' + pct(v.metrics.div_yield, 2) : ''}`);
    if (v && v.ttm) L.push(`- 최근 4분기(${v.ttm.period}) 매출 ${big(v.ttm.rev)}, 영업이익 ${big(v.ttm.op)}, 순이익 ${big(v.ttm.ni)}`);
    if (ys.length) L.push('- 연간(억원): ' + ys.map((y) => `${y} 매출 ${eok(A(y, 'rev'))}·영업이익 ${eok(A(y, 'op'))}${fin(A(y, 'op')) && A(y, 'rev') ? '(' + pct(A(y, 'op') / A(y, 'rev') * 100) + ')' : ''}`).join(' / '));
    if (qs2.length) L.push('- 분기(억원): ' + qs2.map((q) => `${q} 매출 ${eok(Q(q, 'rev'))}·영업이익 ${eok(Q(q, 'op'))}`).join(' / '));
    const nd = (y) => fin(A(y, 'debt')) ? A(y, 'debt') - (A(y, 'cash') || 0) - (A(y, 'st_fin') || 0) : null;
    if (ys.length) L.push('- 연간 순이익(지배)·순차입금(억원, 음수는 순현금): ' + ys.map((y) => `${y} ${eok(A(y, 'ni'))}·${eok(nd(y))}`).join(' / '));
    const dv = c.dividends || {}; const dys = Object.keys(dv).sort().slice(-3);
    if (dys.length) L.push('- 주당 배당: ' + dys.map((y) => `${y} ${won(dv[y].dps)}`).join(', '));
    if (c.holders && c.holders.list) L.push(`- 최대주주 및 특수관계인 ${pct(c.holders.total, 2)}: ` + c.holders.list.slice(0, 3).map((h) => `${h.nm} ${pct(h.pct, 2)}`).join(', '));
    const news = (c.news || []).slice(0, 8);
    if (news.length) { L.push('- 최근 뉴스(제목·날짜·언론사만, 해석은 직접):'); news.forEach((n) => L.push(`  · ${n.date} ${n.title} (${n.office || ''})`)); }
    if (c.ir && c.ir[0]) L.push(`- 최근 IR 자료: ${c.ir[0].date} ${c.ir[0].title}`);
    L.push('');
    L.push('## 분석 기준 (반드시 지켜 줘)');
    L.push('1. 이 회사를 처음 보는 사람도 이해하도록, 무엇을 만들어 누구에게 팔고 어떻게 돈을 버는지부터 설명해 줘(business). 피상적이고 의미 없는 숫자나 문장 나열은 하지 마.');
    L.push('2. 주요 제품마다 쓰임새, 만드는 방식, 매출 비중, 주요 고객과 경쟁사를 적어 줘(product_table, 제품 하나가 한 줄).');
    L.push('3. 최근 실적이 변한 이유를 판매량, 가격, 원가로 나누고, 일시적인지 구조적인지 판단해 줘(earnings_change. verdict는 "일시적", "구조적", "섞여 있음" 중 하나).');
    L.push('4. 경쟁사가 쉽게 따라올 수 없는 점(moat_strong)과 약해지고 있는 점(moat_weak)을 근거와 함께 적어 줘.');
    L.push('5. 앞으로 1~3년 실적을 좌우할 변수(drivers)와, 이 판단이 틀릴 수 있는 경우(wrong_if)를 적어 줘.');
    L.push('6. 최신 사업보고서, IR 자료, 뉴스를 구글 검색으로 확인하고, 근거 문장 끝 괄호에 출처와 날짜를 적어 줘(예: (3분기 실적발표 자료, 2026-10-29)). 확인한 자료는 sources에 date와 함께 넣어. 확인하지 못한 내용은 지어내지 말고 "확인 못 함"이라고 적고 unverified에도 넣어 줘.');
    L.push("7. 실적과 주가 숫자(매출·이익·이익률·PER·주가·시가총액 등)는 위 '확정 숫자' 목록의 값만 써 줘. 목록에 없는 실적·주가 숫자는 만들지 마. 점유율·판매량·생산능력 같은 사업 숫자는 6번처럼 출처와 날짜를 달면 써도 돼. scenarios의 price만 예외로 너의 추정이며, 화면에 '제미나이 추정'으로 따로 표시돼.");
    L.push('- 쉬운 한국어 문장으로, 글 칸은 3~8문장. 칸 이름과 구조(JSON 양식)는 바꾸지 마.');
    L.push('');
    L.push('## JSON이 깨지지 않게');
    L.push('- 글 안에서 줄을 바꿀 때는 엔터 대신 \\n 을 써. 글 안에 큰따옴표(")가 필요하면 작은따옴표(\')나 「 」를 써.');
    L.push('- 마지막 항목 뒤에는 쉼표를 붙이지 마. 답이 길어 중간에 끊기면 이어 쓰지 말고 JSON 전체를 처음부터 다시 보내.');
    L.push('');
    L.push('## 답변 형식: 아래 JSON 하나만 보내. 앞뒤 설명이나 ``` 표시는 붙이지 마.');
    L.push(JSON.stringify({
      schema: SCHEMA, ticker: c.code, name: c.name, asof: new Date().toISOString().slice(0, 10),
      summary: '한두 문장 요약', business: '무엇을 만들어 누구에게 팔고 어떻게 돈을 버는지(부문별 매출 비중 포함)',
      product_table: [{ product: '제품 이름', use: '어디에 쓰이는지', how_made: '어떻게 만드는지', share: '매출 비중(예: 45%, 출처 연도)', customers: '주요 고객', competitors: '경쟁사' }],
      earnings_change: { period: '비교 기간(예: 2026년 1~3분기 vs 전년)', volume: '판매량 변화와 이유', price: '가격 변화와 이유', cost: '원가 변화와 이유', verdict: '일시적 / 구조적 / 섞여 있음', reason: '그렇게 판단한 근거' },
      industry: '산업 구조·경쟁사·점유율', moat: '경제적 해자 종합(버핏 관점)',
      moat_strong: ['경쟁사가 쉽게 따라올 수 없는 점과 근거'], moat_weak: ['약해지고 있는 점과 근거'],
      fisher: '성장 잠재력·R&D·경영진(피셔 관점)', lynch: '어떤 종류의 주식인지·사이클 위치(린치 관점)',
      management: '지배구조·주주환원', outlook: '1~3년 전망',
      drivers: ['1~3년 실적을 좌우할 변수'], wrong_if: ['이 판단이 틀릴 수 있는 경우'], opinion: '투자 판단과 이유',
      evidence: ['투자 판단의 핵심 근거(출처, 날짜)'], counter_evidence: ['그 판단에 반대되는 근거(출처, 날짜)'], confidence: { level: '높음 / 중간 / 낮음', reason: '확신 정도의 이유' },
      catalysts: ['투자 포인트'], risks: ['핵심 리스크'], signals: ['비중을 늘리거나 줄일 확인 신호'], unverified: ['확인 못 한 내용'],
      gurus: { buffett: { score: 3, reason: '1~5점 이유' }, fisher: { score: 3, reason: '' }, lynch: { score: 3, reason: '' } },
      scenarios: [{ label: '비관', prob: 30, price: 0, note: '가정' }, { label: '기준', prob: 50, price: 0, note: '' }, { label: '낙관', prob: 20, price: 0, note: '' }],
      sources: [{ title: '출처 이름', date: '2026-10-29', url: 'https://…' }],
    }, null, 1));
    return L.join('\n');
  }

  // ---------- 붙여넣기 적용 ----------
  function applyRaw(raw, origin) {
    if (!S.c) { msg('pasteMsg', '먼저 위에서 회사를 열어 주세요.', 'err'); return false; }
    if (String(raw).length > 300000) { msg('pasteMsg', '글이 너무 길어요(30만 자 초과). 제미나이 답변의 JSON 부분만 붙여 넣어 주세요.', 'err'); return false; }
    const r = normalize(raw, S.code);
    if (r.error) { msg('pasteMsg', r.error, 'err'); return false; }
    const rec = { saved_at: new Date().toISOString(), data: r.data };
    const ok = lsSet('qual:' + S.code, rec);
    S.qual = r.data; S.qualSrc = '이 브라우저에 붙여 넣은 분석 · ' + rec.saved_at.slice(0, 16).replace('T', ' ');
    renderAll();
    msg('pasteMsg', (ok ? '적용했어요. 4번 탭에서 볼 수 있어요.' : '화면에는 적용했지만 브라우저 저장 공간이 부족해 저장하지 못했어요.') + (origin ? ' (' + origin + ')' : '') + (r.warnings.length ? '\n참고: ' + r.warnings.join('\n참고: ') : ''), r.warnings.length ? 'warn' : 'ok');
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
    const btn = $('btnGemRun'); btn.disabled = true; msg('gemMsg', '제미나이에 요청하는 중이에요(30초~2분)…', '');
    try {
      const model = await pickModel(key);
      const body = { contents: [{ role: 'user', parts: [{ text: buildPrompt() }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0.4 } };
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/${model}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), cache: 'no-store' });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        const st = r.status, reason = (j.error && j.error.status) || '';
        const t = st === 400 && /API_KEY|INVALID_ARGUMENT/.test(JSON.stringify(j.error || {})) && /key/i.test(JSON.stringify(j.error || {})) ? '키가 맞지 않아요. 키를 다시 확인해 주세요.'
          : st === 429 ? '오늘 무료 사용 한도를 넘었거나 너무 자주 요청했어요. 잠시 뒤 다시 하거나 채팅으로 해 주세요.'
          : st === 403 ? '이 키로는 Gemini API를 쓸 수 없어요(권한·지역 제한).' : `제미나이 요청이 실패했어요 (${st} ${reason}).`;
        msg('gemMsg', t, 'err'); return;
      }
      const cand = (j.candidates || [])[0] || {};
      const text = ((cand.content && cand.content.parts) || []).map((p) => p.text || '').join('');
      const r2 = normalize(text, S.code);
      if (r2.error) { $('pasteBox').value = text; msg('gemMsg', '제미나이 답이 양식과 달라요. 오른쪽 위 칸에 답을 넣어 두었어요.\n' + r2.error, 'err'); return; }
      const chunks = ((cand.groundingMetadata || {}).groundingChunks || []).map((g) => g.web).filter(Boolean);
      const obj = Object.assign({}, r2.data, { model: model.replace('models/', '') });
      if (chunks.length) { obj.sources = (obj.sources || []).concat(chunks.map((w) => ({ title: w.title || w.uri, url: w.uri }))).slice(0, 40); }
      $('pasteBox').value = JSON.stringify(obj, null, 2);
      applyRaw(obj, model.replace('models/', ''));
      msg('gemMsg', `완료했어요 (${model.replace('models/', '')}). 4번 탭에서 볼 수 있어요.`, 'ok');
    } catch (e) {
      msg('gemMsg', e.status === 400 || e.status === 403 ? '키가 맞지 않거나 이 키로는 Gemini API를 쓸 수 없어요.' : '제미나이에 연결하지 못했어요. 인터넷 연결을 확인하거나 채팅 방식으로 해 주세요.', 'err');
    } finally { btn.disabled = false; }
  }

  // ---------- 이벤트 ----------
  function switchTab(t) {
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === t));
    document.querySelectorAll('main .panel').forEach((p) => p.classList.toggle('hidden', p.id !== 'p-' + t));
    try { history.replaceState(null, '', location.search + '#' + t); } catch (e) {}
  }
  function bind() {
    ['epsT', 'epsQ'].forEach((id) => $(id).addEventListener('change', () => { if (S.c) renderCharts(); }));
    $('tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) switchTab(b.dataset.tab); });
    $('recent').addEventListener('click', (e) => { const b = e.target.closest('button[data-code]'); if (b) openCode(b.dataset.code); });
    $('searchForm').addEventListener('submit', (e) => { e.preventDefault(); const code = findCode($('searchInput').value); if (code) { $('searchInput').value = ''; openCode(code); } else banner('그 이름이나 코드의 종목을 우리 대시보드 목록에서 찾지 못했어요.', true); });
    $('finSeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && S.c) renderFin(b.dataset.f); });
    $('btnCopyPrompt').addEventListener('click', async () => {
      const p = buildPrompt(); if (!p) { msg('pasteMsg', '먼저 회사를 열어 주세요.', 'err'); return; }
      $('promptBox').value = p;
      try { await navigator.clipboard.writeText(p); $('btnCopyPrompt').textContent = '복사했어요 ✓'; setTimeout(() => { $('btnCopyPrompt').textContent = '요청문 복사'; }, 2000); }
      catch (e) { $('promptBox').classList.remove('hidden'); $('promptBox').select(); msg('pasteMsg', '자동 복사가 막혀 있어요. 아래 칸의 글을 Ctrl+C로 복사해 주세요.', 'warn'); }
    });
    $('btnShowPrompt').addEventListener('click', () => { $('promptBox').value = buildPrompt(); $('promptBox').classList.toggle('hidden'); });
    $('btnApply').addEventListener('click', () => { const raw = $('pasteBox').value; if (!raw.trim()) { msg('pasteMsg', '붙여 넣은 글이 없어요.', 'err'); return; } applyRaw(raw); });
    $('fileIn').addEventListener('change', async (e) => { const f = e.target.files && e.target.files[0]; if (!f) return; if (f.size > 300000) { msg('pasteMsg', '파일이 너무 커요(300KB 초과).', 'err'); return; } const t = await f.text(); $('pasteBox').value = t; applyRaw(t, '파일 ' + f.name); e.target.value = ''; });
    $('btnDownload').addEventListener('click', () => {
      if (!S.qual) { msg('pasteMsg', '내려받을 분석이 없어요. 먼저 붙여 넣어 주세요.', 'err'); return; }
      const out = Object.assign({ saved_at: new Date().toISOString() }, S.qual);
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })); a.download = S.code + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    $('btnClear').addEventListener('click', async () => { if (!S.code) return; lsDel('qual:' + S.code); try { localStorage.removeItem('dr_qual_' + S.code); } catch (e) {} await loadQual(S.code); renderAll(); msg('pasteMsg', S.qual ? '이 브라우저의 분석을 지웠어요. 저장소 공유본이 있어 그것을 보여 줘요.' : '이 브라우저의 분석을 지웠어요.', 'ok'); });
    $('btnGemRun').addEventListener('click', runGemini);
    $('btnGemForget').addEventListener('click', () => { memKey = ''; $('gemKey').value = ''; $('gemRemember').checked = false; lsDel('gemkey'); msg('gemMsg', '키를 지웠어요.', 'ok'); });
  }

  async function init() {
    bind();
    // 예전 v3 화면이 'gemini_api_key'로 저장해 둔 키: 사용자가 저장을 고른 것이므로 새 이름으로 옮기고 옛 이름은 지운다.
    try { const old = localStorage.getItem('gemini_api_key'); if (old) { lsSet('gemkey', old); localStorage.removeItem('gemini_api_key'); } } catch (e) {}
    const saved = lsGet('gemkey'); if (saved) { memKey = saved; $('gemKey').value = saved; $('gemRemember').checked = true; }
    const h = (location.hash || '').slice(1); if (h && document.getElementById('p-' + h)) switchTab(h);
    await loadList(); renderRecent();
    const code = (qs.get('code') || '').match(/^\d{5}[0-9A-Z]$/) ? qs.get('code') : (lsGet('last') || '005930');
    openCode(code);
  }
  init();
})();
