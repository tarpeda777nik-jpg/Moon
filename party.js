let db = null, myId = st.l('uid') || '';
let friends = {}, onlineMap = {}, usersCache = {};
let cinRef = null, cinCode = null, cinSyncLock = false, curVidUrl = '', cinOwner = null, ytPlayer = null;

function loadJs(u) {
  return new Promise(r => { let s = document.createElement('script'); s.src = u; s.onload = r; document.head.appendChild(s); });
}

function el(tag, attrs, html) {
  let d = document.createElement(tag);
  if (attrs) Object.entries(attrs).forEach(([k, v]) => {
    if (k === 'style') d.style.cssText = v;
    else if (k === 'className') d.className = v;
    else d.setAttribute(k, v);
  });
  if (html !== undefined) d.innerHTML = html;
  return d;
}

async function initNet() {
  let g = 'https://www.gstatic.' + 'com/firebasejs/10.12.2/';
  await loadJs(g + 'firebase-app-compat.js');
  await loadJs(g + 'firebase-database-compat.js');
  firebase.initializeApp({
    apiKey: "AIzaSyA4jb1vmx7Yh5b2EWv80fOn3IaKlXC6Kgo",
    authDomain: "moon-bf07e.firebaseapp." + "com",
    databaseURL: "https://moon-bf07e-default-rtdb.firebaseio." + "com",
    projectId: "moon-bf07e",
    storageBucket: "moon-bf07e.firebasestorage." + "app",
    messagingSenderId: "362123155032",
    appId: "1:362123155032:web:a0dcf889b105e396155c2d"
  });
  db = firebase.database();
  if (!myId) {
    let snap = await db.ref('meta/count').transaction(c => (c || 0) + 1);
    myId = String(snap.snapshot.val()).padStart(5, '0');
    st.s('uid', myId);
  }
  document.getElementById('my-id-show').innerText = '#' + myId;
  saveProfileNet();

  let r = db.ref('online/' + myId);
  r.set(true); r.onDisconnect().remove();

  db.ref('users').on('value', s => { usersCache = s.val() || {}; renderFriends(); });
  db.ref('online').on('value', s => { onlineMap = s.val() || {}; renderFriends(); });
  db.ref('friends/' + myId).on('value', s => { friends = s.val() || {}; renderFriends(); });
  db.ref('notifs/' + myId).on('value', s => renderNotifs(s.val() || {}));
}

function saveProfileNet() {
  if (!db || !myId) return;
  db.ref('users/' + myId).update({ n: st.l('nk') || 'Путник', id: myId, av: st.l('av') || '' });
}

async function searchPlayer() {
  let q = document.getElementById('search-id').value.replace('#', '').trim();
  let box = document.getElementById('search-res');
  box.innerHTML = '';
  if (!q || q === myId) {
    box.appendChild(el('span', { style: 'font-size:8px;color:#ff6b6b' }, '* Введи чужой ID'));
    return;
  }
  let snap = await db.ref('users/' + q).once('value');
  let u = snap.val();
  if (!u) {
    box.appendChild(el('span', { style: 'font-size:8px;color:#ff6b6b' }, '* Игрок не найден'));
    return;
  }
  let row = el('div', { className: 'friend-item', style: 'margin-top:8px' });
  let left = el('span', { style: 'display:flex;align-items:center;gap:8px' });
  let av = el('span', { className: 'mini-av' });
  if (u.av) av.appendChild(el('img', { src: u.av })); else av.innerText = '🌙';
  left.appendChild(av);
  left.appendChild(document.createTextNode(u.n));
  let btn = el('button', { className: 'btn b-grn' }, '+ В ДРУЗЬЯ');
  btn.onclick = () => sendFriendReq(u.id);
  row.appendChild(left);
  row.appendChild(btn);
  box.appendChild(row);
}
function sendFriendReq(toId) {
  db.ref('notifs/' + toId + '/fr_' + myId).set({ type: 'friend', from: myId, nick: st.l('nk') || 'Путник' });
  tp('* Запрос в друзья отправлен!');
}

