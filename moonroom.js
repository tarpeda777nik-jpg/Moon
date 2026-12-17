const ME = {
  ref: null, code: null, owner: null, bots: false,
  players: {}, order: [], me: myId,
  state: null, cats: [], totalRounds: 5,
  timer: null, ticking: false, isHost: false, local: false, note: '',
  revealIdx: 0, usedQ: []
};
let ME_localTimers = [];
const ME_ROUND_MS = 20000;

const ME_CAT_POOL = ME_CATS.filter(c => !c.adult);
const ME_BOT_NAMES = ['Муромец', 'Космич', 'Ананас', 'Лунатик', 'Тапок', 'Борис', 'Ландыш', 'Котлета', 'Шлем', 'Вихрь'];
const ME_BOT_REACT = ['😂', '😱', '🤯', '👑', '🔥', '🌙', '💀', '🤔', '✨'];
const ME_BOT_CHAT = ['гооооо', 'это пиздец жёстко', 'я не выспался', 'что там?', 'жду', 'не верю', '10 из 10', 'я пас', 'можете в дарксайде поиграть'];

function meShuffle(a) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function meBotPick(q, taken) {
  const used = (taken || []).map(meNorm);
  const pool = [...(q.rare || []), ...(q.stop || []), q.kw].filter(w => w && !used.includes(meNorm(w)));
  if (!pool.length) return '—';
  return pool[Math.floor(Math.random() * pool.length)];
}

const ME_FALLBACK_QUESTIONS = [
  { c: 'food', q: 'Какой ингредиент кладут в пиццу?', kw: 'пицца', stop: ['сыр', 'томаты', 'колбаса'], rare: ['ананас', 'хрустальная люстра', 'живой голубь'] },
  { c: 'wear', q: 'Что надеть на свадьбу, чтобы все запомнили?', kw: 'свадьба', stop: ['костюм', 'платье', 'туфли'], rare: ['шлем пожарного', 'аквалангистский костюм', 'тапочки с ушками'] },
  { c: 'absurd', q: 'Чем питается инопланетянин на Земле?', kw: 'инопланетянин', stop: ['пицца', 'еда', 'картошка'], rare: ['гравитационные носки', 'туман', 'мармелад из лунного света'] },
  { c: 'life', q: 'Что сказать, если опоздал на собственную вечеринку?', kw: 'опоздание', stop: ['извините', 'пробки', 'простите'], rare: ['я тут гость', 'вечеринка начнётся без меня', 'у меня был квест'] }
];

function mePickQuestion() {
  const all = (ME_QUESTIONS && ME_QUESTIONS.length) ? ME_QUESTIONS : ME_FALLBACK_QUESTIONS;
  let pool = all.filter(q => ME.cats.includes(q.c) || (q.c === 'spicy' && ME.state && ME.state.spicy));
  if (!pool.length) pool = all.filter(q => ME.cats.includes(q.c));
  if (!pool.length) pool = all;
  let fresh = pool.filter(q => !ME.usedQ.includes(q.q));
  if (!fresh.length) { ME.usedQ = []; fresh = pool; }
  const pick = meShuffle(fresh.slice())[0] || ME_FALLBACK_QUESTIONS[0];
  ME.usedQ.push(pick.q);
  return pick;
}

function meOwner() { return ME.isHost || ME.owner === myId; }

function meMeColor(i) {
  const colors = ['#a8b2d1', '#ff8b7b', '#50fa7b', '#ffd166', '#c792ea'];
  return colors[i % colors.length];
}

function meSetChatVisible(show) { document.getElementById('me-chat').style.display = show ? 'flex' : 'none'; }

function meDetach() {
  ME_localTimers.forEach(t => clearTimeout(t));
  ME_localTimers = [];
  clearInterval(ME.timer); ME.timer = null;
  if (ME.ref) {
    ME.ref.child('members').off();
    ME.ref.child('state').off();
    ME.ref.child('chat').off('child_added');
    ME.ref.child('answers').off();
    ME.ref.child('owner').off();
    ME.ref = null;
  }
  ME.local = false;
}

function meLocalBegin() {
  ME.owner = myId;
  ME.state = { phase: 'lobby', round: 0, totalRounds: ME.totalRounds, spicy: false, seats: {}, answers: {} };
  ME.players = {};
  const me = { id: myId, n: st.l('nk') || 'Путник', av: st.l('av') || '', isBot: false };
  ME.players[myId] = me;
  ME.order = [myId];
  meLocalFillBots();
  meUpdateHud();
  meRoomTick(ME.state);
  meRenderMembers(); meRenderSeats();
}

function meLocalFillBots() {
  Object.keys(ME.players).forEach(id => { if (ME.players[id].isBot) delete ME.players[id]; });
  const need = PARTY_MAX - 1;
  const names = meShuffle(ME_BOT_NAMES.slice()).slice(0, need);
  names.forEach((n, i) => {
    const id = 'bot_' + (i + 1);
    ME.players[id] = { id, n, av: '', isBot: true };
  });
  ME.order = Object.keys(ME.players);
  meRenderMembers(); meRenderSeats();
}

