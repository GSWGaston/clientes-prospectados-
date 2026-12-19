const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Forces http(s) so a typed "site.com" works and "javascript:" links can't run.
const href = u => esc(/^https?:\/\//i.test(u) ? u : 'https://' + u);
const urls = new WeakMap();
const src = b => { if (!urls.has(b)) urls.set(b, URL.createObjectURL(b)); return urls.get(b); };

// ---- IndexedDB (images are stored as Blobs) ----
const dbp = new Promise((res, rej) => {
  const r = indexedDB.open('prospeccao', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('clients', { keyPath: 'id' });
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const tx = (mode, fn) => dbp.then(db => new Promise((res, rej) => {
  const t = db.transaction('clients', mode);
  const req = fn(t.objectStore('clients'));
  t.oncomplete = () => res(req.result);
  t.onerror = t.onabort = () => rej(t.error);
}));
const getAll = () => tx('readonly', s => s.getAll());
const put = c => tx('readwrite', s => s.put(c));
const del = id => tx('readwrite', s => s.delete(id));
navigator.storage?.persist?.(); // asks the browser not to evict the data when space is low

// ---- List ----
let clients = [];
async function load() {
  clients = (await getAll()).sort((a, b) => b.createdAt - a.createdAt);
  render();
}
function render() {
  const q = $('#search').value.trim().toLowerCase();
  $('#empty').hidden = clients.length > 0;
  $('#grid').innerHTML = clients
    .filter(c => `${c.name} ${c.category} ${c.location}`.toLowerCase().includes(q))
    .map(c => `
      <button class="card" data-id="${esc(c.id)}">
        ${c.mainImage ? `<img src="${src(c.mainImage)}" alt="">` : '<div class="noimg">Sem print</div>'}
        <div class="body">
          ${c.category ? `<span class="tag">${esc(c.category)}</span>` : ''}
          <h3>${esc(c.name)}</h3>
          ${c.location ? `<p class="muted">📍 ${esc(c.location)}</p>` : ''}
          <p><span class="badge ${c.hasSite ? 'yes' : 'no'}">${c.hasSite ? 'Tem site' : 'Sem site'}</span>
          ${c.topics.length ? `<span class="muted">${c.topics.length} tópico${c.topics.length > 1 ? 's' : ''}</span>` : ''}</p>
        </div>
      </button>`).join('');
}
$('#search').oninput = render;
$('#grid').onclick = e => {
  const id = e.target.closest('.card')?.dataset.id;
  if (id) openView(clients.find(c => c.id === id));
};

// ---- Detail view ----
let current;
function openView(c) {
  current = c;
  const maps = c.mapsUrl ? href(c.mapsUrl)
    : c.location ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.location) : '';
  $('#viewDlg').innerHTML = `<div class="dlg">
    <div class="dlg-head"><h2>${esc(c.name)}${c.category ? ` <span class="tag">${esc(c.category)}</span>` : ''}</h2><button data-close aria-label="Fechar">✕</button></div>
    ${c.mainImage ? `<img class="main zoom" src="${src(c.mainImage)}" alt="Print principal">` : ''}
    ${maps ? `<p>📍 ${esc(c.location || 'Local')} — <a href="${maps}" target="_blank" rel="noopener">abrir no mapa</a></p>` : ''}
    <p>🌐 ${c.hasSite ? (c.siteUrl ? `<a href="${href(c.siteUrl)}" target="_blank" rel="noopener">${esc(c.siteUrl)}</a>` : 'Tem site') : 'Não tem site'}</p>
    ${c.topics.map(t => `<section class="topic">
      <h3>${esc(t.title || 'Sem título')}</h3>
      ${t.text ? `<p class="pre">${esc(t.text)}</p>` : ''}
      <div class="thumbs">${t.images.map(b => `<img class="zoom" src="${src(b)}" alt="Print do tópico">`).join('')}</div>
    </section>`).join('')}
    <div class="actions"><button data-del class="danger">Excluir</button><button data-edit class="primary">Editar</button></div>
  </div>`;
  $('#viewDlg').showModal();
}
$('#viewDlg').onclick = async e => {
  const d = e.target.dataset;
  if ('close' in d || e.target === $('#viewDlg')) $('#viewDlg').close();
  if ('edit' in d) { $('#viewDlg').close(); openForm(current); }
  if ('del' in d && confirm(`Excluir "${current.name}"?`)) { await del(current.id); $('#viewDlg').close(); load(); }
};
document.addEventListener('click', e => {
  if (!e.target.classList.contains('zoom')) return;
  $('#lightbox img').src = e.target.src;
  $('#lightbox').showModal();
});
$('#lightbox').onclick = () => $('#lightbox').close();

// ---- Form ----
const F = $('#form').elements;
let draft;
function openForm(c) {
  draft = c ? { ...c, topics: c.topics.map(t => ({ ...t, images: [...t.images] })) }
    : { id: crypto.randomUUID(), createdAt: Date.now(), name: '', location: '', mapsUrl: '', hasSite: false, siteUrl: '', mainImage: null, topics: [] };
  $('#formTitle').textContent = c ? 'Editar cliente' : 'Novo cliente';
  for (const k of ['name', 'category', 'location', 'mapsUrl', 'siteUrl']) F[k].value = draft[k] || '';
  F.hasSite.checked = draft.hasSite;
  // suggests categories already used, so the same tag gets reused
  $('#categories').innerHTML = [...new Set(clients.map(c => c.category).filter(Boolean))].map(v => `<option value="${esc(v)}">`).join('');
  $('#siteRow').hidden = !draft.hasSite;
  renderMain();
  renderTopics();
  $('#formDlg').showModal();
}
function renderMain() {
  $('#mainPreview').innerHTML = draft.mainImage
    ? `<span class="thumb big"><img src="${src(draft.mainImage)}" alt="Print principal"><button type="button" aria-label="Remover print">✕</button></span>` : '';
}
function renderTopics() {
  $('#topics').innerHTML = draft.topics.map((t, i) => `
    <div class="topic-edit" data-i="${i}">
      <div class="row">
        <input data-k="title" value="${esc(t.title)}" placeholder="Título (ex: Site não abre no celular)" aria-label="Título do tópico">
        <button type="button" data-rm-topic aria-label="Remover tópico">🗑</button>
      </div>
      <textarea data-k="text" rows="3" placeholder="Explique o que pode melhorar..." aria-label="Descrição do tópico">${esc(t.text)}</textarea>
      <div class="thumbs">${t.images.map((b, j) => `<span class="thumb"><img src="${src(b)}" alt=""><button type="button" data-rm-img="${j}" aria-label="Remover print">✕</button></span>`).join('')}</div>
      <label class="btn small">+ Prints<input type="file" accept="image/*" multiple hidden data-add-img></label>
    </div>`).join('');
}
F.hasSite.onchange = () => { $('#siteRow').hidden = !F.hasSite.checked; };
$('#mainInput').onchange = e => { if (e.target.files[0]) draft.mainImage = e.target.files[0]; e.target.value = ''; renderMain(); };
$('#mainPreview').onclick = e => { if (e.target.tagName === 'BUTTON') { draft.mainImage = null; renderMain(); } };
$('#addTopic').onclick = () => { draft.topics.push({ title: '', text: '', images: [] }); renderTopics(); $('#topics .topic-edit:last-child input').focus(); };
$('#topics').oninput = e => { const k = e.target.dataset.k; if (k) draft.topics[e.target.closest('[data-i]').dataset.i][k] = e.target.value; };
$('#topics').onchange = e => {
  if (!('addImg' in e.target.dataset)) return;
  draft.topics[e.target.closest('[data-i]').dataset.i].images.push(...e.target.files);
  renderTopics();
};
$('#topics').onclick = e => {
  const d = e.target.dataset, t = draft.topics[e.target.closest('[data-i]')?.dataset.i];
  if ('rmTopic' in d && confirm('Remover este tópico?')) { draft.topics.splice(draft.topics.indexOf(t), 1); renderTopics(); }
  if ('rmImg' in d) { t.images.splice(+d.rmImg, 1); renderTopics(); }
};
$('#form').onsubmit = async e => {
  e.preventDefault();
  for (const k of ['name', 'category', 'location', 'mapsUrl', 'siteUrl']) draft[k] = F[k].value.trim();
  draft.hasSite = F.hasSite.checked;
  try { await put(draft); } catch (err) { return alert('Não foi possível salvar: ' + err.message); }
  $('#formDlg').close();
  load();
};
const askDiscard = () => confirm('Descartar alterações?');
document.querySelectorAll('#form .cancel').forEach(b => b.onclick = () => askDiscard() && $('#formDlg').close());
$('#formDlg').oncancel = e => { if (!askDiscard()) e.preventDefault(); }; // Esc / back button on mobile
// Ctrl+V an image: goes to the topic being edited, otherwise becomes the main print
$('#formDlg').addEventListener('paste', e => {
  const imgs = [...e.clipboardData.files].filter(f => f.type.startsWith('image/'));
  if (!imgs.length) return;
  e.preventDefault();
  const i = e.target.closest('[data-i]')?.dataset.i;
  if (i != null) { draft.topics[i].images.push(...imgs); renderTopics(); $(`#topics [data-i="${i}"] textarea`).focus(); }
  else { draft.mainImage = imgs[0]; renderMain(); }
});
$('#newBtn').onclick = () => openForm();

// ---- Backup (JSON with images as data URLs) ----
const toData = b => new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
const fromData = d => typeof d === 'string' && d.startsWith('data:image/') ? fetch(d).then(r => r.blob()) : null;
const mapImages = async (c, f) => ({
  ...c,
  mainImage: c.mainImage ? await f(c.mainImage) : null,
  topics: await Promise.all(c.topics.map(async t => ({ ...t, images: (await Promise.all(t.images.map(f))).filter(Boolean) }))),
});
$('#exportBtn').onclick = async () => {
  const data = await Promise.all(clients.map(c => mapImages(c, toData)));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  a.download = `prospeccao-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
};
$('#importInput').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const ok = Array.isArray(data) && data.every(c => typeof c.id === 'string' && typeof c.name === 'string' && Array.isArray(c.topics) && c.topics.every(t => Array.isArray(t.images)));
    if (!ok) throw new Error('arquivo não é um backup deste app');
    for (const c of data) await put(await mapImages(c, fromData));
    alert(`${data.length} cliente(s) importado(s).`);
    load();
  } catch (err) { alert('Falha ao importar: ' + err.message); }
};

load();
