const sDB = {
  o() {
    return new Promise((r, j) => {
      let q = indexedDB.open('MoonSnd', 1);
      q.onupgradeneeded = e => e.target.result.createObjectStore('s', { keyPath: 'id', autoIncrement: true });
      q.onsuccess = e => r(e.target.result);
      q.onerror = e => j(e.target.error);
    });
  },
  async add(n, b) {
    let d = await this.o();
    return new Promise(r => { let q = d.transaction('s', 'readwrite').objectStore('s').add({ n, b }); q.onsuccess = () => r(q.result); });
  },
  async all() {
    let d = await this.o();
    return new Promise(r => { let q = d.transaction('s', 'readonly').objectStore('s').getAll(); q.onsuccess = () => r(q.result); });
  },
  async del(id) {
    let d = await this.o();
    return new Promise(r => { let q = d.transaction('s', 'readwrite').objectStore('s').delete(id); q.onsuccess = () => r(); });
  }
};
const ctx = new (window.AudioContext || window.webkitAudioContext)();
function tone(f, t) {
  if (ctx.state === 'suspended') ctx.resume();
  let o = ctx.createOscillator(), g = ctx.createGain();
  o.type = t; o.frequency.value = f; g.gain.setValueAtTime(.1, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(.0001, ctx.currentTime + .25);
  o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + .25);
}
function mkBtn(id, n, b) {
  let a = new Audio(URL.createObjectURL(b)), w = document.createElement('div');
  w.style.cssText = 'display:flex;gap:4px';
  let btn = document.createElement('button');
  btn.className = 'pad-btn'; btn.style.flex = '1'; btn.innerText = '▶ ' + n.slice(0, 11);
  btn.onclick = () => { a.currentTime = 0; a.play(); };
  let d = document.createElement('button');
  d.className = 'pad-btn b-red'; d.style.padding = '10px'; d.innerText = '✖';
  d.onclick = async () => { await sDB.del(id); w.remove(); tp('* Звук удален.'); };
  w.append(btn, d); document.getElementById('pad-list').appendChild(w);
}
async function addSnd(e) {
  let f = e.target.files[0]; if (!f) return;
  let id = await sDB.add(f.name, f);
  mkBtn(id, f.name, f); tp('* Сохранено в память: ' + f.name); e.target.value = '';
}