async function acceptFriend(k, fid, fnick) {
  await db.ref('friends/' + myId + '/' + fid).set({ id: fid, n: fnick });
  await db.ref('friends/' + fid + '/' + myId).set({ id: myId, n: st.l('nk') || 'Путник' });
  delNotif(k); tp('* Теперь вы друзья!');
}

function renderFriends() {
  let box = document.getElementById('friends-list');
  if (!box) return;
  box.innerHTML = '';
  let arr = Object.values(friends);
  if (!arr.length) {
    box.appendChild(el('p', { style: 'font-size:8px;color:#9aa3bd' }, '* Добавь друга по ID выше.'));
    return;
  }
  arr.forEach(f => {
    let u = usersCache[f.id] || f, on = !!onlineMap[f.id];
    let d = el('div', { className: 'friend-item', style: 'justify-content:space-between' });
    let left = el('span', { style: 'display:flex;align-items:center;gap:8px' });
    let av = el('span', { className: 'mini-av' });
    if (u.av) av.appendChild(el('img', { src: u.av })); else av.innerText = '🌙';
    left.appendChild(av);
    left.appendChild(el('span', { className: 'dot ' + (on ? 'on' : '') }));
    left.appendChild(document.createTextNode(u.n));
    let btn = el('button', { className: 'btn b-grn' }, '🎬 В КИНО');
    btn.onclick = () => inviteFriendToCinema(f.id);
    d.appendChild(left);
    d.appendChild(btn);
    box.appendChild(d);
  });
}

function inviteFriendToCinema(fid) {
  if (!cinCode) createCinema();
  db.ref('notifs/' + fid + '/cin_' + myId).set({
    type: 'cinema',
    nick: st.l('nk') || 'Путник',
    room: cinCode
  });
  let u = usersCache[fid] || { n: '#' + fid };
  tp('* Приглашение в зал #' + cinCode + ' отправлено: ' + u.n);
}

function toggleCinFriends() {
  let box = document.getElementById('cin-invite-box');
  if (box.style.display === 'flex') { box.style.display = 'none'; return; }
  box.innerHTML = '';
  let arr = Object.values(friends);
  if (!arr.length) {
    box.appendChild(el('span', { style: 'font-size:8px;color:#9aa3bd' }, '* У тебя пока нет друзей. Добавь их во вкладке ДРУЗЬЯ!'));
  }
  arr.forEach(f => {
    let u = usersCache[f.id] || f;
    let b = el('button', { className: 'btn b-grn' }, '+ ' + u.n);
    b.onclick = () => { inviteFriendToCinema(f.id); box.style.display = 'none'; };
    box.appendChild(b);
  });
  box.style.display = 'flex';
}

function renderNotifs(data) {
  let list = Object.entries(data), b = document.getElementById('notif-badge');
  b.style.display = list.length ? 'inline-block' : 'none';
  b.innerText = list.length;
  let box = document.getElementById('notif-list');
  box.innerHTML = '';
  if (!list.length) {
    box.appendChild(el('p', { style: 'font-size:9px;color:#9aa3bd' }, '* Новых уведомлений нет.'));
    return;
  }
  list.forEach(([k, v]) => {
    let d = el('div', { className: 'notif-item' });
    let txt = el('span');
    let btns = el('div');
    let delBtn = el('button', { className: 'btn b-red' }, '✖');
    delBtn.onclick = () => delNotif(k);

    if (v.type === 'friend') {
      txt.innerText = '☺ Игрок ' + v.nick + ' хочет добавить вас в друзья!';
      let accBtn = el('button', { className: 'btn b-grn' }, '✔ ПРИНЯТЬ');
      accBtn.onclick = () => acceptFriend(k, v.from, v.nick);
      btns.appendChild(accBtn);
    } else if (v.type === 'cinema') {
      txt.innerText = '🎬 ' + v.nick + ' зовёт в кинозал #' + v.room + '!';
      let accBtn = el('button', { className: 'btn b-grn' }, '✔ ВОЙТИ');
      accBtn.onclick = () => acceptCinema(k, v.room);
      btns.appendChild(accBtn);
    } else {
      txt.innerText = '🔔 ' + (v.text || v.nick || 'Новое уведомление');
    }
    btns.appendChild(delBtn);
    d.appendChild(txt);
    d.appendChild(btns);
    box.appendChild(d);
  });
}

