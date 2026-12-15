let db = null, myId = st.l('uid') || '', curRoom = null, dmWith = null, dmRef = null;
let locStr = null, peers = {}, rRef = null, muted = false, friends = {}, onlineMap = {}, usersCache = {};
let ringAud = new Audio('call.mp3'), ringTimer = null, ringCount = 0, activeCall = null;
let gainNodes = {}, peerVols = {};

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
  db.ref('calls/' + myId).on('value', s => {
    let c = s.val();
    if (c && !activeCall) startRinging(c);
    if (!c && activeCall) stopRinging();
  });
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
  let avHtml = u.av ? `<img src="${u.av}">` : '🌙';
  box.innerHTML = `<div class="friend-item" style="margin-top:8px"><span style="display:flex;align-items:center;gap:8px"><span class="mini-av">${avHtml}</span>${u.n}</span><button class="btn b-grn" onclick="sendFriendReq('${u.id}')">+ В ДРУЗЬЯ</button></div>`;
}

function sendFriendReq(toId) {
  db.ref('notifs/' + toId + '/fr_' + myId).set({ type: 'friend', from: myId, nick: st.l('nk') || 'Путник' });
  tp('* Запрос отправлен!');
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
      d.innerHTML = `<span>☺ Игрок <b>${v.nick}</b> хочет добавить вас в друзья!</span>
      <div><button class="btn b-grn" onclick="acceptFriend('${k}','${v.from}','${v.nick}')">✔ ПРИНЯТЬ</button>
      <button class="btn b-red" onclick="delNotif('${k}')">✖</button></div>`;
    } else if (v.type === 'party') {
      d.innerHTML = `<span>🔊 <b>${v.nick}</b> приглашает в закрытое пати!</span>
      <div><button class="btn b-grn" onclick="acceptParty('${k}','${v.room}')">✔ ВОЙТИ</button>
      <button class="btn b-red" onclick="delNotif('${k}')">✖</button></div>`;
    }
    box.appendChild(d);
  });
}

function delNotif(k) { db.ref('notifs/' + myId + '/' + k).remove(); }

async function acceptFriend(k, fid, fnick) {
  await db.ref('friends/' + myId + '/' + fid).set({ id: fid, n: fnick });
  await db.ref('friends/' + fid + '/' + myId).set({ id: myId, n: st.l('nk') || 'Путник' });
  delNotif(k); tp('* Теперь вы друзья!');
}

function acceptParty(k, rm) { delNotif(k); tab('friends', '* Подключаемся к пати...'); joinRoom(rm); }
function renderFriends() {
  let box = document.getElementById('friends-list'); box.innerHTML = '';
  let arr = Object.values(friends);
  if (!arr.length) { box.innerHTML = '<p style="font-size:8px;color:#9aa3bd">* Добавь друга по ID выше.</p>'; return; }
  arr.forEach(f => {
    let u = usersCache[f.id] || f, on = !!onlineMap[f.id];
    let avHtml = u.av ? `<img src="${u.av}">` : '🌙';
    let d = document.createElement('div');
    d.className = 'friend-item' + (dmWith === f.id ? ' active' : '');
    d.innerHTML = `<span style="display:flex;align-items:center;gap:8px"><span class="mini-av">${avHtml}</span><span class="dot ${on ? 'on' : ''}"></span>${u.n}</span>`;
    d.onclick = () => openChat(f.id, u.n);
    box.appendChild(d);
  });
}

function openChat(fid, fnick) {
  dmWith = fid; renderFriends();
  document.getElementById('empty-chat').style.display = 'none';
  document.getElementById('active-chat').style.display = 'flex';
  let u = usersCache[fid] || { n: fnick };
  document.getElementById('chat-peer-name').innerText = u.n;
  if (dmRef) dmRef.off();
  let key = [myId, fid].sort().join('_');
  dmRef = db.ref('chats/' + key);
  dmRef.limitToLast(40).on('value', s => {
    let box = document.getElementById('chat-box'); box.innerHTML = '';
    Object.values(s.val() || {}).forEach(m => {
      let d = document.createElement('div'); d.className = 'msg ' + (m.f === myId ? 'msg-me' : 'msg-ot');
      d.innerText = m.n + ': ' + m.t; box.appendChild(d);
    });
    box.scrollTop = box.scrollHeight;
  });
}

function sendChat() {
  let inp = document.getElementById('chat-inp'), t = inp.value.trim();
  if (!t || !dmRef) return; inp.value = '';
  dmRef.push({ f: myId, n: st.l('nk') || 'Путник', t });
}

  if (!dmWith) return;
  let rm = curRoom || ('priv_' + myId + '_' + Math.random().toString(36).slice(2, 6));
  if (!curRoom) await joinRoom(rm);
  db.ref('calls/' + dmWith).set({ from: myId, nick: st.l('nk') || 'Путник', room: rm });
  tp('* Звоним другу...');
}

