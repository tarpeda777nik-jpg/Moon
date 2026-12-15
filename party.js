let db = null, myId = st.l('uid') || '';
let friends = {}, onlineMap = {}, usersCache = {};
let cinRef = null, cinCode = null, cinSyncLock = false, curVidUrl = '';

function loadJs(u) {
  return new Promise(r => { let s = document.createElement('script'); s.src = u; s.onload = r; document.head.appendChild(s); });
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
  if (!q || q === myId) { box.innerHTML = '<span style="font-size:8px;color:#ff6b6b">* Введи чужой ID</span>'; return; }
  let snap = await db.ref('users/' + q).once('value');
  let u = snap.val();
  if (!u) { box.innerHTML = '<span style="font-size:8px;color:#ff6b6b">* Игрок не найден</span>'; return; }
  let avHtml = u.av ? '<img src="' + u.av + '">' : '🌙';
  box.innerHTML = '<div class="friend-item" style="margin-top:8px"><span style="display:flex;align-items:center;gap:8px"><span class="mini-av">' + avHtml + '</span>' + u.n + '</span><button class="btn b-grn" onclick="sendFriendReq(\'' + u.id + '\')">+ В ДРУЗЬЯ</button></div>';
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
  if (!arr.length) { box.innerHTML = '<p style="font-size:8px;color:#9aa3bd">* Добавь друга по ID выше.</p>'; return; }
  arr.forEach(f => {
    let u = usersCache[f.id] || f, on = !!onlineMap[f.id];
    let avHtml = u.av ? '<img src="' + u.av + '">' : '🌙';
    let d = document.createElement('div');
    d.className = 'friend-item';
    d.style.justifyContent = 'space-between';
    d.innerHTML =
      '<span style="display:flex;align-items:center;gap:8px"><span class="mini-av">' + avHtml + '</span><span class="dot ' + (on ? 'on' : '') + '"></span>' + u.n + '</span>' +
      '<button class="btn b-grn" onclick="inviteFriendToCinema(\'' + f.id + '\')">🎬 В КИНО</button>';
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
    box.innerHTML = '<span style="font-size:8px;color:#9aa3bd">* У тебя пока нет друзей. Добавь их во вкладке ДРУЗЬЯ!</span>';
  }
  arr.forEach(f => {
    let u = usersCache[f.id] || f;
    let b = document.createElement('button');
    b.className = 'btn b-grn';
    b.innerText = '+ ' + u.n;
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
  box.innerHTML = list.length ? '' : '<p style="font-size:9px;color:#9aa3bd">* Новых уведомлений нет.</p>';
  list.forEach(([k, v]) => {
    let d = document.createElement('div'); d.className = 'notif-item';
    if (v.type === 'friend') {
      d.innerHTML = '<span>☺ Игрок <b>' + v.nick + '</b> хочет добавить вас в друзья!</span>' +
        '<div><button class="btn b-grn" onclick="acceptFriend(\'' + k + '\',\'' + v.from + '\',\'' + v.nick + '\')">✔ ПРИНЯТЬ</button>' +
        '<button class="btn b-red" onclick="delNotif(\'' + k + '\')">✖</button></div>';
    } else if (v.type === 'cinema') {
      d.innerHTML = '<span>🎬 <b>' + v.nick + '</b> зовёт в кинозал <b>#' + v.room + '</b>!</span>' +
        '<div><button class="btn b-grn" onclick="acceptCinema(\'' + k + '\',\'' + v.room + '\')">✔ ВОЙТИ</button>' +
        '<button class="btn b-red" onclick="delNotif(\'' + k + '\')">✖</button></div>';
    } else {
      d.innerHTML = '<span>🔔 ' + (v.text || v.nick || 'Новое уведомление') + '</span>' +
        '<button class="btn b-red" onclick="delNotif(\'' + k + '\')">✖</button>';
    }
    box.appendChild(d);
  });
}

function delNotif(k) { db.ref('notifs/' + myId + '/' + k).remove(); }

let cinOwner = null;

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

let ytPlayer = null;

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
    box.innerHTML = '<span style="font-size:8px;color:#9aa3bd">В ЗАЛЕ:</span>';
    Object.entries(ms).forEach(([id, m]) => {
      let u = usersCache[id] || m;
      let avHtml = u.av ? '<img src="' + u.av + '">' : '🌙';
      let crown = (id === cinOwner) ? ' 👑' : '';
      let tag = document.createElement('span');
      tag.style.cssText = 'display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,0.07);padding:4px 8px;border-radius:8px;font-size:9px';
      tag.innerHTML = '<span class="mini-av">' + avHtml + '</span>' + u.n + crown;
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
      let d = document.createElement('div');
      d.className = 'cin-msg';
      d.innerHTML = '<b style="color:var(--ac)">' + m.n + ':</b> ' + m.t;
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
  document.getElementById('cin-screen').innerHTML = '<p style="font-size:9px;color:#9aa3bd;margin:auto">* Вставь ссылку на видео сверху, чтобы начать просмотр.</p>';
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
  let yt = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/);
  if (yt) return { type: 'yt', id: yt[1] };

  let vk = url.match(/vk(?:video)?\.(?:com|ru)\/video(-?\d+)_(\d+)/);
  if (vk) return { type: 'iframe', src: 'https://vk.' + 'com/video_ext.php?oid=' + vk[1] + '&id=' + vk[2] + '&autoplay=1' };

  let rt = url.match(/rutube\.ru\/video\/([a-zA-Z0-9]+)/);
  if (rt) return { type: 'iframe', src: 'https://rutube.' + 'ru/play/embed/' + rt[1] };

  return { type: 'video', src: url };
}

function renderCinemaPlayer(url) {
  let box = document.getElementById('cin-screen');
  let p = parseVideoEmbed(url);
  let isOwner = (cinOwner === myId);
  if (ytPlayer && ytPlayer.destroy) { try { ytPlayer.destroy(); } catch (e) {} ytPlayer = null; }

  let bottomBar = !isOwner ? (
    '<div style="display:flex;align-items:center;justify-content:space-between;padding:6px 10px;background:#0d101b;font-size:9px;width:100%">' +
      '<span>👑 Управляет создатель зала</span>' +
      '<div style="display:flex;align-items:center;gap:8px">' +
        (p.type === 'video' ? '<span>🔊 <input type="range" min="0" max="1" step="0.05" value="1" style="width:80px" oninput="document.getElementById(\'cin-vid\').volume=this.value"></span>' : '') +
        (p.type === 'yt' ? '<span>🔊 <input type="range" min="0" max="100" value="100" style="width:80px" oninput="if(ytPlayer)ytPlayer.setVolume(this.value)"></span>' : '') +
        '<button class="btn" onclick="document.getElementById(\'cin-screen\').requestFullscreen()">⛶</button>' +
      '</div>' +
    '</div>'
  ) : '';

  if (p.type === 'yt') {
    box.innerHTML =
      '<div style="width:100%;display:flex;flex-direction:column;position:relative">' +
        '<div style="position:relative;width:100%;height:360px">' +
          '<div id="yt-box" style="width:100%;height:100%"></div>' +
          (!isOwner ? '<div style="position:absolute;inset:0;z-index:5;cursor:not-allowed"></div>' : '') +
        '</div>' + bottomBar +
      '</div>';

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
  } else if (p.type === 'iframe') {
    box.innerHTML =
      '<div style="width:100%;display:flex;flex-direction:column;position:relative">' +
        '<div style="position:relative;width:100%;height:360px">' +
          '<iframe src="' + p.src + '" allow="autoplay; fullscreen; encrypted-media" allowfullscreen></iframe>' +
          (!isOwner ? '<div style="position:absolute;inset:0;z-index:5;cursor:not-allowed"></div>' : '') +
        '</div>' + bottomBar +
      '</div>';
  } else {
    box.innerHTML =
      '<div style="width:100%;display:flex;flex-direction:column">' +
        '<video id="cin-vid" src="' + p.src + '" ' + (isOwner ? 'controls' : '') + ' autoplay playsinline></video>' +
        bottomBar +
      '</div>';
    let v = document.getElementById('cin-vid');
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
}
          '<span>👑 Управляет создатель зала</span>' +
          '<div style="display:flex;align-items:center;gap:8px">' +
            '<span>🔊 <input type="range" min="0" max="1" step="0.05" value="1" style="width:90px" oninput="document.getElementById(\'cin-vid\').volume=this.value"></span>' +
            '<button class="btn" onclick="document.getElementById(\'cin-vid\').requestFullscreen()">⛶</button>' +
          '</div>' +
        '</div>' : '') +
      '</div>';
    let v = document.getElementById('cin-vid');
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
