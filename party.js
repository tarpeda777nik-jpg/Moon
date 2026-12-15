let db = null, myId = st.l('uid') || '';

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
  db.ref('notifs/' + myId).on('value', s => renderNotifs(s.val() || {}));
}

function saveProfileNet() {
  if (!db || !myId) return;
  db.ref('users/' + myId).update({ n: st.l('nk') || 'Путник', id: myId, av: st.l('av') || '' });
}

function renderNotifs(data) {
  let list = Object.entries(data), b = document.getElementById('notif-badge');
  b.style.display = list.length ? 'inline-block' : 'none';
  b.innerText = list.length;
  let box = document.getElementById('notif-list');
  box.innerHTML = list.length ? '' : '<p style="font-size:9px;color:#9aa3bd">* Новых уведомлений нет.</p>';
  list.forEach(([k, v]) => {
    let d = document.createElement('div'); d.className = 'notif-item';
    d.innerHTML = '<span>🔔 ' + (v.text || v.nick || 'Новое уведомление') + '</span>' +
      '<button class="btn b-red" onclick="delNotif(\'' + k + '\')">✖</button>';
    box.appendChild(d);
  });
}

function delNotif(k) { db.ref('notifs/' + myId + '/' + k).remove(); }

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
