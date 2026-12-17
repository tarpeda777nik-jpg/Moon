const st = {
  s(k, v) { try { localStorage.setItem('moon_' + k, v); } catch (e) {} },
  l(k) { return localStorage.getItem('moon_' + k); }
};

function applyTheme(mode) {
  const theme = (mode === 'night') ? 'night' : 'sunset';
  document.body.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'night' ? '#090d1a' : '#c89b8c');
}

async function loadAll() {
  let ac = st.l('ac'); if (ac) document.documentElement.style.setProperty('--ac', ac);
  let bg = st.l('bg');
  if (bg === 'night' || bg === 'sunset') {
    applyTheme(bg);
  } else {
    applyTheme('sunset');
    st.s('bg', 'sunset');
  }
  let bb = st.l('bb'); if (bb) { document.documentElement.style.setProperty('--bg-br', bb + '%'); document.getElementById('bg-v').innerText = bb + '%'; document.getElementById('sl-bg').value = bb; }
  let ub = st.l('ub'); if (ub) { document.documentElement.style.setProperty('--ui-br', ub + '%'); document.getElementById('ui-v').innerText = ub + '%'; document.getElementById('sl-ui').value = ub; }
  let nk = st.l('nk'); if (nk) { document.getElementById('nick-display').innerText = nk; document.getElementById('nick-input').value = nk; }
  let av = st.l('av'); if (av) document.getElementById('av-preview').innerHTML = '<img src="' + av + '">';
}

function enterApp(msg) {
  document.getElementById('login').style.display = 'none';
  document.getElementById('app').style.display = 'block';
  loadAll(); initNet(); tp(msg);
}

function go() {
  if (document.getElementById('pw').value.trim() === 'moon777') {
    st.s('auth', '1');
    enterApp('* Добро пожаловать в MOON.');
  } else document.getElementById('err').style.display = 'block';
}

window.addEventListener('DOMContentLoaded', () => {
  applyTheme(st.l('bg'));
  if (st.l('auth') === '1') enterApp('* С возвращением в MOON.');
});

function tp(t) {
  let e = document.getElementById('ut'), i = 0;
  e.innerHTML = ''; clearInterval(window.tm);
  window.tm = setInterval(() => { if (i < t.length) e.innerHTML += t[i++]; else clearInterval(window.tm); }, 26);
  clearTimeout(window.tpHide);
  window.tpHide = setTimeout(() => { e.innerHTML = ''; }, 2500);
}

function tab(id, m) {
  document.querySelectorAll('.tab-page').forEach(p => p.classList.remove('active'));
  document.getElementById('tab-' + id).classList.add('active'); tp(m);
}

function setAc(c) { document.documentElement.style.setProperty('--ac', c); st.s('ac', c); }
function setBg(mode) { applyTheme(mode); st.s('bg', mode); }
function setBgBr(v) { document.documentElement.style.setProperty('--bg-br', v + '%'); document.getElementById('bg-v').innerText = v + '%'; st.s('bb', v); }
function setUiBr(v) { document.documentElement.style.setProperty('--ui-br', v + '%'); document.getElementById('ui-v').innerText = v + '%'; st.s('ub', v); }

function updNick(v) {
  let n = v.trim() || 'Путник';
  document.getElementById('nick-display').innerText = n; st.s('nk', n);
  if (typeof saveProfileNet === 'function') saveProfileNet();
}

function loadAv(e) {
  let f = e.target.files[0]; if (!f) return;
  let img = new Image(), r = new FileReader();
  r.onload = v => {
    img.onload = () => {
      let c = document.createElement('canvas'); c.width = 140; c.height = 140;
      c.getContext('2d').drawImage(img, 0, 0, 140, 140);
      let data = c.toDataURL('image/jpeg', 0.82);
      document.getElementById('av-preview').innerHTML = '<img src="' + data + '">';
      st.s('av', data);
      if (typeof saveProfileNet === 'function') saveProfileNet();
      tp('* Аватарка обновлена!');
    };
    img.src = v.target.result;
  };
  r.readAsDataURL(f);
}