function delNotif(k) { db.ref('notifs/' + myId + '/' + k).remove(); }
function createCinema() {
  let code = Math.random().toString(36).substring(2, 6).toUpperCase();
  db.ref('cinema/' + code + '/owner').set(myId);
  openCinema(code);
}

function joinCinema() {
  let code = document.getElementById('cin-code-inp').value.replace('#', '').trim().toUpperCase();
  if (!code) return tp('* Введи код зала!');
  openCinema(code);
}

function acceptCinema(k, code) {
  delNotif(k);
  tab('cinema', '* Подключаемся к кинозалу...');
  openCinema(code);
}

function openCinema(code) {
  if (cinRef) leaveCinema(true);
  cinCode = code;
  cinOwner = null;
  document.getElementById('cin-lobby').style.display = 'none';
  document.getElementById('cin-room').style.display = 'block';
  document.getElementById('cin-room-id').innerText = '#' + code;

  cinRef = db.ref('cinema/' + code);

  let me = cinRef.child('members/' + myId);
  me.set({ id: myId, n: st.l('nk') || 'Путник' });
  me.onDisconnect().remove();

  cinRef.child('owner').on('value', s => {
    cinOwner = s.val();
    if (!cinOwner) {
      cinRef.child('owner').set(myId);
      cinOwner = myId;
    }
    let isOwner = (cinOwner === myId);
    let urlBar = document.getElementById('cin-url-bar');
    if (urlBar) urlBar.style.display = isOwner ? 'flex' : 'none';
    if (curVidUrl) renderCinemaPlayer(curVidUrl);
  });

  cinRef.child('members').on('value', s => {
    let ms = s.val() || {};
    let box = document.getElementById('cin-members');
    if (!box) return;
    box.innerHTML = '';
    box.appendChild(el('span', { style: 'font-size:8px;color:#9aa3bd' }, 'В ЗАЛЕ:'));
    Object.entries(ms).forEach(([id, m]) => {
      let u = usersCache[id] || m;
      let tag = el('span', { style: 'display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,0.07);padding:4px 8px;border-radius:8px;font-size:9px' });
      let av = el('span', { className: 'mini-av' });
      if (u.av) av.appendChild(el('img', { src: u.av })); else av.innerText = '🌙';
      tag.appendChild(av);
      tag.appendChild(document.createTextNode(u.n + (id === cinOwner ? ' 👑' : '')));
      box.appendChild(tag);
    });
  });

  cinRef.child('state').on('value', s => {
    let stData = s.val();
    if (!stData) return;
    if (stData.url && stData.url !== curVidUrl) {
      curVidUrl = stData.url;
      renderCinemaPlayer(stData.url);
      return;
    }
    if (cinOwner === myId) return;

    let v = document.getElementById('cin-vid');
    if (v) {
      cinSyncLock = true;
      if (Math.abs(v.currentTime - (stData.time || 0)) > 1.5) v.currentTime = stData.time || 0;
      if (stData.paused) v.pause(); else v.play().catch(() => {});
      setTimeout(() => { cinSyncLock = false; }, 300);
    }

    if (ytPlayer && typeof ytPlayer.getPlayerState === 'function') {
      cinSyncLock = true;
      if (Math.abs(ytPlayer.getCurrentTime() - (stData.time || 0)) > 1.5) ytPlayer.seekTo(stData.time || 0, true);
      if (stData.paused) ytPlayer.pauseVideo(); else ytPlayer.playVideo();
      setTimeout(() => { cinSyncLock = false; }, 400);
    }
  });

  cinRef.child('chat').limitToLast(50).on('value', s => {
    let box = document.getElementById('cin-msgs');
    box.innerHTML = '';
    Object.values(s.val() || {}).forEach(m => {
      let d = el('div', { className: 'cin-msg' });
      let b = el('b', { style: 'color:var(--ac)' }, m.n + ': ');
      d.appendChild(b);
      d.appendChild(document.createTextNode(m.t));
      box.appendChild(d);
    });
    box.scrollTop = box.scrollHeight;
  });
}

