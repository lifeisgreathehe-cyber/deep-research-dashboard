/* 정성 분석을 애널리스트 리포트처럼 그리는 공용 모듈 (window.DRReport)
 * - 다른 화면(예: Claude 정성분석 대시보드)도 이 파일과 report.css만 가져다 쓰면 같은 모양이 된다.
 * - 모든 글은 먼저 escape 하고, 제목·표·목록·굵게·핵심 상자만 태그로 바꾼다(붙여 넣은 HTML은 실행되지 않음).
 * - 본문의 출처 괄호 "(OO 보도자료, 2026-11-04; …)"와 항목 끝 "@@출처" 목록은 본문에서 떼어 리포트 맨 끝 '참고 자료'로 모은다.
 * - 긴 문단은 2~3문장씩 끊어 줄을 띄운다.
 *
 * 쓰는 법:
 *   const html = DRReport.render({
 *     parts,            // [{id, title, sections:[{id, title}]}]  (parts.js의 DR_PARTS 형식)
 *     sections,         // {항목id: {body(마크다운), na_reason}}
 *     cover,            // 선택: {name, code, date, headline, by(쓴 쪽 이름, 기본 제미나이), summary, stats:[[이름, 값]], table:{cols, rows:[[이름, ...값]]}}
 *     extras,           // 선택: (partId) => 그 부 뒤에 붙일 HTML(이미 안전한 HTML)
 *     sources,          // 선택: [{title, date, url}]
 *     statusBadge,      // 선택: (항목id) => HTML 배지
 *   });
 *   DRReport.bindToc(container)  // 목차 버튼 → 해당 항목으로 스크롤(주소 # 를 쓰지 않음)
 */
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const safeUrl = (u) => { try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch (e) { return ''; } };

  // 출처 떼기: 항목 끝 @@출처 목록 + 본문 괄호 안 출처(날짜가 들어 있는 괄호)
  const CITE_RE = /\s*[（(]([^()（）]{2,200}?(?:19|20)\d{2}[-./]\d{1,2}(?:[-./]\d{1,2})?[^()（）]{0,120})[)）]/g;
  function splitCites(body) {
    const cites = [];
    let b = String(body || '').replace(/\r/g, '');
    const m = b.match(/^[ \t>#*_]*@@[ \t]*출처[^\n]*\n?([\s\S]*)$/m) || b.match(/^[ \t#*_]*(?:출처|참고 ?자료|Sources?)[ \t]*[:：]?[ \t*_]*\n((?:[ \t]*[-*•\d].*\n?)+)\s*$/m);
    if (m) {
      b = b.slice(0, m.index);
      m[1].split('\n').map((x) => x.replace(/^\s*([-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean).forEach((x) => cites.push(x));
    }
    b = b.replace(CITE_RE, (all, inner) => {
      // 숫자 설명 괄호(예: (2025년 41.1%))는 날짜 형식이 아니라 남는다. 출처로 보이는 것만 뗀다.
      inner.split(/\s*;\s*/).map((x) => x.trim()).filter(Boolean).forEach((x) => cites.push(x));
      return '';
    });
    return { body: b.trim(), cites };
  }

  function inline(t) {
    let h = esc(t);
    h = h.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
    h = h.replace(/(https?:\/\/[^\s<)）]+)/g, (u) => { const s = safeUrl(u.replace(/&amp;/g, '&')); return s ? `<a href="${esc(s)}" target="_blank" rel="noopener noreferrer">${u.length > 60 ? u.slice(0, 57) + '…' : u}</a>` : u; });
    return h;
  }
  // 긴 문단을 2~3문장씩 끊는다(소수점·약어는 공백이 없어 끊기지 않음)
  function paras(text) {
    const t = text.trim(); if (t.length < 220) return [t];
    const ss = t.split(/(?<=[.?!。])\s+(?=\S)/); if (ss.length < 3) return [t];
    const out = []; let cur = '';
    for (const s of ss) { cur = cur ? cur + ' ' + s : s; if (cur.length > 160 && (cur.match(/[.?!。](\s|$)/g) || []).length >= 2) { out.push(cur); cur = ''; } }
    if (cur) out.push(cur);
    return out;
  }
  function md(src) {
    const lines = String(src || '').split('\n'); const out = []; let i = 0;
    const isBlock = (t) => /^(#{1,6}\s|\||([-*•]|\d+[.)])\s|>)/.test(t);
    while (i < lines.length) {
      const t = lines[i].trim();
      if (!t) { i++; continue; }
      let m;
      if ((m = t.match(/^(#{1,6})\s+(.*)$/))) { const lv = Math.min(6, Math.max(4, m[1].length + 1)); out.push(`<h${lv}>${inline(m[2].replace(/#+\s*$/, '').replace(/\*\*/g, ''))}</h${lv}>`); i++; continue; }
      if (/^>/.test(t)) {
        const q = []; while (i < lines.length && /^>/.test(lines[i].trim())) { q.push(lines[i].trim().replace(/^>\s?/, '')); i++; }
        const txt = q.join(' ').replace(/^\**\s*핵심\s*[:：]\s*\**\s*/, '');
        out.push(`<div class="rp-key"><span class="rp-keylab">핵심</span>${inline(txt)}</div>`); continue;
      }
      if (/^\|/.test(t)) {  // 끝의 | 가 빠진 줄도 표로 본다
        const rows = []; while (i < lines.length && /^\|/.test(lines[i].trim())) { rows.push(lines[i].trim().replace(/\|?\s*$/, '|')); i++; }
        const cells = (r) => r.replace(/^\||\|$/g, '').split('|').map((x) => x.trim());
        const sep = (r) => /^\|?[\s:|-]+\|?$/.test(r) && /-/.test(r);
        const body = rows.filter((r) => !sep(r)); const hasHead = rows.length > 1 && !sep(rows[0]) && sep(rows[1]) && body.length > 0;
        if (!body.length) continue;  // 구분선만 있는 표는 건너뜀
        const head = hasHead ? cells(body.shift()) : null;
        const numCell = (x) => /^[-+−▲▼]?[\d,.]+\s*(%|배|원|억원|조원|만본|%p|x)?$/.test(x.replace(/\s*\(추정\)$/, ''));
        out.push(`<div class="rp-tablewrap"><table class="rp-table">${head ? `<thead><tr>${head.map((x) => `<th>${inline(x)}</th>`).join('')}</tr></thead>` : ''}<tbody>${body.map((r) => `<tr>${cells(r).map((x, ci) => `<td class="${ci && numCell(x) ? 'n' : ''}">${inline(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
        continue;
      }
      if (/^([-*•]|\d+[.)])\s+/.test(t)) {
        const ord = /^\d/.test(t); const items = [];
        while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) { items.push(lines[i].trim().replace(/^([-*•]|\d+[.)])\s+/, '')); i++; }
        out.push(`<${ord ? 'ol' : 'ul'} class="rp-list">${items.map((x) => `<li>${inline(x)}</li>`).join('')}</${ord ? 'ol' : 'ul'}>`); continue;
      }
      const buf = []; while (i < lines.length && lines[i].trim() && !isBlock(lines[i].trim())) { buf.push(lines[i].trim()); i++; }
      if (!buf.length) { buf.push(t); i++; }  // 어떤 규칙에도 안 맞는 줄: 그냥 문단으로(같은 줄에서 멈추지 않게)
      paras(buf.join(' ')).forEach((p) => out.push(`<p>${inline(p)}</p>`));
    }
    return out.join('');
  }
  const plain = (s, n) => { const t = splitCites(s).body.replace(/^\|.*$/gm, '').replace(/^#+\s*/gm, '').replace(/^>\s*(\**핵심\s*[:：]\s*\**)?/gm, '').replace(/\*\*/g, '').replace(/^[-*•]\s+/gm, '').replace(/\n{2,}/g, '\n').trim(); return n && t.length > n ? t.slice(0, n).replace(/\s\S*$/, '') + '…' : t; };

  function render(o) {
    const parts = o.parts || []; const secs = o.sections || {};
    const refs = []; const seen = new Set();
    const addRef = (r) => { const k = (r.url || r.title || '').trim(); if (!k || seen.has(k)) return; seen.add(k); refs.push(r); };
    let h = '<article class="rp">';
    const c = o.cover;
    let cv = '';
    if (c) {
      cv += `<header class="rp-cover" id="rp-cover"><div class="rp-cname">${esc(c.name)} <span>(${esc(c.code)})</span></div>${c.headline ? `<div class="rp-headline">${esc(c.headline)}</div>` : ''}<div class="rp-meta">${esc(c.date || '')} · ${esc(c.by || '제미나이')} 독자 분석 · 숫자는 공시·시세 자동 수집</div>`;
      cv += `<div class="rp-covergrid"><div class="rp-coverleft">${c.summary ? `<div class="rp-boxlab">개요</div>${md(splitCites(c.summary).body)}` : ''}</div>`;
      if (c.stats && c.stats.length) cv += `<table class="rp-stats"><tbody>${c.stats.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table>`;
      cv += '</div>';
      if (c.table && c.table.cols.length) cv += `<div class="rp-tablewrap"><table class="rp-table rp-fin"><thead><tr><th>항목(억원)</th>${c.table.cols.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${c.table.rows.map((r) => `<tr><td>${esc(r[0])}</td>${r.slice(1).map((x) => `<td class="n">${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
      cv += '</header>';
    }
    // 큰 목차(위에 붙어 있음): 누르면 그 장으로 바로 이동
    const chapLabel = (p, pi) => `${pi + 1} ${p.title}`;
    h += `<nav class="rp-bigtoc">${c ? '<button type="button" data-rp-go="cover">표지</button>' : ''}${parts.map((p, pi) => `<button type="button" data-rp-go="chap-${esc(p.id)}"${p.sections.some((s) => secs[s.id]) ? '' : ' class="off"'}><b>${pi + 1}</b> ${esc(p.title)}</button>`).join('')}<button type="button" data-rp-go="refs">참고 자료</button></nav>`;
    // 앞 펼침: 왼쪽 표지, 오른쪽 세부 목차
    h += `<div class="rp-spread rp-front">${cv}<details class="rp-toc" open><summary>세부 목차 (항목 ${Object.keys(secs).length}개 받음)</summary><ol>${parts.map((p, pi) => `<li><b>${esc(chapLabel(p, pi))}</b><ol>${p.sections.map((s, si) => secs[s.id] ? `<li><button type="button" data-rp-go="${esc(s.id)}">${pi + 1}.${si + 1} ${esc(s.title)}</button>${o.statusBadge ? o.statusBadge(s.id) : ''}</li>` : `<li class="rp-missing">${pi + 1}.${si + 1} ${esc(s.title)} <span>(아직 없음)</span></li>`).join('')}</ol></li>`).join('')}</ol></details></div>`;
    // 펼친 책처럼: 왼쪽 1장·오른쪽 2장, 그다음 3·4장, 5·6장
    h += '<div class="rp-spread">';
    parts.forEach((p, pi) => {
      const list = p.sections.filter((s) => secs[s.id]);
      h += `<section class="rp-page" id="rp-chap-${esc(p.id)}"><h2 class="rp-chaptitle"><span>${pi + 1}</span>${esc(p.title)}</h2>`;
      if (!list.length) h += '<p class="rp-na">이 장의 원고가 아직 없어요.</p>';
      list.forEach((s) => {
        const si = p.sections.indexOf(s); const x = secs[s.id];
        h += `<section class="rp-sec" id="rp-${esc(s.id)}"><h3>${pi + 1}.${si + 1} ${esc(x.title && x.title.length < 40 ? x.title : s.title)}${o.statusBadge ? o.statusBadge(s.id) : ''}</h3>`;
        if (!x.body && x.na_reason) h += `<p class="rp-na">해당 없음 — ${esc(splitCites(x.na_reason).body)}</p>`;
        else { const sc = splitCites(x.body); sc.cites.forEach((t) => addRef({ title: t })); h += md(sc.body); }
        h += '</section>';
      });
      if (o.extras) h += o.extras(p.id) || '';
      h += `<div class="rp-pageno">— ${pi + 1} —</div></section>`;
    });
    h += '</div>';
    (o.sources || []).forEach(addRef);
    if (refs.length) {
      h += `<section class="rp-refs" id="rp-refs"><h2 class="rp-chaptitle"><span>※</span>참고 자료 (${refs.length})</h2><ol>${refs.map((r) => { const u = safeUrl(r.url); const t = esc(r.title || r.url || ''); return `<li>${u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>` : inline(r.title || '')}${r.date ? ` <span>${esc(r.date)}</span>` : ''}</li>`; }).join('')}</ol></section>`;
    }
    return h + '</article>';
  }
  function bindToc(el) {
    if (!el || el.__rpBound) return; el.__rpBound = true;
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-rp-go]'); if (!b) return; const t = document.getElementById('rp-' + b.getAttribute('data-rp-go')); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  }
  window.DRReport = { render, bindToc, md, plain, splitCites };
})();