function meLocalStart() {
  if (!ME.local) return;
  ME_localTimers.forEach(t => clearTimeout(t));
  ME_localTimers = [];
  meLocalFillBots();
  const cats = ME.cats.length ? ME.cats : ME_CAT_POOL.map(c => c.id);
  const spicy = document.getElementById('me-spicy-chk') ? document.getElementById('me-spicy-chk').checked : false;
  ME.state = { phase: 'lobby', round: 0, totalRounds: ME.totalRounds, cats, spicy, seats: {}, answers: {} };
  meLocalNextRound();
}

function meLocalNextRound() {
  const r = (ME.state.round || 0) + 1;
  if ((ME.state.round || 0) >= ME.totalRounds) { meLocalSet({ phase: 'final' }); meShowFinal(ME.state); return; }
  const q = mePickQuestion();
  const seats = {};
  ME.order.forEach(pid => { seats[pid] = { status: 'waiting', pts: (ME.state.seats && ME.state.seats[pid] ? ME.state.seats[pid].pts : 0) || 0 }; });
  meLocalSet({ phase: 'answer', round: r, question: { q: q.q, kw: q.kw, c: q.c }, deadline: Date.now() + ME_ROUND_MS, answers: {}, results: {}, seats, _earlyReveal: false });
  ME.order.filter(p => ME.players[p] && ME.players[p].isBot).forEach((pid, i) => {
    ME_localTimers.push(setTimeout(() => meLocalBotStep(pid, r, 'ready'), 2000 + Math.random() * 4000 + i * 300));
    ME_localTimers.push(setTimeout(() => meLocalBotStep(pid, r, 'answer'), 6000 + Math.random() * 8000 + i * 500));
  });
  const talker = ME.order.filter(p => ME.players[p] && ME.players[p].isBot)[0];
  if (talker) ME_localTimers.push(setTimeout(() => meLocalBotStep(talker, r, 'chat'), 8000 + Math.random() * 6000));
  ME_localTimers.push(setTimeout(() => meLocalReveal(r), ME_ROUND_MS));
}

function meLocalBotStep(pid, r, kind) {
  if (!ME.local || !ME.state || ME.state.round !== r || ME.state.phase !== 'answer') return;
  const bot = ME.players[pid];
  if (!bot) return;
  if (kind === 'answer') {
    const taken = Object.values(ME.state.answers || {}).map(x => x.text);
    const answers = Object.assign({}, ME.state.answers, { [pid]: { text: meBotPick(meFullQ(ME.state.question), taken), ts: Date.now() } });
    meLocalSet({ answers });
    meCheckAllAnswered();
    return;
  }
  if (kind === 'ready') {
    const seats = Object.assign({}, ME.state.seats);
    seats[pid] = Object.assign({}, seats[pid], { status: 'ready' });
    meLocalSet({ seats });
    return;
  }
  meLocalChat(bot.n, ME_BOT_CHAT[Math.floor(Math.random() * ME_BOT_CHAT.length)]);
}

function meCheckAllAnswered() {
  if (!ME.local || !ME.state || ME.state.phase !== 'answer') return;
  const answers = ME.state.answers || {};
  const allIn = ME.order.every(pid => answers[pid]);
  if (!allIn || ME.state._earlyReveal) return;
  ME.state = Object.assign({}, ME.state, { _earlyReveal: true });
  const r = ME.state.round;
  ME_localTimers.push(setTimeout(() => meLocalReveal(r), 800));
}

function meFullQ(q) {
  const all = (ME_QUESTIONS || []).concat(ME_FALLBACK_QUESTIONS);
  return all.find(x => x.q === q.q) || Object.assign({ stop: [], rare: [] }, q);
}

function meLocalSet(patch) {
  ME.state = Object.assign({}, ME.state, patch);
  meRenderSeats();
  meRoomTick(ME.state);
  meUpdateHud();
}

async function meLocalReveal(r) {
  if (!ME.local || !ME.state || ME.state.round !== r || ME.state.phase !== 'answer') return;
  meLocalSet({ phase: 'reveal' });
  const q = meFullQ(ME.state.question);
  const answers = ME.state.answers || {};
  const prevSeats = ME.state.seats || {};
  const rated = await Promise.all(ME.order.slice().map(pid => {
    const isBot = !!(ME.players[pid] && ME.players[pid].isBot);
    const text = answers[pid] ? answers[pid].text : (isBot ? meBotPick(q) : '');
    const timeout = new Promise(res => setTimeout(() => res({ lvl: 4, reason: 'timeout' }), 1500));
    return Promise.race([meRate(text, q), timeout]).then(res => [pid, text, res]);
  }));
  if (!ME.local || !ME.state || ME.state.round !== r) return;
  const results = {}, seats = {};
  rated.forEach(([pid, text, res]) => {
    const lvl = res.lvl || 5;
    const info = meLevelInfo(lvl);
    results[pid] = { answer: text || '—', lvl, pts: info.points, name: info.name, color: info.color, reason: res.reason };
    seats[pid] = { status: 'revealed', lvl, pts: ((prevSeats[pid] && prevSeats[pid].pts) || 0) + info.points };
  });
  meLocalSet({ results, seats });
  rated.forEach(([pid]) => { if (ME.players[pid]) ME.players[pid].score = seats[pid].pts; });
  ME_localTimers.push(setTimeout(() => {
    if (!ME.local || !ME.state || ME.state.round !== r) return;
    if (r >= ME.totalRounds) { meLocalSet({ phase: 'final' }); meShowFinal(ME.state); }
    else meLocalNextRound();
  }, 7000));
}