function leaveCinema(silent) {
  if (cinRef) {
    cinRef.child('members/' + myId).remove();
    cinRef.child('members').off();
    cinRef.child('owner').off();
    cinRef.child('state').off();
    cinRef.child('chat').off();
    cinRef = null;
  }
  if (ytPlayer && ytPlayer.destroy) { try { ytPlayer.destroy(); } catch (e) {} }
  ytPlayer = null;
  cinCode = null;
  cinOwner = null;
  curVidUrl = '';
  let scr = document.getElementById('cin-screen');
  scr.innerHTML = '';
  scr.appendChild(el('p', { style: 'font-size:9px;color:#9aa3bd;margin:auto' }, '* Вставь ссылку на видео сверху, чтобы начать просмотр.'));
  document.getElementById('cin-invite-box').style.display = 'none';
  document.getElementById('cin-room').style.display = 'none';
  document.getElementById('cin-lobby').style.display = 'flex';
  if (!silent) tp('* Ты вышел из кинозала.');
}
function setCinemaVideo() {
  if (cinOwner !== myId) return tp('* Только создатель зала может менять видео!');
  let url = document.getElementById('cin-url').value.trim();
  if (!url || !cinRef) return;
  cinRef.child('state').set({ url: url, time: 0, paused: false, by: myId, ts: Date.now() });
}

function parseVideoEmbed(url) {
  try {
    let u = new URL(url);
    let h = u.hostname.replace('www.', '');
    let parts = u.pathname.split('/').filter(Boolean);

    if (h === 'youtu.be' && parts.at(0)) {
      return { type: 'yt', id: parts.at(0) };
    }
    if (h.endsWith('youtube.com')) {
      let vid = u.searchParams.get('v') || ((parts.at(0) === 'embed' || parts.at(0) === 'shorts') ? parts.at(1) : null);
      if (vid) return { type: 'yt', id: vid };
    }
    if ((h === 'vk.com' || h === 'vkvideo.ru') && parts.at(0) && parts.at(0).startsWith('video')) {
      let nums = parts.at(0).slice(5).split('_');
      if (nums.length === 2) {
        return { type: 'iframe', src: 'https://vk.' + 'com/video_ext.php?oid=' + nums.at(0) + '&id=' + nums.at(1) + '&autoplay=1' };
      }
    }
    if (h === 'rutube.ru' && parts.at(0) === 'video' && parts.at(1)) {
      return { type: 'iframe', src: 'https://rutube.' + 'ru/play/embed/' + parts.at(1) };
    }
  } catch (e) {}
  return { type: 'video', src: url };
}

