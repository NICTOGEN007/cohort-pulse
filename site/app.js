'use strict';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (n) => (n == null ? '–' : Number(n).toLocaleString('en-IN'));
const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const ago = (iso) => {
  if (!iso) return '';
  const m = Math.round((Date.now() - Date.parse(iso)) / 6e4);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
};

// ---------- sort / filter definitions ----------
const SORTS = {
  lc: {
    total: { label: 'Total solved', val: (r) => r.lc?.solved.total, rank: true },
    score: { label: 'Weighted score', val: (r) => r.score, rank: true },
    hard: { label: 'Hard solved', val: (r) => r.lc?.solved.hard, rank: true },
    gain: { label: 'Gained this week', val: (r) => r.lc?.gain, rank: true },
    rating: { label: 'Contest rating', val: (r) => r.lc?.contest?.rating, rank: true },
    name: { label: 'Name', val: (r) => r.s.name, text: true },
    usn: { label: 'ID', val: (r) => r.s.usn, text: true },
  },
  gh: {
    contrib: { label: 'Contributions / year', val: (r) => r.gc?.total },
    streak: { label: 'Current streak', val: (r) => r.gc?.streak },
    active30: { label: 'Active days (30d)', val: (r) => r.gc?.active30 },
    last7: { label: 'Contributions (7d)', val: (r) => r.gc?.last7 },
    repos: { label: 'Public repos', val: (r) => r.gh?.repos },
    name: { label: 'Name', val: (r) => r.s.name, text: true },
    usn: { label: 'ID', val: (r) => r.s.usn, text: true },
  },
  all: {
    sl: { label: '#', val: (r) => r.s.sl },
    name: { label: 'Name', val: (r) => r.s.name, text: true },
    usn: { label: 'ID', val: (r) => r.s.usn, text: true },
    total: { label: 'LeetCode solved', val: (r) => r.lc?.solved.total },
    score: { label: 'LeetCode score', val: (r) => r.score },
    gain: { label: 'LeetCode this week', val: (r) => r.lc?.gain },
    rating: { label: 'Contest rating', val: (r) => r.lc?.contest?.rating },
    contrib: { label: 'GitHub contributions', val: (r) => r.gc?.total },
    streak: { label: 'GitHub streak', val: (r) => r.gc?.streak },
    active30: { label: 'GitHub active days', val: (r) => r.gc?.active30 },
  },
};
const needs = (st) => st !== 'ok';
const FILTERS = {
  lc: [
    ['all', 'All students', () => true],
    ['active', 'Active', (r) => r.lc && r.lc.solved.total > 0],
    ['begin', 'Yet to begin', (r) => r.lc && r.lc.solved.total === 0],
    ['attention', 'Missing / failed profile', (r) => needs(r.lcSt)],
  ],
  gh: [
    ['all', 'All students', () => true],
    ['active', 'Active this month', (r) => r.gc && r.gc.active30 > 0],
    ['quiet', 'Quiet this month', (r) => r.gh && (!r.gc || r.gc.active30 === 0)],
    ['attention', 'Missing / failed profile', (r) => needs(r.ghSt)],
  ],
  all: [
    ['all', 'All students', () => true],
    ['both', 'Both profiles loaded', (r) => r.lcSt === 'ok' && r.ghSt === 'ok'],
    ['attention', 'Missing / failed profile', (r) => needs(r.lcSt) || needs(r.ghSt)],
  ],
};
const DEFAULT_VIEW = { lc: { sort: 'total', dir: 'desc', filter: 'all' }, gh: { sort: 'contrib', dir: 'desc', filter: 'all' }, all: { sort: 'sl', dir: 'asc', filter: 'all' } };

const app = { tab: 'lc', q: '', view: JSON.parse(JSON.stringify(DEFAULT_VIEW)), rows: [], data: null };

// ---------- data ----------
const linkState = (link, rec) => (!link ? 'nolink' : !rec ? 'pending' : rec.status);