function meLocalChat(n, t) {
  const box = document.getElementById('me-chat-msgs');
  if (!box) return;
  meAppendChatMsg({ n, t, ts: Date.now() });
}

function meRoomOpen(code, cats, opts) {
  meDetach();
  ME.code = code;
  ME.cats = cats && cats.length ? cats : ME_CAT_POOL.map(c => c.id);
  ME.bots = !!(opts && opts.bots);
  ME.local = !!(opts && opts.local);
  ME.isHost = !!(opts && opts.isNew) || ME.local;
  ME.state = null; ME.players = {}; ME.order = [];
  ME.revealIdx = 0;

  document.getElementById('gp-lobby').style.display = 'none';
  document.getElementById('gp-room').style.display = 'block';
  document.getElementById('me-code').innerText = '#' + code;
  document.getElementById('me-round').innerText = '0/' + ME.totalRounds;
  document.getElementById('me-final').style.display = 'none';
  document.getElementById('me-room').style.display = 'block';

  if (ME.local) { meSetChatVisible(true); meRenderCatChips(); return meLocalBegin(); }
  ME.ref = db.ref('meRooms/' + code);
  ME.ref.child('members/' + myId).set({ id: myId, n: st.l('nk') || 'Путник', av: st.l('av') || '', isBot: false }).catch(meFirebaseError);
  ME.ref.child('members/' + myId).onDisconnect().remove();

  ME.ref.child('owner').on('value', s => {
    ME.owner = s.val();
    if (!ME.owner) { ME.ref.child('owner').set(myId); ME.owner = myId; }
    meUpdateHud();
  });

  ME.ref.child('members').on('value', s => {
    ME.players = s.val() || {};
    ME.order = Object.keys(ME.players).sort();
    meRenderMembers(); meRenderSeats();
    if (!ME_botFillBusy) { ME_botFillBusy = true; setTimeout(() => { ME_botFillBusy = false; meBotFill(); }, 1200); }
    meBotAct();
  });

  ME.ref.child('chat').on('child_added', snap => meAppendChatMsg(snap.val()));

  ME.ref.child('state').on('value', s => {
    const prev = ME.state;
    const remote = s.val();
    if (!remote) return;
    ME.state = Object.assign({}, remote, { answers: (prev && prev.answers) || {} });
    if (!prev || ME.state.phase !== prev.phase || ME.state.round !== prev.round) {
      meRoomTick(ME.state);
    }
    if (!prev || ME.state.seats !== prev.seats || ME.state.phase !== prev.phase) {
      meRenderSeats();
    }
    meUpdateHud();
  });

  ME.ref.child('answers').on('value', s => {
    if (!ME.state) return;
    const all = s.val() || {};
    const round = ME.state.round;
    ME.state = Object.assign({}, ME.state, { answers: all[round] || {} });
    if (ME.state.phase === 'answer' && meAllAnswered()) meReveal();
  });

  meLoadChat();
  meSetChatVisible(true);
  meRenderCatChips();
  meUpdateHud();
  meRenderSeats();
}

function meRenderCatChips() {
  const box = document.getElementById('me-cat-chips');
  if (!box || box.children.length) return;
  const spicyChk = document.getElementById('me-spicy-chk');
  ME_CATS.forEach(cat => {
    const b = el('button', { className: 'btn', style: 'padding:6px 10px;font-size:8px' }, cat.icon + ' ' + cat.name);
    b.dataset.cat = cat.id;
    if (cat.adult) {
      b.style.opacity = '0.4';
      b.title = 'Только при включённой категории 18+';
    }
    b.onclick = () => {
      if (cat.adult && !(spicyChk && spicyChk.checked)) {
        tp('* Включи «БЕЗ ЦЕНЗУРЫ 🌶️ (18+)» для этой темы!');
        return;
      }
      const i = ME.cats.indexOf(cat.id);
      if (i >= 0) { ME.cats.splice(i, 1); b.style.opacity = '0.4'; }
      else { ME.cats.push(cat.id); b.style.opacity = '1'; }
    };
    box.appendChild(b);
  });
  if (spicyChk) {
    spicyChk.onchange = () => {
      const spicyBtn = box.querySelector('[data-cat="spicy"]');
      if (spicyBtn) spicyBtn.style.opacity = spicyChk.checked ? '1' : '0.4';
      if (!spicyChk.checked) {
        const i = ME.cats.indexOf('spicy');
        if (i >= 0) { ME.cats.splice(i, 1); spicyBtn.style.opacity = '0.4'; }
      }
    };
  }
}

function meBotFill() {
  if (!meOwner() || !ME.ref) return;
  const all = Object.entries(ME.players);
  const realCount = all.filter(([, p]) => !p.isBot).length;
  if (realCount >= PARTY_MAX) return;
  const botsNeeded = ME.bots ? PARTY_MAX - realCount : 0;
  const botIds = all.filter(([, p]) => p.isBot).map(([id]) => id);
  if (botIds.length === botsNeeded && all.length <= PARTY_MAX) return;
  botIds.forEach(id => ME.ref.child('members/' + id).remove());
  const names = meShuffle(ME_BOT_NAMES.slice());
  for (let i = 0; i < botsNeeded; i++) {
    const id = 'bot_' + Math.random().toString(36).slice(2, 8);
    ME.ref.child('members/' + id).set({ id, n: names[i % names.length], av: '', isBot: true });
  }
}

