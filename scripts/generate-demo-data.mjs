// Generates fully synthetic data for the demo dashboard (site/data/*.json).
// No real people: names, IDs and handles are placeholders. Deterministic (seeded).
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'site', 'data');
mkdirSync(out, { recursive: true });

let seed = 20260101;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
const int = (a, b) => Math.floor(a + rnd() * (b - a + 1));
const pick = (xs) => xs[int(0, xs.length - 1)];

const N = 40;
const now = new Date().toISOString();
const totals = { easy: 979, medium: 2154, hard: 995, total: 4128 };
const LANGS = ['Python', 'Java', 'C++', 'JavaScript', 'C', 'TypeScript'];
const TITLES = ['Two Sum', 'Valid Parentheses', 'Merge Intervals', 'Binary Tree Level Order Traversal', 'Climbing Stairs', 'Coin Change', 'LRU Cache', 'Word Break'];

const students = [], lc = {}, gh = {};
for (let i = 1; i <= N; i++) {
  const id = `ID-${String(i).padStart(3, '0')}`;
  const noLc = i % 13 === 0, noGh = i % 9 === 0 || i % 17 === 0;
  students.push({
    sl: i, usn: id, name: `Student ${String(i).padStart(2, '0')}`,
    leetcode: noLc ? '' : `student_${String(i).padStart(2, '0')}`,
    github: noGh ? '' : `student-${String(i).padStart(2, '0')}`,
  });

  if (!noLc) {
    if (i % 11 === 0) { lc[id] = { status: 'not_found', fetchedAt: now }; }
    else {
      const level = rnd();
      const total = level < 0.1 ? 0 : Math.round(level ** 2.2 * 260);
      const hard = Math.round(total * rnd() * 0.12), medium = Math.round((total - hard) * (0.35 + rnd() * 0.25));
      const easy = total - hard - medium;
      const contest = total > 90 && rnd() > 0.4 ? { rating: int(1350, 1900), attended: int(1, 12) } : null;
      lc[id] = {
        status: 'ok', solved: { easy, medium, hard, total }, totals,
        ranking: int(60000, 3200000), avatar: null, streak: total ? int(0, 14) : 0, activeDays: total ? int(1, 120) : 0,
        contest, recent: total ? Array.from({ length: Math.min(5, total) }, (_, k) => ({ title: pick(TITLES), slug: 'placeholder', ts: Math.floor(Date.now() / 1000) - k * 86400 })) : [],
        username: `student_${String(i).padStart(2, '0')}`, fetchedAt: now,
        gain: total ? int(0, Math.min(25, total)) : 0, gainDays: 7,
      };
    }
  }
  if (!noGh) {
    const busy = rnd() ** 1.6 * 0.8;
    const recent = Array.from({ length: 84 }, () => (rnd() < busy * 0.9 ? int(1, 1 + Math.round(busy * 7)) : 0));
    const nLang = int(0, 4), used = [...LANGS].sort(() => rnd() - 0.5).slice(0, nLang);
    let streak = 0; for (let d = recent.length - 1; d >= 0 && recent[d] > 0; d--) streak++;
    gh[id] = {
      status: 'ok', name: null, avatar: null,
      repos: int(0, 24), followers: int(0, 40), stars: int(0, 60),
      languages: used.map((name) => ({ name, count: int(1, 8) })).sort((a, b) => b.count - a.count),
      contributions: {
        total: recent.reduce((a, b) => a + b, 0) * int(3, 4), streak,
        active30: recent.slice(-30).filter(Boolean).length, last7: recent.slice(-7).reduce((a, b) => a + b, 0), recent,
      },
      username: `student-${String(i).padStart(2, '0')}`, fetchedAt: now,
    };
  }
}
const w = (f, d) => writeFileSync(join(out, f), JSON.stringify(d, null, 1) + '\n');
w('students.json', students); w('leetcode.json', lc); w('github.json', gh);
w('state.json', { lastRun: now });
console.log(`Wrote ${students.length} placeholder students to ${out}`);