async function load() {
  const get = async (f, fb) => {
    try {
      const r = await fetch(`data/${f}.json`, { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      return await r.json();
    } catch (e) {
      if (fb === undefined) throw e;
      return fb;
    }
  };
  const [students, lc, gh, state] = await Promise.all([get('students'), get('leetcode', {}), get('github', {}), get('state', {})]);
  // Demo only: shift timestamps so the cards always read as freshly refreshed.
  const shift = Date.now() - Date.parse(state.lastRun);
  for (const rec of [...Object.values(lc), ...Object.values(gh)]) if (rec.fetchedAt) rec.fetchedAt = new Date(Date.parse(rec.fetchedAt) + shift).toISOString();
  app.data = { students, lc, gh, state };
  app.rows = students.map((s) => {
    const lcRec = lc[s.usn], ghRec = gh[s.usn];
    const lcSt = linkState(s.leetcode, lcRec), ghSt = linkState(s.github, ghRec);
    const l = lcSt === 'ok' ? lcRec : null, g = ghSt === 'ok' ? ghRec : null;
    return {
      s, lcRec, ghRec, lcSt, ghSt, lc: l, gh: g, gc: g?.contributions || null,
      score: l ? l.solved.easy + 2 * l.solved.medium + 4 * l.solved.hard : undefined,
    };
  });
}

// ---------- header, toolbar, stats ----------
function renderHeader() {
  $('#foot').textContent = 'Demo with synthetic data: every student, ID and handle is a placeholder. “Weighted score” counts Easy ×1, Medium ×2, Hard ×4.';
}

function renderToolbar() {
  const v = app.view[app.tab];
  $('#sort').innerHTML = Object.entries(SORTS[app.tab]).map(([k, o]) => `<option value="${k}"${k === v.sort ? ' selected' : ''}>Sort: ${esc(o.label)}</option>`).join('');
  $('#dir').textContent = v.dir === 'desc' ? '↓ High to low' : '↑ Low to high';
  $('#filter').innerHTML = FILTERS[app.tab].map(([k, label, fn]) => `<option value="${k}"${k === v.filter ? ' selected' : ''}>${esc(label)} (${app.rows.filter(fn).length})</option>`).join('');
  document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === app.tab)));
}

const tile = (value, label) => `<div class="stat"><b>${value}</b><span>${esc(label)}</span></div>`;
function renderStats() {
  const R = app.rows, n = R.length;
  if (app.tab === 'lc') {
    const linked = R.filter((r) => r.s.leetcode).length, ok = R.filter((r) => r.lc);
    $('#stats').innerHTML = [
      tile(n, 'Students'),
      tile(`${ok.length}<span class="muted">/${linked}</span>`, 'Profiles loaded'),
      tile(num(ok.reduce((s, r) => s + r.lc.solved.total, 0)), 'Total solved'),
      tile(median(ok.map((r) => r.lc.solved.total)) ?? '–', 'Median solved'),
      tile(ok.filter((r) => r.lc.solved.total === 0).length, 'Yet to begin'),
      tile('+' + num(ok.reduce((s, r) => s + (r.lc.gain || 0), 0)), 'Solved this week'),
    ].join('');
  } else if (app.tab === 'gh') {
    const linked = R.filter((r) => r.s.github).length, ok = R.filter((r) => r.gh), gc = R.filter((r) => r.gc);
    $('#stats').innerHTML = [
      tile(n, 'Students'),
      tile(`${ok.length}<span class="muted">/${linked}</span>`, 'Profiles loaded'),
      tile(gc.filter((r) => r.gc.active30 > 0).length, 'Active this month'),
      tile(median(gc.map((r) => r.gc.total)) ?? '–', 'Median contributions'),
      tile(median(gc.map((r) => r.gc.streak)) ?? '–', 'Median streak (days)'),
    ].join('');
  } else {
    $('#stats').innerHTML = [
      tile(n, 'Students'),
      tile(R.filter((r) => r.lcSt === 'ok').length, 'LeetCode loaded'),
      tile(R.filter((r) => r.ghSt === 'ok').length, 'GitHub loaded'),
      tile(R.filter((r) => !r.s.leetcode && !r.s.github).length, 'No handles added'),
    ].join('');
  }
}

const refreshBtn = () => '';
const scheduleCooldownRender = () => {};

// ---------- cards ----------
const profileLink = (_url, text) => `<span class="handle">${esc(text)}</span>`;
const stateMsg = (st, what, rec) => ({
  nolink: `No ${what} handle added`,
  pending: 'Waiting for the first refresh',
  not_found: 'Profile not found – check the username',
  error: `Couldn't load${rec?.error ? ` (${esc(rec.error)})` : ''} – will retry`,
}[st] || 'Unavailable');