let ME_botLastAct = 0;
let ME_botFillBusy = false;
let ME_animRound = 0;
function meBotAct() {
  if (!ME.ref || !ME.state) return;
  const st = ME.state;
  const bots = Object.values(ME.players).filter(p => p.isBot);
  if (!bots.length) return;
  const now = Date.now();
  if (now - ME_botLastAct < 8000) return;
  ME_botLastAct = now;
  if (st.phase === 'question' && !st._botsAsked) {
    ME.ref.child('state').update({ _botsAsked: true });
    const q = ME_QUESTIONS.find(x => x.q === st.question.q) || st.question;
    bots.forEach((b, i) => {
      setTimeout(() => {
        if (ME.ref && ME.state && ME.state.phase === 'question') ME.ref.child('answers/' + b.id).set({ text: meBotPick(q), lvl: 0, ts: Date.now() });
      }, 3000 + i * 2500 + Math.random() * 2000);
    });
    if (Math.random() < 0.5) {
      setTimeout(() => ME.ref.child('chat').push({ n: '🤖', t: 'боты думают...', ts: Date.now() }), 1500);
    }
  }
  if (st.phase === 'answer') {
    const pending = bots.filter(b => !(st.answers && st.answers[b.id]));
    pending.forEach((b, i) => {
      setTimeout(() => {
        if (ME.ref && ME.state && ME.state.phase === 'answer') {
          const q = ME_QUESTIONS.find(x => x.q === st.question.q) || st.question;
          ME.ref.child('answers/' + b.id).set({ text: meBotPick(q), lvl: 0, ts: Date.now() });
        }
      }, 4000 + i * 3000 + Math.random() * 3000);
    });
  }
  if (st.phase === 'lobby' || st.phase === 'final') {
    return;
  }
}

function meRenderMembers() {
  const box = document.getElementById('me-members');
  if (!box) return;
  box.innerHTML = '';
  Object.entries(ME.players).forEach(([id, p]) => {
    const tag = el('span', { className: 'friend-item', style: 'font-size:9px;padding:4px 8px' });
    const av = el('span', { className: 'mini-av' });
    if (p.av) av.appendChild(el('img', { src: p.av })); else av.innerText = p.isBot ? '🤖' : '🌙';
    tag.appendChild(av);
    tag.appendChild(document.createTextNode((p.n || id) + (id === ME.owner ? ' 👑' : '') + (p.isBot ? ' 🤖' : '')));
    box.appendChild(tag);
  });
  document.getElementById('me-member-cnt').innerText = '(' + Object.keys(ME.players).length + '/' + PARTY_MAX + ')';
}

function meSeatX(i, n) {
  if (n <= 1) return '50%';
  const frac = n === 5 ? [0.5, 0.2, 0.8, 0.12, 0.88] : [0.3, 0.7, 0.15, 0.85, 0.5];
  return (frac[i % frac.length] * 100) + '%';
}
function meSeatY(i, n) {
  if (n <= 1) return '82%';
  const frac = n === 5 ? [0.78, 0.18, 0.18, 0.5, 0.5] : [0.15, 0.15, 0.5, 0.5, 0.82];
  return (frac[i % frac.length] * 100) + '%';
}

function meStatusText(stt, pid) {
  if (!stt) return 'ЖДЁТ...';
  if (stt.status === 'thinking') return 'ДУМАЕТ...';
  if (stt.status === 'ready') return 'ГОТОВ! ✓';
  if (stt.status === 'revealed') return '✦ ' + (stt.pts || 0) + ' pts';
  if (stt.status === 'leader') return '👑 ' + (stt.pts || 0);
  return stt.pts ? '✦ ' + stt.pts : 'ЖДЁТ...';
}

