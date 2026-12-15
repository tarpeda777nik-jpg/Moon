let db = null, myId = st.l('uid') || '', curRoom = null, dmWith = null, dmRef = null, pendInv = null;
let locStr = null, peers = {}, rRef = null, muted = false;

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
  let r = db.ref('online/' + myId);
  r.set({ n: st.l('nk') || 'Путник', id: myId });
  r.onDisconnect().remove();

  db.ref('online').on('value', s => {
    let b = document.getElementById('online-users'); b.innerHTML = '';
    Object.values(s.val() || {}).forEach(u => {
      let d = document.createElement('div'); d.className = 'm-card';
      let left = document.createElement('span');
      left.innerText = '● ' + u.n + ' (#' + u.id + ')' + (u.id === myId ? ' [Ты]' : '');
      d.appendChild(left);
      if (u.id !== myId) {
        let btns = document.createElement('span');
        let cBtn = document.createElement('button'); cBtn.className = 'btn'; cBtn.innerText = '💬 ЧАТ';
        cBtn.onclick = () => openDm(u.id, u.n);
        btns.appendChild(cBtn);
        if (curRoom) {
          let iBtn = document.createElement('button'); iBtn.className = 'btn b-grn'; iBtn.innerText = '📩 ЗВАТЬ';
          iBtn.onclick = () => { db.ref('invites/' + u.id).set({ from: st.l('nk') || 'Путник', room: curRoom }); tp('* Приглашение отправлено: ' + u.n); };
          btns.appendChild(iBtn);
        }
        d.appendChild(btns);
      }
      b.appendChild(d);
    });
  });

  db.ref('rooms').on('value', s => {
    let b = document.getElementById('rooms-list'); b.innerHTML = '';
    Object.entries(s.val() || {}).forEach(([rk, rv]) => {
      let cnt = rv.m ? Object.keys(rv.m).length : 0; if (!cnt) return;
      let d = document.createElement('div'); d.className = 'room-card';
      d.innerHTML = '<span>🔊 ' + rk + ' (' + cnt + ')</span>';
      let jBtn = document.createElement('button'); jBtn.className = 'btn b-grn'; jBtn.innerText = 'ВОЙТИ';
      jBtn.onclick = () => joinRoom(rk);
      d.appendChild(jBtn); b.appendChild(d);
    });
  });

  db.ref('invites/' + myId).on('value', s => {
    let v = s.val(); if (!v) return; pendInv = v;
    document.getElementById('inv-text').innerText = '* Игрок ' + v.from + ' приглашает вас в пати «' + v.room + '»!';
    document.getElementById('invite-toast').style.display = 'block';
  });
}

function acceptInv() { if (!pendInv) return; let rm = pendInv.room; declineInv(); tab('party', '* Входим в пати...'); joinRoom(rm); }
function declineInv() { pendInv = null; document.getElementById('invite-toast').style.display = 'none'; if (db) db.ref('invites/' + myId).remove(); }

function openDm(uid, nick) {
  dmWith = uid; document.getElementById('dm-panel').style.display = 'block';
  document.getElementById('dm-title').innerText = '💬 ЧАТ: ' + nick + ' (#' + uid + ')';
  if (dmRef) dmRef.off();
  let key = [myId, uid].sort().join('_');
  dmRef = db.ref('chats/' + key);
  dmRef.limitToLast(30).on('value', s => {
    let box = document.getElementById('dm-box'); box.innerHTML = '';
    Object.values(s.val() || {}).forEach(m => {
      let d = document.createElement('div'); d.className = 'msg ' + (m.f === myId ? 'msg-me' : 'msg-ot');
      d.innerText = m.n + ': ' + m.t; box.appendChild(d);
    });
    box.scrollTop = box.scrollHeight;
  });
}
function closeDm() { if (dmRef) dmRef.off(); dmWith = null; document.getElementById('dm-panel').style.display = 'none'; }
function sendDm() {
  let inp = document.getElementById('dm-inp'), t = inp.value.trim();
  if (!t || !dmRef) return; inp.value = '';
  dmRef.push({ f: myId, n: st.l('nk') || 'Путник', t });
}