function renderCinemaPlayer(url) {
  let box = document.getElementById('cin-screen');
  box.innerHTML = '';
  let p = parseVideoEmbed(url);
  let isOwner = (cinOwner === myId);
  if (ytPlayer && ytPlayer.destroy) { try { ytPlayer.destroy(); } catch (e) {} ytPlayer = null; }

  let wrap = el('div', { style: 'width:100%;display:flex;flex-direction:column;position:relative' });
  let stage = el('div', { style: 'position:relative;width:100%;height:360px' });

  if (p.type === 'yt') {
    stage.appendChild(el('div', { id: 'yt-box', style: 'width:100%;height:100%' }));
    if (!isOwner) stage.appendChild(el('div', { style: 'position:absolute;inset:0;z-index:5;cursor:not-allowed' }));
    wrap.appendChild(stage);
  } else if (p.type === 'iframe') {
    stage.appendChild(el('iframe', { src: p.src, allow: 'autoplay; fullscreen; encrypted-media', allowfullscreen: 'true' }));
    if (!isOwner) stage.appendChild(el('div', { style: 'position:absolute;inset:0;z-index:5;cursor:not-allowed' }));
    wrap.appendChild(stage);
  } else {
    let vAttrs = { id: 'cin-vid', src: p.src, autoplay: 'true', playsinline: 'true' };
    if (isOwner) vAttrs.controls = 'true';
    let v = el('video', vAttrs);
    wrap.appendChild(v);
    if (isOwner) {
      const pushSync = () => {
        if (cinSyncLock || !cinRef) return;
        cinRef.child('state').update({ time: v.currentTime, paused: v.paused, by: myId, ts: Date.now() });
      };
      v.onplay = pushSync;
      v.onpause = pushSync;
      v.onseeked = pushSync;
    }
  }

  if (!isOwner) {
    let bar = el('div', { style: 'display:flex;align-items:center;justify-content:space-between;padding:6px 10px;background:#0d101b;font-size:9px;width:100%' });
    bar.appendChild(el('span', null, '👑 Управляет создатель зала'));
    let right = el('div', { style: 'display:flex;align-items:center;gap:8px' });
    if (p.type === 'video' || p.type === 'yt') {
      let volSpan = el('span', null, '🔊 ');
      let rng = el('input', { type: 'range', min: '0', max: '100', value: '100', style: 'width:80px' });
      rng.oninput = () => {
        if (p.type === 'video') { let v = document.getElementById('cin-vid'); if (v) v.volume = rng.value / 100; }
        if (p.type === 'yt' && ytPlayer) ytPlayer.setVolume(rng.value);
      };
      volSpan.appendChild(rng);
      right.appendChild(volSpan);
    }
    let fsBtn = el('button', { className: 'btn' }, '⛶');
    fsBtn.onclick = () => box.requestFullscreen();
    right.appendChild(fsBtn);
    bar.appendChild(right);
    wrap.appendChild(bar);
  }

  box.appendChild(wrap);

  if (p.type === 'yt') {
    const initYT = () => {
      ytPlayer = new YT.Player('yt-box', {
        videoId: p.id,
        playerVars: { autoplay: 1, controls: isOwner ? 1 : 0, disablekb: isOwner ? 0 : 1, rel: 0 },
        events: {
          onStateChange: e => {
            if (!isOwner || cinSyncLock || !cinRef) return;
            let paused = (e.data === 2);
            if (e.data === 1 || e.data === 2) {
              cinRef.child('state').update({ time: ytPlayer.getCurrentTime(), paused: paused, by: myId, ts: Date.now() });
            }
          }
        }
      });
    };
    if (window.YT && window.YT.Player) initYT();
    else {
      window.onYouTubeIframeAPIReady = initYT;
      if (!document.getElementById('yt-api-js')) {
        let s = document.createElement('script');
        s.id = 'yt-api-js';
        s.src = 'https://www.youtube.' + 'com/iframe_api';
        document.head.appendChild(s);
      }
    }
  }
}

function sendCinemaChat() {
  let inp = document.getElementById('cin-chat-inp');
  let t = inp.value.trim();
  if (!t || !cinRef) return;
  inp.value = '';
  cinRef.child('chat').push({ n: st.l('nk') || 'Путник', t: t });
}

async function saveAccPass() {
  let p = document.getElementById('my-pass-inp').value.trim();
  if (p.length < 4) return tp('* Пароль минимум 4 символа!');
  await db.ref('users/' + myId + '/pass').set(p);
  document.getElementById('my-pass-inp').value = '';
  tp('* Пароль аккаунта сохранён!');
}