function meRenderSeats() {
  const table = document.getElementById('me-table');
  if (!table) return;
  table.innerHTML = '';
  const phase = ME.state ? ME.state.phase : '';
  const round = (ME.state && ME.state.round) || 0;
  const openNow = phase === 'question' || phase === 'answer';
  if (phase === 'lobby') ME_animRound = 0;
  const settled = !(openNow && ME_animRound !== round);
  if (openNow && !settled) ME_animRound = round;
  let order = ME.order.length ? ME.order.slice() : [myId];
  const myIdx = order.indexOf(myId);
  if (myIdx > 0) { order.splice(myIdx, 1); order.push(myId); }
  const center = el('div', { className: 'me-center' });
  const timer = el('div', { className: 'me-timer', id: 'me-timer' }, '⏱ --');
  const env = el('div', { className: 'me-envelope ' + (openNow ? 'open' : 'idle') + (settled ? ' settled' : '') });
  env.appendChild(el('div', { className: 'me-env-flap' }));
  env.appendChild(el('div', { className: 'me-env-body' }));
  center.appendChild(timer);
  center.appendChild(env);
  if (ME.state && ME.state.phase === 'lobby') {
    const big = el('button', { id: 'me-big-start', className: 'btn b-grn me-big-start' }, '▶ НАЧАТЬ РАУНД');
    big.onclick = () => meStartRound();
    center.appendChild(big);
  }
  center.appendChild(el('div', { id: 'me-center-note', className: 'me-center-note' }, ''));
  table.appendChild(center);
  const qText = openNow && ME.state.question ? ME.state.question.q : '...?';
  table.appendChild(el('div', { className: 'me-env-q' + (openNow ? '' : ' hidden') + (settled ? ' settled' : '') }, qText));

  const stMap = ME.state && ME.state.seats ? ME.state.seats : {};
  let leaderId = null;
  Object.entries(stMap).forEach(([pid, s]) => {
    if (s && s.pts > 0 && (!leaderId || s.pts > stMap[leaderId].pts)) leaderId = pid;
  });
  order.forEach((pid, idx) => {
    const p = ME.players[pid] || { n: pid, isBot: pid.startsWith('bot_') };
    const stt = stMap[pid] || { status: 'waiting' };
    const seat = el('div', { className: 'me-seat', style: 'left:' + meSeatX(idx, order.length) + ';top:' + meSeatY(idx, order.length) });
    const ring = el('div', { className: 'me-ring' + (stt.status === 'thinking' ? ' thinking' : stt.status === 'ready' ? ' ready' : '') });
    ring.style.setProperty('--sc', meMeColor(idx));
    const av = el('div', { className: 'me-av' });
    if (p.av) av.appendChild(el('img', { src: p.av })); else av.innerText = p.isBot ? '🤖' : '🌙';
    ring.appendChild(av);
    const gain = phase === 'reveal' && ME.state.results && ME.state.results[pid];
    if (gain && gain.pts) ring.appendChild(el('div', { className: 'me-gain' }, '+' + gain.pts));
    seat.appendChild(ring);
    if (pid === leaderId) seat.appendChild(el('div', { className: 'me-crown' }, '👑'));
    seat.appendChild(el('div', { className: 'me-name' }, (p.n || pid) + (pid === myId ? ' [ТЫ]' : '')));
    seat.appendChild(el('div', { className: 'me-id' }, '#' + (p.id || pid)));
    const badge = el('div', { className: 'me-badge ' + (stt.status || 'waiting') }, meStatusText(stt, pid));
    seat.appendChild(badge);
    table.appendChild(seat);
  });
  table.appendChild(el('div', { id: 'me-reveals', className: 'me-reveals' }));
}

function meUpdateHud() {
  if (!ME.state) return;
  const round = (ME.state.round || 0) + '/' + ME.totalRounds;
  const roundEl = document.getElementById('me-round');
  if (roundEl) roundEl.innerText = round;
  const roundHud = document.getElementById('me-round-hud');
  if (roundHud) roundHud.innerText = 'КРУГ: ' + round;
  const spicyBadge = document.getElementById('me-spicy-badge');
  if (spicyBadge) spicyBadge.style.display = ME.state.spicy ? 'inline-block' : 'none';
  const spicyIcon = document.getElementById('me-spicy-icon');
  if (spicyIcon) spicyIcon.innerText = ME.state.spicy ? ' 🌶️' : '';
  const ownerName = document.getElementById('me-owner-name');
  if (ownerName) {
    const owner = ME.players[ME.owner];
    ownerName.innerText = owner ? (owner.n || ME.owner) : '—';
  }
  const busy = ME.state.phase === 'question' || ME.state.phase === 'answer' || ME.state.phase === 'reveal';
  meSetStartLocked(busy);
}

function meSetStartLocked(locked) {
  ['me-start-btn', 'me-bots-btn', 'me-big-start'].forEach(id => {
    const b = document.getElementById(id);
    if (!b) return;
    b.style.display = 'inline-block';
    b.disabled = !!locked;
  });
}

function meRoomTick(st) {
  const note = document.getElementById('me-center-note');
  if (st.phase === 'lobby') {
    meSetTimer(null);
    const env = document.querySelector('.me-envelope');
    if (env) env.className = 'me-envelope idle';
    const qPlate = document.querySelector('.me-env-q');
    if (qPlate) qPlate.classList.add('hidden');
    if (note) note.innerText = 'Ждём игроков...';
  } else if (st.phase === 'question') {
    meSetTimer(st.deadline);
    const env = document.querySelector('.me-envelope');
    const q = st.question;
    const qPlate = document.querySelector('.me-env-q');
    if (env && q) {
      env.classList.remove('idle'); env.classList.add('open');
      if (qPlate) { qPlate.innerText = q.q; qPlate.classList.remove('hidden'); }
    }
    if (note) note.innerText = 'Раунд ' + st.round;
  } else if (st.phase === 'answer') {
    meSetTimer(st.roundEndTime || st.deadline);
    const env = document.querySelector('.me-envelope');
    const q = st.question;
    const qPlate = document.querySelector('.me-env-q');
    if (env && q) {
      env.classList.remove('idle'); env.classList.add('open');
      if (qPlate) { qPlate.innerText = q.q; qPlate.classList.remove('hidden'); }
    }
    if (note) note.innerText = 'Пишите ответы! ⏱';
  } else if (st.phase === 'reveal') {
    meSetTimer(null);
    const qPlate = document.querySelector('.me-env-q');
    if (qPlate) qPlate.classList.add('hidden');
    if (st.results && Object.keys(st.results).length) meRunReveal(st);
  } else if (st.phase === 'final') {
    meSetTimer(null);
    meShowFinal(st);
  }
}