function createParty() { let n = document.getElementById('room-name').value.trim() || ('Пати #' + (myId || '001')); joinRoom(n); }
async function joinRoom(rm) {
  if (curRoom) leaveVoice();
  try { locStr = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { locStr = null; tp('* Вход без микрофона (проверь доступ к звуку).'); }
  curRoom = rm;
  document.getElementById('lobby-setup').style.display = 'none';
  document.getElementById('active-room').style.display = 'block';
  document.getElementById('cur-room-title').innerText = '🔊 ПАТИ: ' + rm;
  document.getElementById('b-mute').style.display = locStr ? 'inline-block' : 'none';
  tp('* Вы в пати «' + rm + '». Теперь можно звать друзей слева!');
  rRef = db.ref('rooms/' + rm); let me = rRef.child('m/' + myId);
  me.set({ n: st.l('nk') || 'Путник', id: myId }); me.onDisconnect().remove();
  rRef.child('s/' + myId).onDisconnect().remove();
  rRef.child('m').on('value', s => {
    let ms = s.val() || {}, b = document.getElementById('voice-members'); b.innerHTML = '';
    Object.entries(ms).forEach(([id, m]) => {
      let d = document.createElement('div'); d.className = 'm-card';
      d.innerText = '🎙 ' + m.n + ' (#' + m.id + ')'; b.appendChild(d);
      if (id !== myId && !peers[id] && myId > id && locStr) callP(id);
    });
    Object.keys(peers).forEach(id => {
      if (!ms[id]) { peers[id].close(); delete peers[id]; let a = document.getElementById('a_' + id); if (a) a.remove(); }
    });
  });
  rRef.child('s/' + myId).on('child_added', async s => {
    let m = s.val(), f = m.f; s.ref.remove();
    if (!peers[f]) mkP(f);
    let pc = peers[f];
    if (m.sdp) {
      await pc.setRemoteDescription(new RTCSessionDescription(m.sdp));
      if (m.sdp.type === 'offer' && locStr) {
        await pc.setLocalDescription(await pc.createAnswer());
        rRef.child('s/' + f).push({ f: myId, sdp: pc.localDescription.toJSON() });
      }
    } else if (m.ice) await pc.addIceCandidate(new RTCIceCandidate(m.ice));
  });
}
function mkP(id) {
  let pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.' + 'com:19302' }] });
  peers[id] = pc;
  if (locStr) locStr.getTracks().forEach(t => pc.addTrack(t, locStr));
  pc.onicecandidate = e => { if (e.candidate) rRef.child('s/' + id).push({ f: myId, ice: e.candidate.toJSON() }); };
  pc.ontrack = e => {
    let a = document.getElementById('a_' + id);
    if (!a) { a = document.createElement('audio'); a.id = 'a_' + id; a.autoplay = true; document.getElementById('rem-aud').appendChild(a); }
    a.srcObject = e.streams[0];
  };
  return pc;
}
async function callP(id) { let pc = mkP(id); await pc.setLocalDescription(await pc.createOffer()); rRef.child('s/' + id).push({ f: myId, sdp: pc.localDescription.toJSON() }); }
function toggleMute() { if (!locStr) return; muted = !muted; locStr.getAudioTracks().forEach(t => t.enabled = !muted); document.getElementById('b-mute').innerText = muted ? '🔇 МИКР: ВЫКЛ' : '🎙 МИКР: ВКЛ'; }
function leaveVoice() {
  if (rRef) { rRef.child('m/' + myId).remove(); rRef.child('s/' + myId).off(); rRef.child('m').off(); rRef = null; }
  Object.values(peers).forEach(p => p.close()); peers = {};
  if (locStr) { locStr.getTracks().forEach(t => t.stop()); locStr = null; }
  curRoom = null; document.getElementById('voice-members').innerHTML = ''; document.getElementById('rem-aud').innerHTML = '';
  document.getElementById('active-room').style.display = 'none'; document.getElementById('lobby-setup').style.display = 'block';
  tp('* Вы вышли из пати.');
}
