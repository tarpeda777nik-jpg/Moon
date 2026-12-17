const ME_LEVELS = [
  { lvl: 1, name: 'УЖАСНО', pts: 10, cls: 'lv1', desc: 'Банальщина до боли' },
  { lvl: 2, name: 'СКУЧНО', pts: 30, cls: 'lv2', desc: 'Очевидно' },
  { lvl: 3, name: 'ОБЫЧНО', pts: 70, cls: 'lv3', desc: 'Просто ок' },
  { lvl: 4, name: 'ТЁПЛЕНЬКО', pts: 120, cls: 'lv4', desc: 'Уже интереснее' },
  { lvl: 5, name: 'НЕОЖИДАННО', pts: 220, cls: 'lv5', desc: 'О, неплохо!' },
  { lvl: 6, name: 'СТРАННО', pts: 380, cls: 'lv6', desc: 'Люди смеются' },
  { lvl: 7, name: 'ДЕРЗКО', pts: 550, cls: 'lv7', desc: 'Это смело!' },
  { lvl: 8, name: 'БЕЗУМНО', pts: 800, cls: 'lv8', desc: 'Полный угар!' },
  { lvl: 9, name: 'ЛЕГЕНДАРНО', pts: 1200, cls: 'lv9', desc: 'Зал в шоке!' },
  { lvl: 10, name: 'НЕВООБРАЗИМО!', pts: 2000, cls: 'lv10', desc: 'АБСОЛЮТНЫЙ ШЕДЕВР!' }
];

const ME_WIKI_API = 'https://ru.wikipedia.org/w/api.php';
const ME_CACHE = {};

function meNorm(s) {
  return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^а-яa-z0-9\s-]/gi, ' ').replace(/\s+/g, ' ').trim();
}

function meIsGibberish(s) {
  const t = meNorm(s).replace(/\s/g, '');
  if (t.length < 2) return true;
  if (!/[аеиоуыэюяaeiouy]/i.test(t)) return true;
  if (/(.)\1{3,}/.test(t)) return true;
  return false;
}

async function meWikiHits(query) {
  if (ME_CACHE[query] !== undefined) return ME_CACHE[query];
  try {
    const url = ME_WIKI_API + '?action=query&list=search&srlimit=1&format=json&origin=*&srsearch=' + encodeURIComponent('"' + query + '"');
    const ctrl = new AbortController();
    const tid = setTimeout(() => ctrl.abort(), 1500);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(tid);
    if (!res.ok) throw new Error('http');
    const data = await res.json();
    const hits = (data.query && data.query.searchinfo && data.query.searchinfo.totalhits) || 0;
    ME_CACHE[query] = hits;
    return hits;
  } catch (e) {
    return null;
  }
}

function meLevelFromScore(s) {
  if (s >= 1000) return 10;
  if (s >= 300) return 9;
  if (s >= 150) return 8;
  if (s >= 60) return 7;
  if (s >= 25) return 6;
  if (s >= 10) return 5;
  if (s >= 5) return 4;
  if (s >= 2) return 3;
  return 2;
}

function meRareFallback(answer, q) {
  const a = meNorm(answer);
  if (q.stop.some(w => meNorm(w) === a)) return 1;
  if (q.rare.some(w => meNorm(w) === a)) return 9;
  return 5;
}

async function meRate(answer, q) {
  const a = meNorm(answer);
  if (!a || a.length < 2 || meIsGibberish(a)) return { lvl: 1, reason: 'spam' };
  if (q.stop.some(w => meNorm(w) === a || a.includes(meNorm(w)) && meNorm(w).length > 3 && a.length < 16)) {
    return { lvl: 1, reason: 'stop' };
  }

  const wordHits = await meWikiHits(a);
  if (wordHits === 0) return { lvl: 1, reason: 'nowiki' };
  if (wordHits === null) return { lvl: meRareFallback(a, q), reason: 'offline' };

  const pairHits = await meWikiHits(a + ' ' + q.kw);
  if (pairHits === null) return { lvl: meRareFallback(a, q), reason: 'offline' };

  const ratio = pairHits / Math.max(wordHits, 1);
  let score = 0;
  if (pairHits >= 5000) score = 60;
  else if (pairHits >= 1000) score = 30;
  else if (pairHits >= 200) score = 12;
  else score = 3;
  if (ratio < 0.01) score += 25;
  if (ratio < 0.001) score += 60;

  let lvl = meLevelFromScore(score);
  if (pairHits === 0) lvl = Math.max(lvl, 7);
  if (q.rare.some(w => meNorm(w) === a)) lvl = Math.max(lvl, 8);
  return { lvl: Math.min(10, Math.max(2, lvl)), reason: 'wiki', wordHits, pairHits };
}

const ME_LV_COLOR = ['#a8b2d1', '#8fd3ff', '#7ee787', '#50fa7b', '#ffd166', '#ffb86c', '#ff8b7b', '#ff6b6b', '#c792ea', '#ff79c6'];

function meLevelInfo(lvl) {
  const L = ME_LEVELS[Math.min(10, Math.max(1, lvl || 1)) - 1];
  return { lvl: L.lvl, name: L.name, points: L.pts, color: ME_LV_COLOR[L.lvl - 1], comment: L.desc };
}

window.ME_LEVELS = ME_LEVELS;
window.meLevelInfo = meLevelInfo;
window.meRate = meRate;