function meSetTimer(deadline) {
  clearInterval(ME.timer);
  ME.timer = null;
  const el2 = document.getElementById('me-timer');
  if (!deadline) { if (el2) { el2.innerText = '⏱ --'; el2.classList.remove('hot'); } return; }
  const tick = () => {
    const node = document.getElementById('me-timer');
    if (!node) return;
    const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    node.innerText = '⏱ ' + String(left).padStart(2, '0');
    node.classList.toggle('hot', left > 0 && left <= 5);
    if (left <= 0) clearInterval(ME.timer);
  };
  tick();
  ME.timer = setInterval(tick, 500);
}

function meRunReveal(st) {
  const note = document.getElementById('me-center-note');
  const box = document.getElementById('me-reveals');
  if (!box) return;
  box.innerHTML = '';
  const order = ME.order.slice();
  order.sort((a, b) => ((st.results[b] && st.results[b].pts) || 0) - ((st.results[a] && st.results[a].pts) || 0));
  order.forEach(pid => {
    const p = ME.players[pid] || { n: pid };
    const res = st.results && st.results[pid] || { answer: '—', lvl: 1, pts: 0, name: '—' };
    const info = meLevelInfo(res.lvl);
    const card = document.createElement('div');
    card.className = 'me-rcard' + (res.lvl >= 7 ? ' gold' : '');
    card.style.setProperty('--lc', info.color);
    card.style.animationDelay = (box.children.length * 0.15) + 's';
    card.innerHTML = '<div class="me-rcard-name">' + (p.n || pid) + (pid === myId ? ' [ТЫ]' : '') + '</div>' +
      '<div class="me-rcard-ans">' + (res.answer || '—') + '</div>' +
      '<div class="me-rcard-lvl">' + info.name + '</div>' +
      '<div class="me-rcard-pts">+' + info.points + '</div>';
    box.appendChild(card);
  });
  if (note) note.innerText = 'Вскрытие! Следующий раунд через 7 сек';
}

function meShowFinal(st) {
  try {
    const seats = (st && st.seats) || {};
    const table = document.getElementById('me-final-table');
    const podium = document.getElementById('me-podium');
    if (!table || !podium) return;
    const sorted = Object.entries(seats).sort((a, b) => (b[1].pts || 0) - (a[1].pts || 0));
    podium.innerHTML = '';
    table.innerHTML = '';
    sorted.forEach(([pid, r], idx) => {
      const p = ME.players[pid] || { n: pid };
      table.appendChild(el('tr', { className: pid === myId ? 'me-row-me' : '' }, '<td>' + (idx + 1) + '</td><td>' + (p.n || pid) + (pid === myId ? ' [ТЫ]' : '') + '</td><td>' + (r.pts || 0) + '</td>'));
    });
    const top3 = sorted.slice(0, 3);
    const places = [{ entry: top3[1], place: 2 }, { entry: top3[0], place: 1 }, { entry: top3[2], place: 3 }];
    places.forEach(({ entry, place }) => {
      if (!entry) return;
      const [pid, r] = entry;
      const p = ME.players[pid] || { n: pid };
      const pod = el('div', { className: 'me-pod-place p' + place });
      pod.appendChild(el('div', { className: 'me-pod-rank' }, place === 1 ? '👑' : place === 2 ? '🥈' : '🥉'));
      const av = el('div', { className: 'me-pod-av' });
      if (p.av) av.appendChild(el('img', { src: p.av })); else av.innerText = p.isBot ? '🤖' : '🌙';
      pod.appendChild(av);
      pod.appendChild(el('div', { className: 'me-pod-name' }, p.n || pid));
      pod.appendChild(el('div', { className: 'me-pod-pts' }, (r.pts || 0) + ' pts'));
      if (place === 1) pod.appendChild(el('div', { className: 'me-pod-title' }, 'ЧЕМПИОН • МАСТЕР КОНВЕРТОВ!'));
      podium.appendChild(pod);
    });
    const best = document.getElementById('me-best');
    if (best) {
      best.innerHTML = '<b>ЛУЧШИЕ ОТВЕТЫ</b>';
      Object.values((st && st.results) || {}).sort((a, b) => (b.pts || 0) - (a.pts || 0)).slice(0, 3).forEach(r => {
        best.appendChild(el('div', {}, '«' + (r.answer || '—') + '» — ' + (r.name || '') + ' +' + (r.pts || 0)));
      });
    }
    document.getElementById('me-room').style.display = 'none';
    document.getElementById('me-final').style.display = 'block';
    const settings = document.getElementById('me-settings');
    if (settings) settings.style.display = 'none';
  } catch (err) {
    console.error(err);
    alert('Ошибка финала: ' + err.message);
  }
}