function toggleInviteDrawer() {
  let dr = document.getElementById('invite-drawer');
  if (dr.style.display === 'flex') { dr.style.display = 'none'; return; }
  dr.innerHTML = '';
  let arr = Object.values(friends);
  if (!arr.length) { dr.innerHTML = '<span style="font-size:8px;color:#9aa3bd">* У тебя пока нет других друзей.</span>'; }
  arr.forEach(f => {
    let u = usersCache[f.id] || f;
    let b = document.createElement('button'); b.className = 'btn b-grn';
    b.innerText = '+ ' + u.n;
    b.onclick = () => {
      db.ref('notifs/' + f.id + '/pt_' + myId).set({ type: 'party', nick: st.l('nk') || 'Путник', room: curRoom });
      tp('* Приглашение отправлено: ' + u.n);
    };
    dr.appendChild(b);
  });
  dr.style.display = 'flex';
}

function startRinging(c) {
  activeCall = c; ringCount = 0;
  document.getElementById('ring-text').innerText = '📞 Входящий звонок от ' + c.nick + '!';
  document.getElementById('ring-toast').style.display = 'block';
  const playOnce = () => {
    if (!activeCall) return;
    if (ringCount >= 4) { declineCall(); return; }
    ringCount++; ringAud.currentTime = 0; ringAud.play().catch(() => {});
    ringAud.onended = () => { if (activeCall) ringTimer = setTimeout(playOnce, 5000); };
  };
  playOnce();
}

function stopRinging() {
  clearTimeout(ringTimer); ringAud.pause(); ringAud.currentTime = 0;
  activeCall = null; document.getElementById('ring-toast').style.display = 'none';
}

function answerCall() {
  if (!activeCall) return; let rm = activeCall.room;
  db.ref('calls/' + myId).remove(); stopRinging(); joinRoom(rm);
}

function declineCall() { db.ref('calls/' + myId).remove(); stopRinging(); }

async function joinRoom(rm) {
  if (curRoom) leaveVoice();
  try { 
    locStr = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); 
  } catch (e) { 
    locStr = null; 
    tp('* Нет доступа к микрофону!');
  }
  curRoom = rm;
  document.getElementById('cloud-stage').style.display = 'flex';
  document.getElementById('b-mute').style.display = locStr ? 'inline-block' : 'none';
  rRef = db.ref('priv_rooms/' + rm);
  let me = rRef.child('m/' + myId);
  await me.set({ n: st.l('nk') || 'Путник', id: myId });
  me.onDisconnect().remove();
  rRef.child('s/' + myId).onDisconnect().remove();

  rRef.child('s/' + myId).on('child_added', async s => {
    let m = s.val(), f = m.f; s.ref.remove();
    if (!peers[f]) mkP(f);
    let pc = peers[f];
    try {
      if (m.sdp) {
        await pc.setRemoteDescription(new RTCSessionDescription(m.sdp));
        if (m.sdp.type === 'offer') {
          await pc.setLocalDescription(await pc.createAnswer());
          rRef.child('s/' + f).push({ f: myId, sdp: pc.localDescription.toJSON() });
        }
      } else if (m.ice) {
        await pc.addIceCandidate(new RTCIceCandidate(m.ice));
      }
    } catch (err) { console.error('WebRTC err:', err); }
  });

  rRef.child('m').on('value', s => {
    let ms = s.val() || {}, box = document.getElementById('cloud-members'); box.innerHTML = '';
    Object.entries(ms).forEach(([id, m]) => {
      let u = usersCache[id] || m, avHtml = u.av ? `<img src="${u.av}">` : '🌙';
      let card = document.createElement('div'); card.className = 'cloud-user';
      let volHtml = id === myId ? '<span style="font-size:8px;color:#50fa7b">🎙 ЭТО ТЫ</span>' :
        `<div class="vol-wrap"><span>ГРОМКОСТЬ: <b id="vtxt_${id}">${peerVols[id] ?? 100}%</b></span>
        <input type="range" class="vol-slider" min="0" max="200" value="${peerVols[id] ?? 100}" oninput="setPeerVol('${id}',this.value)"></div>`;
      card.innerHTML = `<div class="cloud-av">${avHtml}</div><div class="cloud-nick">${u.n}</div>${volHtml}`;
      box.appendChild(card);
      if (id !== myId && !peers[id] && myId > id) callP(id);
    });
    Object.keys(peers).forEach(id => {
      if (!ms[id]) { peers[id].close(); delete peers[id]; delete gainNodes[id]; }
    });
  });
}