function donut(e, m, h, total) {
  const R = 48, C = 2 * Math.PI * R, GAP = 3;
  let off = 0, segs = '';
  if (total > 0) {
    [['easy', e], ['medium', m], ['hard', h]].forEach(([k, v]) => {
      if (!v) return;
      const len = (v / total) * C;
      const gap = [e, m, h].filter(Boolean).length > 1 ? GAP : 0;
      segs += `<circle class="seg-${k}" cx="60" cy="60" r="${R}" stroke-dasharray="${Math.max(len - gap, 1).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"><title>${k[0].toUpperCase() + k.slice(1)}: ${v}</title></circle>`;
      off += len;
    });
  }
  return `<svg viewBox="0 0 120 120" role="img" aria-label="Easy ${e}, Medium ${m}, Hard ${h}"><circle class="track" cx="60" cy="60" r="${R}"/>${segs}</svg>`;
}

function lcCard(r, rank) {
  const { s } = r, rec = r.lc;
  const head = `<div class="card-head">${rank ? `<span class="rank${rank <= 3 ? ' top' : ''}" title="Rank by ${esc(SORTS.lc[app.view.lc.sort].label)}">${rank}</span>` : ''}
    <div class="who"><div class="name" title="${esc(s.name)}">${esc(s.name)}</div>
    <div class="meta">${esc(s.usn)}${s.leetcode ? ' · ' + profileLink(`https://leetcode.com/u/${s.leetcode}/`, '@' + s.leetcode) : ''}</div></div>${refreshBtn(r)}</div>`;
  if (!rec) return `<article class="card">${head}<div class="state">${stateMsg(r.lcSt, 'LeetCode', r.lcRec)}</div></article>`;
  const { easy, medium, hard, total } = rec.solved, t = rec.totals || {};
  const diff = (cls, label, v, of) => `<div class="diff"><i style="background:var(--${cls})"></i><span class="l">${label}</span><b>${v}</b><span class="muted">${of ? '/' + of : ''}</span></div>`;
  const gain = rec.gain != null ? `<span class="chip${rec.gain > 0 ? ' up' : ''}" title="Change since ${rec.gainDays} day${rec.gainDays > 1 ? 's' : ''} ago">${rec.gain > 0 ? '+' : ''}${rec.gain} ${rec.gainDays >= 7 ? 'this week' : `in ${rec.gainDays}d`}</span>` : '';
  return `<article class="card">${head}
    <div class="lc-body">
      <div class="donut">${donut(easy, medium, hard, total)}<div class="center"><b>${total}</b><small>solved</small></div></div>
      <div class="diffs">${diff('easy', 'Easy', easy, t.easy)}${diff('medium', 'Medium', medium, t.medium)}${diff('hard', 'Hard', hard, t.hard)}</div>
    </div>
    <div class="foot-row">${gain}<span>Score <b>${r.score}</b></span>${rec.contest ? `<span>Rating <b>${rec.contest.rating}</b></span>` : ''}
      <span class="upd${rec.stale ? ' warn' : ''}" title="${rec.stale ? esc(rec.error) : ''}">${rec.stale ? 'Stale · ' : ''}${ago(rec.fetchedAt)}</span></div>
  </article>`;
}

function heat(recent, fetchedAt) {
  const last = new Date(fetchedAt);
  const first = new Date(Date.UTC(last.getUTCFullYear(), last.getUTCMonth(), last.getUTCDate() - (recent.length - 1)));
  const pad = first.getUTCDay();
  let html = '<i class="pad"></i>'.repeat(pad);
  recent.forEach((c, i) => {
    const d = new Date(first.getTime() + i * 864e5).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const lvl = c === 0 ? 0 : c < 3 ? 1 : c < 6 ? 2 : c < 10 ? 3 : 4;
    html += `<i class="l${lvl}" title="${c} contribution${c === 1 ? '' : 's'} · ${d}"></i>`;
  });
  return `<div class="heat" role="img" aria-label="Contributions over the last 12 weeks">${html}</div>`;
}

