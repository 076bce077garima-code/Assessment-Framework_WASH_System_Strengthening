/* WASH System Strength Assessment - single page app (no dependencies) */
(function () {
  'use strict';

  const STORE_KEY = 'wash_assessment_v1';
  const app = document.getElementById('app');

  let state = load() || {
    meta: { municipality: '', assessor: '', date: new Date().toISOString().slice(0, 10) },
    answers: {},   // indicatorId -> { level: 1|2|3, na: bool, evidence: '' }
    view: 'home',
    blockIdx: 0
  };

  function save() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
  function load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)); } catch (e) { return null; }
  }
  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ---------- scoring helpers ---------- */
  function allIndicators() {
    const out = [];
    WASH_DATA.blocks.forEach(b => b.attributes.forEach(a => a.indicators.forEach(i =>
      out.push({ block: b, attr: a, ind: i }))));
    return out;
  }
  const ALL = allIndicators();

  function answerOf(id) { return state.answers[id] || null; }

  function blockStats(b) {
    let answered = 0, scored = 0, pts = 0, total = 0, na = 0;
    b.attributes.forEach(a => a.indicators.forEach(i => {
      total++;
      const ans = answerOf(i.id);
      if (!ans) return;
      if (ans.na) { na++; answered++; return; }
      if (ans.level) {
        answered++; scored++;
        pts += (3 - ans.level); // L1=2, L2=1, L3=0
      }
    }));
    const pct = scored ? Math.round(100 * pts / (2 * scored)) : null;
    return { answered, total, scored, pts, pct, na };
  }

  function attrStatus(a) {
    let worst = 0, answered = 0, total = a.indicators.length, na = 0;
    a.indicators.forEach(i => {
      const ans = answerOf(i.id);
      if (!ans) return;
      answered++;
      if (ans.na) { na++; return; }
      worst = Math.max(worst, ans.level);
    });
    if (answered < total) return 'pending';
    if (na === total) return 'pending';
    if (worst >= 3) return 'weak';
    if (worst === 2) return 'emerging';
    return 'strong';
  }
  const STATUS_LABEL = { strong: 'Strong', emerging: 'Emerging', weak: 'Weak', pending: 'In progress' };

  function overall() {
    let scored = 0, pts = 0, answered = 0;
    ALL.forEach(x => {
      const ans = answerOf(x.ind.id);
      if (!ans) return;
      answered++;
      if (ans.na || !ans.level) return;
      scored++; pts += (3 - ans.level);
    });
    return { answered, scored, pct: scored ? Math.round(100 * pts / (2 * scored)) : null };
  }

  function weakIndicators() {
    return ALL.filter(x => {
      const ans = answerOf(x.ind.id);
      return ans && !ans.na && (ans.level === 2 || ans.level === 3);
    }).map(x => ({ ...x, level: state.answers[x.ind.id].level }));
  }

  function workplan() {
    const map = {};
    weakIndicators().forEach(w => {
      w.ind.activities.forEach(a => {
        if (!map[a.code]) map[a.code] = { code: a.code, title: a.title, inds: [] };
        map[a.code].inds.push({ id: w.ind.id, level: w.level });
      });
    });
    return Object.values(map).sort((x, y) =>
      y.inds.length - x.inds.length || x.code.localeCompare(y.code, undefined, { numeric: true }));
  }

  /* ---------- rendering ---------- */
  function render() {
    document.querySelectorAll('.tab').forEach(t =>
      t.classList.toggle('active', t.dataset.view === state.view));
    if (state.view === 'home') renderHome();
    else if (state.view === 'assess') renderAssess();
    else renderResults();
    window.scrollTo(0, 0);
    save();
  }

  function renderHome() {
    const o = overall();
    app.innerHTML = `
      <div class="card">
        <h2>Assess the strength of your WASH system</h2>
        <p class="muted">This tool guides your local government through the WASH system strength assessment,
        one indicator at a time. For each indicator, gather the evidence described under
        <b>How to verify</b>, then select the status level that matches what you found: Level 1 is the
        strongest status and Level 3 the weakest. Mark an indicator <b>Not applicable</b> only where it
        genuinely cannot apply to your municipality. Your progress is saved automatically in this browser,
        and the Results page turns every weak indicator into a prioritised workplan of implementation
        activities.</p>
        <div class="field-grid">
          <div class="field"><label for="fMun">Local government / municipality</label>
            <input id="fMun" value="${esc(state.meta.municipality)}" placeholder="e.g., Example Municipality"></div>
          <div class="field"><label for="fAss">Assessment team / assessor</label>
            <input id="fAss" value="${esc(state.meta.assessor)}" placeholder="e.g., WASH Unit"></div>
          <div class="field"><label for="fDate">Assessment date</label>
            <input id="fDate" type="date" value="${esc(state.meta.date)}"></div>
        </div>
        <div class="btn-row">
          <button class="btn" id="startBtn">${o.answered ? 'Continue assessment' : 'Start assessment'}</button>
          ${o.answered ? '<button class="btn secondary" id="resultsBtn">View results</button>' : ''}
          <button class="btn secondary" id="importBtn2">Import saved assessment</button>
        </div>
      </div>
      <h2 style="margin:6px 0 12px">The eight building blocks</h2>
      <div class="block-grid">
        ${WASH_DATA.blocks.map((b, i) => {
          const s = blockStats(b);
          return `<div class="block-card" data-b="${i}">
            <div class="block-num">Building block ${b.num}</div>
            <h3>${esc(b.title)}</h3>
            <div class="progress-track"><div class="progress-fill" style="width:${Math.round(100 * s.answered / s.total)}%"></div></div>
            <div class="progress-label">${s.answered} of ${s.total} indicators answered${s.pct !== null ? ' &middot; strength ' + s.pct + '%' : ''}</div>
          </div>`;
        }).join('')}
      </div>`;
    document.getElementById('fMun').oninput = e => { state.meta.municipality = e.target.value; save(); };
    document.getElementById('fAss').oninput = e => { state.meta.assessor = e.target.value; save(); };
    document.getElementById('fDate').oninput = e => { state.meta.date = e.target.value; save(); };
    document.getElementById('startBtn').onclick = () => { state.view = 'assess'; render(); };
    const rb = document.getElementById('resultsBtn');
    if (rb) rb.onclick = () => { state.view = 'results'; render(); };
    document.getElementById('importBtn2').onclick = importJson;
    document.querySelectorAll('.block-card').forEach(c =>
      c.onclick = () => { state.blockIdx = +c.dataset.b; state.view = 'assess'; render(); });
  }

  function renderAssess() {
    const b = WASH_DATA.blocks[state.blockIdx];
    app.innerHTML = `
      <div class="assess-layout">
        <div class="side"><div class="card">
          ${WASH_DATA.blocks.map((bl, i) => {
            const s = blockStats(bl);
            const done = s.answered === s.total;
            return `<button class="side-item ${i === state.blockIdx ? 'active' : ''} ${done ? 'done' : ''}" data-b="${i}">
              <span class="side-dot">${done ? '✓' : bl.num}</span>
              <span>${esc(bl.title)}</span></button>`;
          }).join('')}
        </div></div>
        <div>
          <div class="card">
            <div class="block-num">Building block ${b.num}</div>
            <h2>${esc(b.title)}</h2>
            <p class="muted">${esc(b.intro)}</p>
          </div>
          ${b.attributes.map(a => attrSection(a)).join('')}
          <div class="block-nav">
            <button class="btn secondary" id="prevB" ${state.blockIdx === 0 ? 'disabled' : ''}>&larr; Previous block</button>
            ${state.blockIdx < WASH_DATA.blocks.length - 1
              ? '<button class="btn" id="nextB">Next block &rarr;</button>'
              : '<button class="btn" id="toResults">Finish &amp; view results &rarr;</button>'}
          </div>
        </div>
      </div>`;
    document.querySelectorAll('.side-item').forEach(el =>
      el.onclick = () => { state.blockIdx = +el.dataset.b; render(); });
    const prev = document.getElementById('prevB');
    if (prev) prev.onclick = () => { state.blockIdx--; render(); };
    const next = document.getElementById('nextB');
    if (next) next.onclick = () => { state.blockIdx++; render(); };
    const fin = document.getElementById('toResults');
    if (fin) fin.onclick = () => { state.view = 'results'; render(); };
    wireIndicators();
  }

  function attrSection(a) {
    const st = attrStatus(a);
    return `<div class="attr-section">
      <div class="attr-head">
        <span class="attr-status st-${st}">${STATUS_LABEL[st]}</span>
        <h3>Attribute ${a.id}: ${esc(a.title)}</h3>
      </div>
      ${a.indicators.map(i => indicatorCard(i)).join('')}
    </div>`;
  }

  function indicatorCard(i) {
    const ans = answerOf(i.id) || {};
    const acts = i.activities.map(a => `<b>${esc(a.code)}</b> ${esc(a.title)}`).join('<br>');
    return `<div class="ind-card" id="card-${i.id.replace(/\./g, '-')}">
      <div class="ind-id">INDICATOR ${i.id}</div>
      <div class="ind-text">${esc(i.text)}</div>
      <details class="verify">
        <summary>How to verify this indicator</summary>
        <div>
          <dt>Tracking method</dt><dd>${esc(i.tracking)}</dd>
          <dt>Verification proof</dt><dd>${esc(i.proof)}</dd>
          <dt>Linked implementation activities</dt><dd>${acts || '-'}</dd>
          ${i.note ? `<div class="note-line"><b>Note for assessors:</b> ${esc(i.note)}</div>` : ''}
        </div>
      </details>
      <div class="levels">
        ${[0, 1, 2].map(k => `
          <button class="level-opt ${(!ans.na && ans.level === k + 1) ? 'sel' : ''}" data-ind="${i.id}" data-l="${k + 1}">
            <b>Level ${k + 1}${k === 0 ? ' · Established' : k === 1 ? ' · Emerging' : ' · Absent'}</b>
            ${esc(i.levels[k])}
          </button>`).join('')}
      </div>
      <div class="ind-extra">
        <label class="na-toggle"><input type="checkbox" class="na-box" data-ind="${i.id}" ${ans.na ? 'checked' : ''}>
          Not applicable to this municipality</label>
        <textarea class="evidence" data-ind="${i.id}" rows="1"
          placeholder="Evidence found / remarks (optional)">${esc(ans.evidence || '')}</textarea>
      </div>
    </div>`;
  }

  function wireIndicators() {
    document.querySelectorAll('.level-opt').forEach(btn => btn.onclick = () => {
      const id = btn.dataset.ind, lvl = +btn.dataset.l;
      const cur = state.answers[id] || {};
      state.answers[id] = { level: lvl, na: false, evidence: cur.evidence || '' };
      render();
    });
    document.querySelectorAll('.na-box').forEach(box => box.onchange = () => {
      const id = box.dataset.ind;
      const cur = state.answers[id] || {};
      if (box.checked) state.answers[id] = { level: null, na: true, evidence: cur.evidence || '' };
      else delete state.answers[id];
      render();
    });
    document.querySelectorAll('.evidence').forEach(t => t.oninput = () => {
      const id = t.dataset.ind;
      const cur = state.answers[id] || { level: null, na: false };
      cur.evidence = t.value;
      state.answers[id] = cur;
      save();
    });
  }

  /* ---------- results ---------- */
  const BAR_COLOR = p => p >= 75 ? 'var(--green)' : p >= 40 ? 'var(--amber)' : 'var(--red)';

  function radarSvg() {
    const N = WASH_DATA.blocks.length, cx = 170, cy = 160, R = 110;
    const pt = (i, r) => {
      const ang = -Math.PI / 2 + i * 2 * Math.PI / N;
      return [cx + r * Math.cos(ang), cy + r * Math.sin(ang)];
    };
    let grid = '';
    [0.25, 0.5, 0.75, 1].forEach(f => {
      const pts = Array.from({ length: N }, (_, i) => pt(i, R * f).join(',')).join(' ');
      grid += `<polygon points="${pts}" fill="none" stroke="#d8dee6" stroke-width="1"/>`;
    });
    let axes = '', labels = '';
    WASH_DATA.blocks.forEach((b, i) => {
      const [x, y] = pt(i, R);
      const [lx, ly] = pt(i, R + 26);
      axes += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#d8dee6"/>`;
      const short = ['Institutions', 'Regulation', 'Planning', 'WRM', 'Services', 'Learning', 'Financing', 'M&E'][i];
      labels += `<text x="${lx}" y="${ly}" text-anchor="middle" font-size="11" fill="#3c4043">${short}</text>
        <text x="${lx}" y="${ly + 12}" text-anchor="middle" font-size="10" fill="#7a7f87">${blockStats(b).pct ?? '-'}${blockStats(b).pct !== null ? '%' : ''}</text>`;
    });
    const vals = WASH_DATA.blocks.map(b => (blockStats(b).pct ?? 0) / 100);
    const poly = vals.map((v, i) => pt(i, R * v).join(',')).join(' ');
    return `<svg viewBox="0 0 340 320" role="img" aria-label="Radar chart of building block strength">
      ${grid}${axes}
      <polygon points="${poly}" fill="rgba(23,66,122,.25)" stroke="var(--blue)" stroke-width="2"/>
      ${labels}
    </svg>`;
  }

  function renderResults() {
    const o = overall();
    const weak = weakIndicators();
    const wp = workplan();
    const strongB = WASH_DATA.blocks.filter(b => blockStats(b).pct !== null && blockStats(b).pct >= 75).length;
    app.innerHTML = `
      <div class="card">
        <h2>Assessment results${state.meta.municipality ? ' – ' + esc(state.meta.municipality) : ''}</h2>
        <p class="muted">${esc(state.meta.assessor || '')} ${state.meta.date ? ' · ' + esc(state.meta.date) : ''}
          &middot; ${o.answered} of ${ALL.length} indicators answered</p>
        <div class="summary-grid" style="margin-top:12px">
          <div class="metric"><div class="v">${o.pct !== null ? o.pct + '%' : '-'}</div><div class="l">Overall system strength</div></div>
          <div class="metric"><div class="v">${strongB}/8</div><div class="l">Building blocks at 75% or above</div></div>
          <div class="metric"><div class="v">${weak.length}</div><div class="l">Indicators needing strengthening</div></div>
          <div class="metric"><div class="v">${wp.length}</div><div class="l">Implementation activities in workplan</div></div>
        </div>
        <div class="btn-row">
          <button class="btn" onclick="window.print()">Print / save report as PDF</button>
          <button class="btn secondary" id="expJson">Export progress (JSON)</button>
          <button class="btn secondary" id="expCsv">Download results (CSV)</button>
          <button class="btn secondary" id="impJson">Import</button>
          <button class="btn danger" id="resetBtn">Reset assessment</button>
        </div>
      </div>
      <div class="results-cols">
        <div class="card"><h3>Strength profile</h3>${radarSvg()}
          <p class="small muted">Strength = points earned as a share of points available for the indicators scored
          (Level 1 = 2 points, Level 2 = 1, Level 3 = 0; not-applicable indicators excluded).</p></div>
        <div class="card bars"><h3>Building blocks and attributes</h3>
          ${WASH_DATA.blocks.map(b => {
            const s = blockStats(b);
            const chips = b.attributes.map(a => {
              const st = attrStatus(a);
              return `<span class="chip st-${st}">${a.id} ${STATUS_LABEL[st]}</span>`;
            }).join('');
            return `<div class="row"><div>${b.num}. ${esc(b.title)}</div>
              <div class="track"><div class="fill" style="width:${s.pct ?? 0}%;background:${s.pct !== null ? BAR_COLOR(s.pct) : 'var(--line)'}"></div></div>
              <div><b>${s.pct !== null ? s.pct + '%' : '-'}</b></div></div>
            <div class="chiprow">${chips}</div>`;
          }).join('')}
        </div>
      </div>
      <div class="card">
        <h3>Priority workplan (auto-generated)</h3>
        <p class="muted small">Implementation activities linked to your weak indicators, ranked by how many
        indicators each activity would strengthen. Use these as the entry points of your WASH improvement plan
        (see the Implementation Guide for full activity descriptions).</p>
        ${wp.length ? wp.map(w => `
          <div class="wp-item">
            <span class="wp-count">strengthens ${w.inds.length} indicator${w.inds.length > 1 ? 's' : ''}</span>
            <span class="wp-code">Activity ${esc(w.code)}</span>
            <div class="wp-title">${esc(w.title)}</div>
            <div class="wp-inds">Linked weak indicators: ${w.inds.map(x =>
              `<span class="lvl-badge lvl-${x.level}">${x.id}</span>`).join(' ')}</div>
          </div>`).join('')
        : '<p class="muted">No weak indicators yet. Complete the assessment, and any indicator scored at Level 2 or 3 will generate workplan entries here.</p>'}
      </div>
      <div class="card">
        <h3>Indicators needing strengthening</h3>
        ${weak.length ? weak.map(w => `
          <div class="weak-item">
            <span class="lvl-badge lvl-${w.level}">Level ${w.level}</span>
            <b>${w.ind.id}</b> ${esc(w.ind.text)}
            <span class="muted small"> &middot; ${esc(w.block.title)}</span>
          </div>`).join('')
        : '<p class="muted">None recorded yet.</p>'}
      </div>`;
    document.getElementById('expJson').onclick = exportJson;
    document.getElementById('expCsv').onclick = exportCsv;
    document.getElementById('impJson').onclick = importJson;
    document.getElementById('resetBtn').onclick = () => {
      if (confirm('This clears all answers on this browser. Export a JSON backup first if needed. Continue?')) {
        state.answers = {}; render();
      }
    };
  }

  /* ---------- import / export ---------- */
  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  function exportJson() {
    download(`wash-assessment-${(state.meta.municipality || 'draft').replace(/\s+/g, '_')}.json`,
      JSON.stringify({ meta: state.meta, answers: state.answers }, null, 1), 'application/json');
  }
  function exportCsv() {
    const rows = [['Building block', 'Attribute', 'Indicator ID', 'Indicator', 'Level (1-3, NA)', 'Evidence / remarks']];
    ALL.forEach(x => {
      const ans = answerOf(x.ind.id);
      rows.push([x.block.num + '. ' + x.block.title, x.attr.id + ' ' + x.attr.title, x.ind.id, x.ind.text,
        ans ? (ans.na ? 'NA' : ans.level) : '', ans ? (ans.evidence || '') : '']);
    });
    const csv = rows.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    download('wash-assessment-results.csv', '﻿' + csv, 'text/csv');
  }
  function importJson() {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.json';
    inp.onchange = () => {
      const f = inp.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = () => {
        try {
          const d = JSON.parse(rd.result);
          if (!d.answers) throw new Error('no answers');
          state.meta = d.meta || state.meta;
          state.answers = d.answers;
          render();
        } catch (e) { alert('Could not read that file. Use a JSON exported from this tool.'); }
      };
      rd.readAsText(f);
    };
    inp.click();
  }

  /* ---------- tabs ---------- */
  document.querySelectorAll('.tab').forEach(t =>
    t.onclick = () => { state.view = t.dataset.view; render(); });

  render();
})();