function setPeerVol(id, val) {
  peerVols[id] = val;
  let txt = document.getElementById('vtxt_' + id); if (txt) txt.innerText = val + '%';
  (gainNodes[id] || []).forEach(g => g.gain.value = val / 100);
}

function mkP(id) {
  let pc = new RTCPeerConnection({
    iceServers: [
      { urls: 'stun:stun.l.google.' + 'com:19302' },
      { urls: 'stun:stun1.l.google.' + 'com:19302' },
      {
        urls: 'turn:openrelay.metered.' + 'ca:80',
        username: 'openrelayproject',
        credential: 'openrelayproject'
      },
      {
        urls: 'turn:openrelay.metered.' + 'ca:443',
        username: 'openrelayproject',
        credential: 'openrelayproject'
      }
    ]
  });
  peers[id] = pc; gainNodes[id] = [];
  if (locStr) locStr.getTracks().forEach(t => pc.addTrack(t, locStr));
  if (window.padStream) window.padStream.getTracks().forEach(t => pc.addTrack(t, window.padStream));
  pc.onicecandidate = e => { if (e.candidate) rRef.child('s/' + id).push({ f: myId, ice: e.candidate.toJSON() }); };
  pc.ontrack = e => {
    window.ctx = window.ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (window.ctx.state === 'suspended') window.ctx.resume();
    let src = window.ctx.createMediaStreamSource(e.streams[0]);
    let gn = window.ctx.createGain();
    gn.gain.value = (peerVols[id] ?? 100) / 100;
    src.connect(gn); gn.connect(window.ctx.destination);
    gainNodes[id].push(gn);
    let a = new Audio(); a.srcObject = e.streams[0]; a.muted = true; a.play().catch(() => {});
  };
  return pc;
}

function mkP(id) {
  let pc = new RTCPeerConnection({
    iceServers: [
      { urls: 'stun:stun.l.google.' + 'com:19302' },
      { urls: 'stun:stun.relay.metered.' + 'ca:80' },
      {
        urls: 'turn:global.relay.metered.' + 'ca:80',
        username: 'e8dd65b92f62d3e365b807c9',
        credential: '3k8+A0+8m9yH4W2W'
      },
      {
        urls: 'turn:global.relay.metered.' + 'ca:443',
        username: 'e8dd65b92f62d3e365b807c9',
        credential: '3k8+A0+8m9yH4W2W'
      },
      {
        urls: 'turns:global.relay.metered.' + 'ca:443?transport=tcp',
        username: 'e8dd65b92f62d3e365b807c9',
        credential: '3k8+A0+8m9yH4W2W'
      }
    ]
  });
  peers[id] = pc; gainNodes[id] = [];
  if (locStr) locStr.getTracks().forEach(t => pc.addTrack(t, locStr));
  if (window.padStream) window.padStream.getTracks().forEach(t => pc.addTrack(t, window.padStream));
  pc.onicecandidate = e => { if (e.candidate) rRef.child('s/' + id).push({ f: myId, ice: e.candidate.toJSON() }); };
  pc.ontrack = e => {
    if (ctx.state === 'suspended') ctx.resume();
    let src = ctx.createMediaStreamSource(e.streams[0]);
    let gn = ctx.createGain();
    gn.gain.value = (peerVols[id] ?? 100) / 100;
    src.connect(gn); gn.connect(ctx.destination);
    gainNodes[id].push(gn);
    let a = new Audio(); a.srcObject = e.streams[0]; a.muted = true; a.play().catch(() => {});
  };
  return pc;
}

async function callP(id) {
  let pc = mkP(id);
  await pc.setLocalDescription(await pc.createOffer());
  rRef.child('s/' + id).push({ f: myId, sdp: pc.localDescription.toJSON() });
}

function toggleMute() {
  if (!locStr) return; muted = !muted;
  locStr.getAudioTracks().forEach(t => t.enabled = !muted);
  document.getElementById('b-mute').innerText = muted ? '🔇 МИКР: ВЫКЛ' : '🎙 МИКР: ВКЛ';
}

function leaveVoice() {
  if (dmWith) db.ref('calls/' + dmWith).remove();
  if (rRef) { rRef.child('m/' + myId).remove(); rRef.child('s/' + myId).off(); rRef.child('m').off(); rRef = null; }
  Object.values(peers).forEach(p => p.close()); peers = {}; gainNodes = {};
  if (locStr) { locStr.getTracks().forEach(t => t.stop()); locStr = null; }
  curRoom = null; document.getElementById('cloud-members').innerHTML = '';
  document.getElementById('cloud-stage').style.display = 'none';
  document.getElementById('invite-drawer').style.display = 'none';
  tp('* Звонок завершён.');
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