function ghCard(r) {
  const { s } = r, rec = r.gh, c = r.gc;
  const head = `<div class="card-head">${rec?.avatar ? `<img class="avatar" src="${esc(rec.avatar)}&s=64" alt="" loading="lazy">` : '<span class="avatar"></span>'}
    <div class="who"><div class="name" title="${esc(s.name)}">${esc(s.name)}</div>
    <div class="meta">${esc(s.usn)}${s.github ? ' · ' + profileLink(`https://github.com/${s.github}`, '@' + s.github) : ''}</div></div>${refreshBtn(r)}</div>`;
  if (!rec) return `<article class="card">${head}<div class="state">${stateMsg(r.ghSt, 'GitHub', r.ghRec)}</div></article>`;
  const tiles = c
    ? [[num(c.total), 'this year'], [c.streak + 'd', 'streak'], [c.active30, 'active 30d'], [c.last7, 'last 7d']]
    : [[rec.repos, 'repos'], [rec.followers, 'followers'], [rec.stars, 'stars'], ['–', 'no activity data']];
  const langs = rec.languages || [], lt = langs.reduce((a, l) => a + l.count, 0);
  return `<article class="card">${head}
    <div class="gh-body">${c ? heat(c.recent, rec.fetchedAt) : ''}
      <div class="mini">${tiles.map(([v, l]) => `<div><b>${v}</b><span>${l}</span></div>`).join('')}</div></div>
    <div class="langs">${lt ? `<div class="langbar">${langs.map((l, i) => `<i class="lang${i}" style="flex:${l.count}" title="${esc(l.name)}: ${l.count} repo${l.count > 1 ? 's' : ''}"></i>`).join('')}</div>
      <div class="legend">${langs.map((l, i) => `<span class="lang${i}" style="background:none">${esc(l.name)}</span>`).join('')}</div>` : '<span class="muted" style="font-size:12.5px">No public repos with a detected language</span>'}</div>
    <div class="foot-row"><span>${rec.repos} repos${rec.stars ? ` · ${rec.stars} ★` : ''} · ${rec.followers} followers</span>
      <span class="upd${rec.stale ? ' warn' : ''}" title="${rec.stale ? esc(rec.error) : ''}">${rec.stale ? 'Stale · ' : ''}${ago(rec.fetchedAt)}</span></div>
  </article>`;
}