async function meSubmitAnswer(text) {
  if (!ME.state || ME.state.phase !== 'answer') return tp('* Сейчас нельзя отвечать!');
  if (ME.state.answers && ME.state.answers[myId]) return tp('* Ты уже ответил!');
  if (!text || !text.trim()) return tp('* Напиши ответ!');
  const round = ME.state.round;
  const q = meFullQ(ME.state.question);
  const clean = text.trim();
  const rated = await Promise.race([meRate(clean, q), new Promise(r => setTimeout(() => r({ lvl: 5, reason: 'timeout' }), 1500))]);
  const info = meLevelInfo(rated.lvl);
  const ans = { text: clean, lvl: rated.lvl, pts: info.points, ts: Date.now() };
  ME.state = Object.assign({}, ME.state, {
    answers: Object.assign({}, ME.state.answers, { [myId]: ans }),
    seats: Object.assign({}, ME.state.seats, { [myId]: Object.assign({}, (ME.state.seats || {})[myId], { status: 'ready' }) })
  });
  if (ME.local) {
    meCheckAllAnswered();
  } else if (ME.ref) {
    ME.ref.child('answers/' + round + '/' + myId).set(ans).catch(meFirebaseError);
    ME.ref.child('state/seats/' + myId + '/status').set('ready').catch(meFirebaseError);
  }
  meRenderSeats();
  tp('* Ответ отправлен!');
  const inp = document.getElementById('me-answer-inp');
  if (inp) inp.value = '';
}


function meSendChat() {
  const inp = document.getElementById('me-chat-inp');
  const t = inp.value.trim();
  if (!t || !ME.ref) return;
  inp.value = '';
  ME.ref.child('chat').push({ n: st.l('nk') || 'Путник', t, ts: Date.now() }).catch(meFirebaseError);
}

function meAppendChatMsg(m) {
  const box = document.getElementById('me-chat-msgs');
  if (!box || !m) return;
  const d = el('div', { className: 'me-chat-msg' });
  const time = m.ts ? new Date(m.ts).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : '';
  d.appendChild(el('span', { className: 'me-chat-time' }, '[' + time + '] '));
  d.appendChild(el('b', { style: 'color:' + meMeColor(ME.order.indexOf(myId)) }, m.n + ': '));
  d.appendChild(document.createTextNode(m.t));
  box.appendChild(d);
  box.scrollTop = box.scrollHeight;
}

async function meLoadChat() {
  if (!ME.ref) return;
  const snap = await ME.ref.child('chat').limitToLast(60).once('value');
  const box = document.getElementById('me-chat-msgs');
  if (!box) return;
  box.innerHTML = '';
  Object.values(snap.val() || {}).forEach(m => meAppendChatMsg(m));
}

function meShare() {
  const st = ME.state;
  if (!st || !st.seats) return;
  const sorted = Object.entries(st.seats).sort((a, b) => (b[1].pts || 0) - (a[1].pts || 0));
  const top = sorted.slice(0, 3).map(([pid, r], i) => (i + 1) + '. ' + ((ME.players[pid] || {}).n || pid) + ' — ' + (r.pts || 0) + ' pts').join('\n');
  const text = '🌙 ЛУННЫЙ КОНВЕРТ 🌙\n' + top + '\n\nИграю в MOON!';
  if (navigator.share) navigator.share({ title: 'Лунный конверт', text }).catch(() => {});
  else { navigator.clipboard.writeText(text).then(() => tp('* Результат скопирован!')); }
}

function meLeave(silent) {
  clearInterval(ME.timer);
  ME.timer = null;
  if (ME.ref) {
    ME.ref.child('members/' + myId).remove();
    ME.ref.child('members').off();
    ME.ref.child('state').off();
    ME.ref.child('chat').off('child_added');
    ME.ref.child('answers/' + myId).remove();
    ME.ref = null;
  }
  ME.state = null; ME.players = {}; ME.order = []; ME.bots = false; ME.owner = null;
  document.getElementById('me-room').style.display = 'none';
  document.getElementById('me-final').style.display = 'none';
  document.getElementById('gp-room').style.display = 'none';
  document.getElementById('gp-lobby').style.display = 'flex';
  meSetChatVisible(false);
  meSetStartLocked(false);
  if (!silent) tp('* Ты вышел из комнаты.');
}

function meStartRound() {
  if (ME.state && ['question', 'answer', 'reveal'].includes(ME.state.phase)) return;
  try {
    if (!ME.local) {
      meDetach();
      ME.local = true;
      ME.isHost = true;
      ME.owner = myId;
      ME.bots = true;
      ME.code = ME.code || 'LOCAL';
      ME.state = { phase: 'lobby', round: 0, totalRounds: ME.totalRounds, spicy: false, seats: {}, answers: {} };
      ME.players = { [myId]: { id: myId, n: st.l('nk') || 'Путник', av: st.l('av') || '', isBot: false } };
      ME.order = [myId];
    }
    meLocalStart();
  } catch (err) {
    console.error(err);
    alert('Ошибка старта: ' + err.message);
  }
}

function meStartGame(withBots) {
  if (ME.local) return meLocalStart();
  if (!meOwner() || !ME.ref) return;
  const fill = withBots || (document.getElementById('me-fill-bots-chk') && document.getElementById('me-fill-bots-chk').checked);
  ME.bots = !!fill;
  meBotFill();
  const cats = ME.cats.length ? ME.cats : ME_CAT_POOL.map(c => c.id);
  const spicy = document.getElementById('me-spicy-chk') ? document.getElementById('me-spicy-chk').checked : false;
  ME.state = { phase: 'lobby', round: 0, totalRounds: ME.totalRounds, cats, spicy, seats: {}, answers: {} };
  meRoomTick(ME.state); meUpdateHud();
  ME.ref.child('state').set({
    phase: 'lobby', round: 0, totalRounds: ME.totalRounds,
    cats, spicy, question: null, roundEndTime: 0, results: {}, seats: {}
  }).catch(meFirebaseError);
  meNextRound();
}