async function switchAccount() {
  let nid = document.getElementById('login-uid').value.replace('#', '').trim();
  let p = document.getElementById('login-pass').value.trim();
  if (!nid || !p) return tp('* Введи ID и пароль!');
  let snap = await db.ref('users/' + nid).once('value');
  let u = snap.val();
  if (!u) return tp('* Аккаунт не найден!');
  if (!u.pass || u.pass !== p) return tp('* Неверный пароль!');
  st.s('uid', nid);
  if (u.n) st.s('nk', u.n);
  if (u.av) st.s('av', u.av);
  location.reload();
}
const YT_WATCH = 'https://www.youtube.' + 'com/watch?v=';
const YT_IMG = 'https://i.ytimg.' + 'com/vi/';

const DEFAULT_CATALOG = [
  { title: '🌊 Lofi Hip Hop Radio — Чилл для фона', url: YT_WATCH + 'jfKfPfyJRdk', thumb: YT_IMG + 'jfKfPfyJRdk/mqdefault.jpg' },
  { title: '🌌 Земля из космоса 4K (МКС Прямой эфир)', url: YT_WATCH + 'xRPjKQtRXR8', thumb: YT_IMG + 'xRPjKQtRXR8/mqdefault.jpg' },
  { title: '🔥 Уютный камин 4K со звуком дров', url: YT_WATCH + 'L_LUpnjgPso', thumb: YT_IMG + 'L_LUpnjgPso/mqdefault.jpg' },
  { title: '🌧️ Дождь и ночной киберпанк-город', url: YT_WATCH + 'mPZkdNFkNps', thumb: YT_IMG + 'mPZkdNFkNps/mqdefault.jpg' }
];

let savedCatalog = {};
let activeCatTab = 'search';

function getYtThumb(url) {
  let p = parseVideoEmbed(url);
  if (p.type === 'yt' && p.id) return YT_IMG + p.id + '/mqdefault.jpg';
  return '';
}

function toggleCinCatalog() {
  let box = document.getElementById('cin-catalog-box');
  if (!box) return;
  if (box.style.display === 'flex') {
    box.style.display = 'none';
    return;
  }
  box.style.display = 'flex';
  if (db) {
    db.ref('cinema_catalog').off();
    db.ref('cinema_catalog').on('value', s => {
      savedCatalog = s.val() || {};
      if (activeCatTab === 'saved') renderSavedCatalog();
    });
  }
  switchCatTab(activeCatTab);
}

function switchCatTab(mode) {
  activeCatTab = mode;
  let sBar = document.getElementById('cin-search-bar');
  if (sBar) sBar.style.display = (mode === 'search') ? 'flex' : 'none';
  if (mode === 'saved') renderSavedCatalog();
  else {
    let grid = document.getElementById('cin-catalog-grid');
    if (grid && !grid.children.length) {
      grid.appendChild(el('p', { style: 'font-size:9px;grid-column:1/-1;margin:6px 0' }, '* Введи запрос для поиска на YouTube и нажми НАЙТИ.'));
    }
  }
}

function playFromCatalog(url, title) {
  if (cinOwner !== myId) return tp('* Только создатель зала может включать видео!');
  document.getElementById('cin-url').value = url;
  setCinemaVideo();
  document.getElementById('cin-catalog-box').style.display = 'none';
  tp('* Включено: ' + title);
}

function renderVideoCards(items, allowDelete) {
  let grid = document.getElementById('cin-catalog-grid');
  grid.innerHTML = '';
  if (!items.length) {
    grid.appendChild(el('p', { style: 'font-size:9px;grid-column:1/-1' }, '* Ничего не найдено. Попробуй другой запрос!'));
    return;
  }
  items.forEach(item => {
    let card = el('div', { className: 'cin-vid-card' });
    let thumbBox = el('div', { className: 'cin-vid-thumb' });
    let imgUrl = item.thumb || getYtThumb(item.url);
    if (imgUrl) {
      thumbBox.appendChild(el('img', { src: imgUrl, style: 'width:100%;height:100%;object-fit:cover' }));
    } else {
      thumbBox.innerText = '🎬';
    }
    let titleEl = el('div', { className: 'cin-vid-title' }, item.title);
    card.appendChild(thumbBox);
    card.appendChild(titleEl);
    card.onclick = () => playFromCatalog(item.url, item.title);

    if (allowDelete && item.key) {
      let del = el('button', { className: 'btn b-red', style: 'padding:6px 10px;font-size:8px;align-self:flex-end' }, 'УДАЛИТЬ');
      del.onclick = e => {
        e.stopPropagation();
        db.ref('cinema_catalog/' + item.key).remove();
      };
      card.appendChild(del);
    }
    grid.appendChild(card);
  });
}

