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
const ME_CONS = 'бвгджзйклмнпрстфхцчшщ';

function meNorm(s) {
  return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^а-яa-z0-9\s-]/gi, ' ').replace(/\s+/g, ' ').trim();
}

function meTokens(s) {
  return meNorm(s).split(' ').filter(Boolean);
}

function meIsJunkToken(t) {
  if (t.length > 15) return true;
  if (!/[аеиоуыэюяёaeiouy]/.test(t)) return true;
  if (/(.)\1{2,}/.test(t)) return true;
  const runs = t.match(new RegExp('[' + ME_CONS + ']{4,}', 'g')) || [];
  return runs.some(r => !/взгл|встр|сверх/.test(r));
}

function meIsJunk(s) {
  const toks = meTokens(s);
  if (!toks.length) return true;
  return toks.some(meIsJunkToken);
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

async function meRate(answer, q) {
  const raw = String(answer || '');
  if (meIsJunk(raw)) return { lvl: 1, reason: 'spam' };
  const toks = meTokens(raw);
  const a = toks.join(' ');
  const stop = (q.stop || []).map(meNorm);
  if (stop.includes(a)) return { lvl: 1, reason: 'stop' };
  if (new Set(toks).size < toks.length) return { lvl: 1, reason: 'dup' };
  if (toks.length === 1 && a.length < 4) return { lvl: 2, reason: 'short' };

  const [phraseHits, ...wordHits] = await Promise.all([meWikiHits(a), ...toks.map(t => meWikiHits(t))]);
  if (phraseHits === null || wordHits.some(h => h === null)) return { lvl: 4, reason: 'offline' };
  if (toks.some((t, i) => wordHits[i] === 0 && t.length > 4)) return { lvl: 1, reason: 'nowiki' };
  const minWord = Math.min(...wordHits);

  if (toks.length >= 2 && phraseHits === 0) {
    const pairRes = await Promise.all(toks.slice(1).map((t, i) => meWikiHits(toks[i] + ' ' + t)));
    const linked = pairRes.some(h => h > 0);
    return { lvl: linked ? 3 : 2, reason: linked ? 'loose' : 'incoherent', phraseHits };
  }

  if (toks.length === 1) {
    const pairHits = await meWikiHits(a + ' ' + q.kw);
    if (pairHits === null) return { lvl: 4, reason: 'offline' };
    const lvl = pairHits > 5000 ? 3 : pairHits >= 500 ? 4 : pairHits >= 50 ? 5 : pairHits > 0 ? 6 : 7;
    return { lvl, reason: 'wiki', phraseHits, pairHits };
  }

  let lvl;
  if (phraseHits > 5000) lvl = 2;
  else if (phraseHits >= 500) lvl = 3;
  else if (phraseHits >= 50) lvl = 4;
  else if (phraseHits >= 5) lvl = 6;
  else lvl = minWord < 500 ? (minWord < 50 ? 10 : 9) : 7;
  return { lvl: Math.min(10, Math.max(1, lvl)), reason: 'wiki', phraseHits, minWord };
}const ME_LV_COLOR = ['#a8b2d1', '#8fd3ff', '#7ee787', '#50fa7b', '#ffd166', '#ffb86c', '#ff8b7b', '#ff6b6b', '#c792ea', '#ff79c6'];

function meLevelInfo(lvl) {
  const L = ME_LEVELS[Math.min(10, Math.max(1, lvl || 1)) - 1];
  return { lvl: L.lvl, name: L.name, points: L.pts, color: ME_LV_COLOR[L.lvl - 1], comment: L.desc };
}

window.ME_LEVELS = ME_LEVELS;
window.meLevelInfo = meLevelInfo;
window.meRate = meRate;