function meFirebaseError(err) {
  const msg = String((err && (err.code || err.message)) || err);
  if (/PERMISSION_DENIED|permission_denied/i.test(msg)) {
    if (typeof gpWarn === 'function') gpWarn('Нет доступа к базе Firebase — проверь Rules в консоли Firebase');
    else alert('Нет доступа к базе Firebase — проверь Rules в консоли Firebase');
  }
}

function meNextRound() {
  if (!meOwner() || !ME.ref || !ME.state) return;
  const r = (ME.state.round || 0) + 1;
  if (r > ME.totalRounds) {
    ME.state = Object.assign({}, ME.state, { phase: 'final' });
    ME.ref.child('state').update({ phase: 'final' }).catch(meFirebaseError);
    return;
  }
  const q = mePickQuestion();
  const prevSeats = ME.state.seats || {};
  const newSeats = {};
  Object.keys(ME.players).forEach(pid => {
    newSeats[pid] = { status: 'thinking', pts: (prevSeats[pid] && prevSeats[pid].pts) || 0 };
  });
  const patch = {
    phase: 'answer', round: r,
    question: { q: q.q, kw: q.kw, c: q.c },
    roundEndTime: Date.now() + ME_ROUND_MS,
    results: {}, seats: newSeats
  };
  ME.state = Object.assign({}, ME.state, patch);
  meRoomTick(ME.state); meRenderSeats(); meUpdateHud();
  ME.ref.child('state').update(patch).catch(meFirebaseError);
  ME.ref.child('answers/' + r).remove().catch(meFirebaseError);
}

function meAllAnswered() {
  const st = ME.state;
  if (!st || !st.answers) return false;
  const live = Object.keys(ME.players);
  if (!live.length) return false;
  return live.every(pid => st.answers[pid]);
}

async function meReveal() {
  if (!meOwner() || !ME.ref || !ME.state || ME.state.phase !== 'answer') return;
  ME.state = Object.assign({}, ME.state, { phase: 'reveal' });
  ME.ref.child('state').update({ phase: 'reveal' }).catch(meFirebaseError);
  const answers = ME.state.answers || {};
  const q = ME.state.question;
  const question = meFullQ(q);
  const results = {};
  const seats = {};
  const prevPts = {};
  Object.entries(ME.state.seats || {}).forEach(([pid, s]) => { prevPts[pid] = s.pts || 0; });
  const rateResults = await Promise.all(Object.keys(ME.players).map(async (pid) => {
    const ans = answers[pid];
    const text = ans ? ans.text : '';
    const res = ans && ans.lvl ? { lvl: ans.lvl, reason: 'client' } : await Promise.race([meRate(text, question), new Promise(r => setTimeout(() => r({ lvl: 5, reason: 'timeout' }), 8000))]);
    return [pid, text, res];
  }));
  for (const [pid, text, res] of rateResults) {
    const info = meLevelInfo(res.lvl);
    results[pid] = { answer: text || '—', lvl: res.lvl, pts: info.points, name: info.name, color: info.color, reason: res.reason };
    seats[pid] = { status: 'revealed', lvl: res.lvl, pts: (prevPts[pid] || 0) + info.points };
  }
  ME.ref.child('state').update({ phase: 'reveal', results, seats, revealAt: Date.now() }).catch(meFirebaseError);
  ME.state = Object.assign({}, ME.state, { phase: 'reveal', results, seats });
  setTimeout(() => {
    if (!ME.ref || !ME.state || ME.state.phase !== 'reveal') return;
    if (ME.state.round >= ME.totalRounds) {
      ME.state = Object.assign({}, ME.state, { phase: 'final' });
      ME.ref.child('state').update({ phase: 'final' }).catch(meFirebaseError);
    } else meNextRound();
  }, 7000);
}


function meSetRounds(n) {
  ME.totalRounds = n;
  document.querySelectorAll('#me-rounds-chips button').forEach(b => {
    b.classList.toggle('b-grn', b.innerText.trim() === String(n));
  });
  const rd = document.getElementById('me-round');
  if (rd) rd.innerText = '0/' + n;
}

function mePlayAgain() {
  if (ME.local) {
    document.getElementById('me-final').style.display = 'none';
    document.getElementById('me-room').style.display = 'block';
    const settings = document.getElementById('me-settings');
    if (settings) settings.style.display = 'block';
    ME.state = Object.assign({}, ME.state, { seats: {}, results: {}, answers: {}, round: 0 });
    Object.keys(ME.players).forEach(pid => { ME.players[pid].score = 0; });
    return meStartRound();
  }
  if (!meOwner() || !ME.ref) return;
  ME.ref.child('state').set({
    phase: 'lobby', round: 0, totalRounds: ME.totalRounds,
    cats: ME.cats, spicy: false, question: null, deadline: 0, results: {}, seats: {}, answers: {}
  });
  document.getElementById('me-final').style.display = 'none';
  document.getElementById('me-room').style.display = 'block';
}

// Owner tick: advance phases when timers expire or everyone has answered
setInterval(() => {
  if (!meOwner() || !ME.state) return;
  const st = ME.state;
  if (st.phase === 'answer' && (Date.now() > st.roundEndTime + 500 || meAllAnswered())) meReveal();
}, 1000);