function renderSavedCatalog() {
  let custom = Object.entries(savedCatalog).map(([k, v]) => ({
    key: k,
    title: v.title,
    url: v.url,
    thumb: v.thumb || getYtThumb(v.url)
  })).reverse();
  renderVideoCards([...custom, ...DEFAULT_CATALOG], true);
}

async function searchCinemaVideos() {
  let q = document.getElementById('cin-search-q').value.trim();
  let grid = document.getElementById('cin-catalog-grid');
  if (!q) return tp('* Введи название для поиска на YouTube!');
  grid.innerHTML = '';
  grid.appendChild(el('p', { style: 'font-size:9px;grid-column:1/-1' }, '⏳ Ищем на YouTube...'));

  const mirrors = [
    'https://inv.nadeko.' + 'net/api/v1/search?type=video&q=',
    'https://invidious.nerdvpn.' + 'de/api/v1/search?type=video&q=',
    'https://invidious.f5.' + 'si/api/v1/search?type=video&q=',
    'https://pipedapi.kavin.' + 'rocks/search?filter=videos&q='
  ];

  for (let i = 0; i < mirrors.length; i++) {
    try {
      let ctrl = new AbortController();
      let tid = setTimeout(() => ctrl.abort(), 5000);
      let res = await fetch(mirrors.at(i) + encodeURIComponent(q), { signal: ctrl.signal });
      clearTimeout(tid);
      if (!res.ok) continue;
      let data = await res.json();
      let raw = Array.isArray(data) ? data : (data.items || []);
      let list = raw.filter(v => v.videoId || (v.url && v.url.includes('v='))).slice(0, 16).map(v => {
        let vid = v.videoId || (v.url ? v.url.split('v=').at(1).split('&').at(0) : '');
        return {
          title: v.title || 'Видео YouTube',
          url: YT_WATCH + vid,
          thumb: YT_IMG + vid + '/mqdefault.jpg'
        };
      });
      if (list.length) {
        renderVideoCards(list, false);
        return;
      }
    } catch (e) {}
  }

  grid.innerHTML = '';
  let wrap = el('div', { style: 'grid-column:1/-1;display:flex;flex-direction:column;gap:8px;align-items:flex-start' });
  wrap.appendChild(el('span', { style: 'font-size:9px;color:#a31616' }, '* Зеркала поиска YouTube сейчас недоступны в вашей сети.'));
  let ytLink = el('a', {
    href: 'https://www.youtube.' + 'com/results?search_query=' + encodeURIComponent(q),
    target: '_blank',
    className: 'btn b-org',
    style: 'text-decoration:none;display:inline-block'
  }, '🔎 ОТКРЫТЬ ПОИСК YOUTUBE В НОВОЙ ВКЛАДКЕ');
  wrap.appendChild(ytLink);
  grid.appendChild(wrap);
}

async function saveToCatalog() {
  let url = document.getElementById('cin-url').value.trim();
  if (!url) return tp('* Сначала вставь ссылку на видео в поле!');
  let p = parseVideoEmbed(url);
  if (p.type !== 'yt') return tp('* В подборку можно сохранять только ссылки на YouTube-видео!');
  if (!db) return;
  let name = prompt('Как назвать это видео в подборке?', 'Видео YouTube');
  if (!name) return;
  await db.ref('cinema_catalog').push({
    title: name.trim(),
    url: YT_WATCH + p.id,
    thumb: YT_IMG + p.id + '/mqdefault.jpg',
    by: st.l('nk') || 'Путник',
    ts: Date.now()
  });
  tp('* Видео сохранено в общую подборку зала!');
}
