const PARTY_MAX = 5;
let gpRef = null, gpCode = null, gpOwner = null;

function gpCreate() {
  if (gpRef) return tp('* Ты уже в пати!');
  let code = Math.random().toString(36).substring(2, 6).toUpperCase();
  db.ref('parties/' + code + '/owner').set(myId);
  gpOpen(code);
}

function gpJoinByCode() {
  let code = document.getElementById('gp-code-inp').value.replace('#', '').trim().toUpperCase();
  if (!code) return tp('* Введи код пати!');
  gpOpen(code);
}

async function gpOpen(code) {
  if (gpRef) await gpLeave(true);
  let snap = await db.ref('parties/' + code + '/members').once('value');
  let ms = snap.val() || {};
  if (!ms[myId] && Object.keys(ms).length >= PARTY_MAX) return tp('* Пати заполнено (максимум ' + PARTY_MAX + ')!');

  gpCode = code;
  gpOwner = null;
  document.getElementById('gp-lobby').style.display = 'none';
  document.getElementById('gp-room').style.display = 'block';
  document.getElementById('gp-room-id').innerText = '#' + code;

  gpRef = db.ref('parties/' + code);
  let me = gpRef.child('members/' + myId);
  me.set({ id: myId, n: st.l('nk') || 'Путник' });
  me.onDisconnect().remove();

  gpRef.child('owner').on('value', s => {
    gpOwner = s.val();
    if (!gpOwner) { gpRef.child('owner').set(myId); gpOwner = myId; }
  });

  gpRef.child('members').on('value', s => {
    let list = s.val() || {};
    let box = document.getElementById('gp-members');
    box.innerHTML = '';
    box.appendChild(el('span', { style: 'font-size:8px;color:#9aa3bd' }, 'В ПАТИ (' + Object.keys(list).length + '/' + PARTY_MAX + '):'));
    Object.entries(list).forEach(([id, m]) => {
      let u = usersCache[id] || m;
      let tag = el('span', { style: 'display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,0.07);padding:4px 8px;border-radius:8px;font-size:9px' });
      let av = el('span', { className: 'mini-av' });
      if (u.av) av.appendChild(el('img', { src: u.av })); else av.innerText = '🌙';
      tag.appendChild(av);
      tag.appendChild(document.createTextNode(u.n + (id === gpOwner ? ' 👑' : '')));
      box.appendChild(tag);
    });
  });
}

async function gpLeave(silent) {
  if (gpRef) {
    gpRef.child('members/' + myId).remove();
    gpRef.child('members').off();
    gpRef.child('owner').off();
    gpRef = null;
  }
  gpCode = null;
  gpOwner = null;
  document.getElementById('gp-invite-box').style.display = 'none';
  document.getElementById('gp-room').style.display = 'none';
  document.getElementById('gp-lobby').style.display = 'flex';
  if (!silent) tp('* Ты вышел из пати.');
}

function gpToggleInvite() {
  let box = document.getElementById('gp-invite-box');
  if (box.style.display === 'flex') { box.style.display = 'none'; return; }
  box.innerHTML = '';
  let arr = Object.values(friends);
  if (!arr.length) box.appendChild(el('span', { style: 'font-size:8px;color:#9aa3bd' }, '* Сначала добавь друзей во вкладке ДРУЗЬЯ!'));
  arr.forEach(f => {
    let u = usersCache[f.id] || f;
    let b = el('button', { className: 'btn b-grn' }, '+ ' + u.n);
    b.onclick = () => { gpInvite(f.id); box.style.display = 'none'; };
    box.appendChild(b);
  });
  box.style.display = 'flex';
}

function gpInvite(fid) {
  if (!gpRef) return;
  db.ref('parties/' + gpCode + '/members').once('value').then(s => {
    let cnt = Object.keys(s.val() || {}).length;
    if (cnt >= PARTY_MAX) return tp('* Пати уже заполнено (максимум ' + PARTY_MAX + ')!');
    db.ref('notifs/' + fid + '/gp_' + myId).set({
      type: 'party',
      nick: st.l('nk') || 'Путник',
      room: gpCode
    });
    let u = usersCache[fid] || { n: '#' + fid };
    tp('* Приглашение в пати отправлено: ' + u.n);
  });
}

function gpAccept(k, code) {
  delNotif(k);
  tab('game', '* Подключаемся к пати...');
  gpOpen(code);
}
