const PARTY_MAX = 5;
let gpCode = null;

function gpCreate(bots) {
  if (ME.ref || ME.local) return tp('* Ты уже в пати!');
  let code = Math.random().toString(36).substring(2, 6).toUpperCase();
  if (bots) return gpOpen(code, null, { bots: true, isNew: true, local: true });
  gpOpen(code, null, { bots: false, isNew: true });
}

function gpJoinByCode() {
  let code = document.getElementById('gp-code-inp').value.replace('#', '').trim().toUpperCase();
  if (!code) return tp('* Введи код пати!');
  gpOpen(code);
}

function gpInviteUrl(code) {
  return location.origin + location.pathname + '?room=' + encodeURIComponent(code);
}

function gpCopyInvite() {
  if (!gpCode) return tp('* Сначала создай или войди в пати!');
  const url = gpInviteUrl(gpCode);
  const done = () => tp('* Ссылка-приглашение скопирована!');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(done, () => { gpFallbackCopy(url); done(); });
  } else {
    gpFallbackCopy(url);
    done();
  }
}

function gpFallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  ta.remove();
}

function gpFirebaseError(err) {
  const msg = String((err && (err.code || err.message)) || err);
  if (/PERMISSION_DENIED|permission_denied/i.test(msg)) {
    gpWarn('Нет доступа к базе Firebase — проверь Rules в консоли Firebase');
    return true;
  }
  return false;
}

function gpWarn(text) {
  let box = document.getElementById('fb-warn');
  if (!box) {
    box = el('div', { id: 'fb-warn', style: 'position:fixed;top:20px;left:50%;transform:translateX(-50%);z-index:9999;max-width:90vw;padding:14px 18px;border-radius:14px;background:rgba(40,10,10,0.95);border:2px solid #ff5555;color:#ffb3b3;font-size:10px;box-shadow:0 8px 30px rgba(0,0,0,0.5);cursor:pointer' });
    box.onclick = () => box.remove();
    document.body.appendChild(box);
  }
  box.innerText = '⚠ ' + text;
  clearTimeout(window.gpWarnTimer);
  window.gpWarnTimer = setTimeout(() => { if (box) box.remove(); }, 6000);
}

function gpAutoJoinFromUrl() {
  const room = new URLSearchParams(location.search).get('room');
  if (!room) return;
  const code = room.replace('#', '').trim().toUpperCase();
  if (!code) return;
  history.replaceState(null, '', location.pathname);
  tab('game', '* Подключаемся к пати ' + code + '...');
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
  let ms = {};
  try {
    let snap = await db.ref('meRooms/' + code + '/members').once('value');
    ms = snap.val() || {};
  } catch (err) {
    if (!gpFirebaseError(err)) tp('* Не удалось подключиться к пати.');
    return;
  }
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
    }).catch(err => gpFirebaseError(err));
    let u = usersCache[fid] || { n: '#' + fid };
    tp('* Приглашение в пати отправлено: ' + u.n);
  }).catch(err => { if (!gpFirebaseError(err)) tp('* Не удалось отправить приглашение.'); });
}

function gpAccept(k, code) {
  delNotif(k);
  tab('game', '* Подключаемся к пати...');
  gpOpen(code);
}
