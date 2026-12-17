const PARTY_MAX = 5;
let gpCode = null;

function gpCreate(bots) {
  if (ME.ref || ME.local) return tp('* Ты уже в пати!');
  let code = Math.random().toString(36).substring(2, 6).toUpperCase();
  gpOpen(code, null, { bots: !!bots, isNew: true, local: !!bots });
}

function gpJoinByCode() {
  let code = document.getElementById('gp-code-inp').value.replace('#', '').trim().toUpperCase();
  if (!code) return tp('* Введи код пати!');
  gpOpen(code);
}

async function gpOpen(code, cats, opts) {
  if (ME.ref || ME.local) await meLeave(true);
  meDetach();
  if (opts && opts.local) {
    gpCode = code;
    document.getElementById('gp-lobby').style.display = 'none';
    document.getElementById('gp-room').style.display = 'block';
    return meRoomOpen(code, cats, opts);
  }
  let snap = await db.ref('meRooms/' + code + '/members').once('value');
  let ms = snap.val() || {};
  if (!ms[myId] && Object.keys(ms).length >= PARTY_MAX) return tp('* Пати заполнено (максимум ' + PARTY_MAX + ')!');

  gpCode = code;
  document.getElementById('gp-lobby').style.display = 'none';
  document.getElementById('gp-room').style.display = 'block';

  if (typeof meRoomOpen === 'function') {
    meRoomOpen(code, cats, opts);
  }
}

async function gpLeave(silent) {
  if (typeof meLeave === 'function') meLeave(true);
  gpCode = null;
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
  if (!gpCode) return;
  db.ref('meRooms/' + gpCode + '/members').once('value').then(s => {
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