// ---------- overview table ----------
const COLS = [
  ['sl', '#', 'l'], ['name', 'Student', 'l'],
  ['total', 'Solved'], ['score', 'Score'], ['gain', 'This week'], ['rating', 'Rating'],
  ['contrib', 'Year'], ['streak', 'Streak'], ['active30', '30d'],
];
function table(rows) {
  const v = app.view.all;
  const th = ([k, label, al]) => `<th class="${al || ''}${k === 'total' || k === 'contrib' ? ' sep' : ''}"><button type="button" data-sort="${k}" aria-label="Sort by ${esc(label)}">${label}${v.sort === k ? (v.dir === 'desc' ? ' ↓' : ' ↑') : ''}</button></th>`;
  const cell = (val, why, cls = '') => (val == null ? `<td class="${cls}"><span class="na" title="${esc(why)}">–</span></td>` : `<td class="${cls}">${val}</td>`);
  const body = rows.map((r) => {
    const l = r.lc, c = r.gc;
    const lcWhy = stateMsg(r.lcSt, 'LeetCode', r.lcRec), ghWhy = stateMsg(r.ghSt, 'GitHub', r.ghRec);
    return `<tr><td class="l">${r.s.sl}</td>
      <td class="l"><div class="n">${esc(r.s.name)}</div><div class="u">${esc(r.s.usn)}</div></td>
      ${cell(l && `${l.solved.total} <span class="muted">(${l.solved.easy}/${l.solved.medium}/${l.solved.hard})</span>`, lcWhy, 'sep')}
      ${cell(r.score, lcWhy)}
      ${cell(l && l.gain != null ? (l.gain > 0 ? '+' : '') + l.gain : null, lcWhy)}
      ${cell(l && l.contest ? l.contest.rating : null, l ? 'No contests attended' : lcWhy)}
      ${cell(c && num(c.total), r.gh ? 'Contribution data unavailable' : ghWhy, 'sep')}
      ${cell(c && c.streak, ghWhy)}
      ${cell(c && c.active30, ghWhy)}</tr>`;
  }).join('');
  return `<div class="table-wrap"><table>
    <thead><tr><th class="group l" colspan="2"></th><th class="group sep" colspan="4">LeetCode</th><th class="group sep" colspan="3">GitHub</th></tr>
    <tr>${COLS.map(th).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
}

// ---------- render ----------
function visibleRows() {
  const v = app.view[app.tab], cfg = SORTS[app.tab][v.sort];
  const q = app.q.trim().toLowerCase();
  const filt = FILTERS[app.tab].find((f) => f[0] === v.filter)[2];
  let rows = app.rows.filter((r) => filt(r) && (!q || [r.s.name, r.s.usn, r.s.leetcode, r.s.github].some((x) => x && x.toLowerCase().includes(q))));
  const dir = v.dir === 'desc' ? -1 : 1;
  const has = (r) => cfg.val(r) != null;
  const cmp = (a, b) => (cfg.text ? String(cfg.val(a)).localeCompare(String(cfg.val(b))) : cfg.val(a) - cfg.val(b)) * dir || a.s.sl - b.s.sl;
  rows = [...rows.filter(has).sort(cmp), ...rows.filter((r) => !has(r)).sort((a, b) => a.s.sl - b.s.sl)];
  return rows;
}

function rankMap() {
  const cfg = SORTS.lc[app.view.lc.sort];
  if (!cfg.rank) return null;
  const ok = app.rows.filter((r) => cfg.val(r) != null).sort((a, b) => cfg.val(b) - cfg.val(a));
  const map = new Map();
  ok.forEach((r, i) => map.set(r.s.usn, i && cfg.val(r) === cfg.val(ok[i - 1]) ? map.get(ok[i - 1].s.usn) : i + 1));
  return map;
}

function render() {
  renderToolbar();
  renderStats();
  const rows = visibleRows();
  let html;
  if (!rows.length) html = '<p class="empty">No students match.</p>';
  else if (app.tab === 'lc') { const ranks = rankMap(); html = `<div class="grid">${rows.map((r) => lcCard(r, ranks?.get(r.s.usn))).join('')}</div>`; }
  else if (app.tab === 'gh') html = `<div class="grid">${rows.map(ghCard).join('')}</div>`;
  else html = table(rows);
  $('#view').innerHTML = html;
  scheduleCooldownRender();
}

// ---------- events ----------
function setTab(tab) {
  app.tab = SORTS[tab] ? tab : 'lc';
  history.replaceState(null, '', '#' + app.tab);
  render();
}
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
$('#q').addEventListener('input', (e) => { app.q = e.target.value; render(); });
$('#sort').addEventListener('change', (e) => {
  const v = app.view[app.tab];
  v.sort = e.target.value;
  v.dir = SORTS[app.tab][v.sort].text ? 'asc' : 'desc';
  render();
});
$('#dir').addEventListener('click', () => { const v = app.view[app.tab]; v.dir = v.dir === 'desc' ? 'asc' : 'desc'; render(); });
$('#filter').addEventListener('change', (e) => { app.view[app.tab].filter = e.target.value; render(); });
$('#view').addEventListener('click', (e) => {
  const b = e.target.closest('th button');
  if (!b) return;
  const v = app.view.all;
  if (v.sort === b.dataset.sort) v.dir = v.dir === 'desc' ? 'asc' : 'desc';
  else { v.sort = b.dataset.sort; v.dir = SORTS.all[v.sort].text || v.sort === 'sl' ? 'asc' : 'desc'; }
  render();
});
$('#theme').addEventListener('click', () => {
  const dark = document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === 'dark'
    : matchMedia('(prefers-color-scheme: dark)').matches;
  const next = dark ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('theme', next); } catch {}
});
try { const t = localStorage.getItem('theme'); if (t) document.documentElement.dataset.theme = t; } catch {}

load().then(() => {
  renderHeader();
  setTab(location.hash.slice(1));
}).catch((e) => {
  $('#view').innerHTML = `<p class="empty">Couldn't load the data files (${esc(e.message)}). If you opened index.html directly, serve the folder instead: <code>npx serve site</code></p>`;
});
