// 后台管理：作品的增删改查 + 文件上传/管理

let works = [];
let files = [];
let editingId = null;
let cover = '';
let media = [];
let video = '';
let apiAvailable = true;

const form = document.getElementById('work-form');
const modal = document.getElementById('modal');

const IMG_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg'];
const VID_EXT = ['mp4', 'webm', 'mov', 'm4v'];

function extOf(url) {
  return (String(url).split('?')[0].split('.').pop() || '').toLowerCase();
}
function isImage(url) { return IMG_EXT.includes(extOf(url)); }
function isVideo(url) { return VID_EXT.includes(extOf(url)); }

function formatSize(bytes) {
  if (bytes == null) return '';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / 1024 / 1024).toFixed(1) + ' MB';
}

function setBusy(b) {
  const save = document.getElementById('btn-save');
  save.disabled = b;
  save.textContent = b ? '处理中…' : '保存';
}

// ---------- 上传 ----------
async function uploadFile(file) {
  if (!apiAvailable) throw new Error('线上静态版本不支持上传，请在本地后台管理');
  const res = await fetch('/api/upload?name=' + encodeURIComponent(file.name), {
    method: 'POST',
    body: file,
  });
  if (!res.ok) {
    let msg = '上传失败';
    try { msg = (await res.json()).error || msg; } catch { /* ignore */ }
    throw new Error(msg + '（' + res.status + '）');
  }
  const data = await res.json();
  return data.url;
}

// ---------- 数据加载 ----------
async function loadWorks() {
  try {
    const res = await fetch('/api/works');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    works = await res.json();
  } catch (e) {
    apiAvailable = false;
    showStaticNotice();
    works = [];
  }
  renderWorks();
}
async function loadFiles() {
  try {
    const res = await fetch('/api/files');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    files = await res.json();
  } catch (e) {
    apiAvailable = false;
    showStaticNotice();
    files = [];
  }
  renderFiles();
}

function showStaticNotice() {
  if (document.getElementById('static-notice')) return;
  const d = document.createElement('div');
  d.id = 'static-notice';
  d.className = 'static-notice';
  d.textContent = '⚠ 当前是线上静态版本，无法在此上传或修改作品。请在本地运行 node serve.mjs 后，访问 http://127.0.0.1:8123/admin.html 进行管理。';
  document.body.insertBefore(d, document.body.firstChild);
}

// ---------- 作品列表 ----------
function renderWorks() {
  const list = document.getElementById('works-list');
  const empty = document.getElementById('works-empty');
  list.innerHTML = '';
  empty.hidden = works.length > 0;
  works.forEach((w) => list.appendChild(workItem(w)));
}

function workItem(w) {
  const item = document.createElement('div');
  item.className = 'work-item';

  const thumb = document.createElement('div');
  thumb.className = 'work-item__thumb';
  const coverUrl = w.cover || (w.type === 'image' ? (w.media && w.media[0]) : '');
  if (coverUrl) {
    const img = document.createElement('img');
    img.src = coverUrl;
    img.alt = '';
    thumb.appendChild(img);
  } else {
    thumb.textContent = w.type === 'video' ? '视频' : '无封面';
  }

  const info = document.createElement('div');
  info.className = 'work-item__info';
  const title = document.createElement('div');
  title.className = 'work-item__title';
  title.textContent = w.title;
  const meta = document.createElement('div');
  meta.className = 'work-item__meta';
  meta.textContent = [(w.type === 'video' ? '视频' : '图片'), w.category, w.year]
    .filter(Boolean).join(' · ');
  info.appendChild(title);
  info.appendChild(meta);

  const actions = document.createElement('div');
  actions.className = 'work-item__actions';
  const editBtn = document.createElement('button');
  editBtn.className = 'btn btn--sm';
  editBtn.textContent = '编辑';
  editBtn.addEventListener('click', () => openEdit(w));
  const delBtn = document.createElement('button');
  delBtn.className = 'btn btn--sm btn--danger';
  delBtn.textContent = '删除';
  delBtn.addEventListener('click', () => deleteWork(w.id));
  actions.appendChild(editBtn);
  actions.appendChild(delBtn);

  item.appendChild(thumb);
  item.appendChild(info);
  item.appendChild(actions);
  return item;
}

async function deleteWork(id) {
  if (!confirm('确定删除这件作品吗？文件库中的文件不会被删除。')) return;
  const res = await fetch('/api/works/' + encodeURIComponent(id), { method: 'DELETE' });
  if (res.ok) await loadWorks();
  else alert('删除失败');
}

// ---------- 文件库 ----------
function renderFiles() {
  const list = document.getElementById('files-list');
  const empty = document.getElementById('files-empty');
  list.innerHTML = '';
  empty.hidden = files.length > 0;
  files.forEach((f) => list.appendChild(fileItem(f)));
}

function fileItem(f) {
  const item = document.createElement('div');
  item.className = 'file-item';

  const thumb = document.createElement('div');
  thumb.className = 'file-item__thumb';
  if (isImage(f.url)) {
    const img = document.createElement('img');
    img.src = f.url;
    img.alt = '';
    thumb.appendChild(img);
  } else if (isVideo(f.url)) {
    thumb.textContent = '视频';
  } else {
    thumb.textContent = '文件';
  }

  const info = document.createElement('div');
  info.className = 'file-item__info';
  const name = document.createElement('div');
  name.className = 'file-item__name';
  name.textContent = f.name;
  const meta = document.createElement('div');
  meta.className = 'file-item__meta';
  meta.textContent = formatSize(f.size);
  info.appendChild(name);
  info.appendChild(meta);

  const delBtn = document.createElement('button');
  delBtn.className = 'btn btn--sm btn--danger';
  delBtn.textContent = '删除';
  delBtn.addEventListener('click', () => deleteFile(f.name));

  item.appendChild(thumb);
  item.appendChild(info);
  item.appendChild(delBtn);
  return item;
}

async function deleteFile(name) {
  if (!confirm('确定删除这个文件吗？')) return;
  const res = await fetch('/api/files?name=' + encodeURIComponent(name), { method: 'DELETE' });
  if (res.ok) await loadFiles();
  else alert('删除失败');
}

// ---------- 弹窗 ----------
function openModal() { modal.hidden = false; document.body.style.overflow = 'hidden'; }
function closeModal() { modal.hidden = true; document.body.style.overflow = ''; }

function resetForm() {
  editingId = null;
  cover = '';
  media = [];
  video = '';
  form.reset();
  document.getElementById('modal-title').textContent = '添加作品';
  toggleTypeFields();
  renderCoverPreview();
  renderMediaPreview();
  renderVideoPreview();
}

function toggleTypeFields() {
  const type = form.elements.type.value;
  document.getElementById('media-field').hidden = type !== 'image';
  document.getElementById('video-field').hidden = type !== 'video';
}

function openEdit(w) {
  editingId = w.id;
  cover = w.cover || '';
  media = Array.isArray(w.media) ? [...w.media] : [];
  video = w.video || '';
  form.elements.title.value = w.title || '';
  form.elements.category.value = w.category || '';
  form.elements.year.value = w.year || '';
  form.elements.description.value = w.description || '';
  form.elements.link.value = w.link || '';
  form.elements.type.value = w.type === 'video' ? 'video' : 'image';
  document.getElementById('modal-title').textContent = '编辑作品';
  toggleTypeFields();
  renderCoverPreview();
  renderMediaPreview();
  renderVideoPreview();
  openModal();
}

// ---------- 预览 ----------
function removeBtn(cb) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'preview__remove';
  b.textContent = '×';
  b.addEventListener('click', cb);
  return b;
}

function renderCoverPreview() {
  const box = document.getElementById('cover-preview');
  box.innerHTML = '';
  if (cover) box.appendChild(previewItem(cover, () => { cover = ''; renderCoverPreview(); }));
}

function renderMediaPreview() {
  const box = document.getElementById('media-preview');
  box.innerHTML = '';
  media.forEach((src, i) => box.appendChild(previewItem(src, () => {
    media.splice(i, 1);
    renderMediaPreview();
  })));
}

function renderVideoPreview() {
  const box = document.getElementById('video-preview');
  box.innerHTML = '';
  if (video) {
    const v = document.createElement('video');
    v.src = video;
    v.controls = true;
    v.muted = true;
    v.playsInline = true;
    const wrap = document.createElement('div');
    wrap.className = 'preview__item';
    wrap.appendChild(v);
    wrap.appendChild(removeBtn(() => { video = ''; renderVideoPreview(); }));
    box.appendChild(wrap);
  }
}

function previewItem(src, onRemove) {
  const wrap = document.createElement('div');
  wrap.className = 'preview__item';
  const img = document.createElement('img');
  img.src = src;
  img.alt = '';
  wrap.appendChild(img);
  wrap.appendChild(removeBtn(onRemove));
  return wrap;
}

// ---------- 文件选择上传 ----------
document.getElementById('cover-input').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  setBusy(true);
  try { cover = await uploadFile(f); renderCoverPreview(); }
  catch (err) { alert(err.message); }
  finally { e.target.value = ''; setBusy(false); }
});

document.getElementById('media-input').addEventListener('change', async (e) => {
  const list = Array.from(e.target.files);
  if (!list.length) return;
  setBusy(true);
  for (const f of list) {
    try { media.push(await uploadFile(f)); } catch (err) { alert(err.message); }
  }
  setBusy(false);
  e.target.value = '';
  renderMediaPreview();
});

document.getElementById('video-input').addEventListener('change', async (e) => {
  const f = e.target.files[0];
  if (!f) return;
  setBusy(true);
  try { video = await uploadFile(f); renderVideoPreview(); }
  catch (err) { alert(err.message); }
  finally { e.target.value = ''; setBusy(false); }
});

document.getElementById('file-upload').addEventListener('change', async (e) => {
  const list = Array.from(e.target.files);
  if (!list.length) return;
  for (const f of list) {
    try { await uploadFile(f); } catch (err) { alert(err.message); }
  }
  e.target.value = '';
  await loadFiles();
});

// ---------- 表单提交 ----------
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!apiAvailable) { alert('线上静态版本不支持保存，请在本地后台管理'); return; }
  const fd = new FormData(form);
  const type = fd.get('type') === 'video' ? 'video' : 'image';
  const work = {
    title: String(fd.get('title') || '').trim(),
    category: String(fd.get('category') || '').trim(),
    year: String(fd.get('year') || '').trim(),
    type,
    description: String(fd.get('description') || '').trim(),
    link: String(fd.get('link') || '').trim(),
    cover,
    media: type === 'image' ? media : [],
    video: type === 'video' ? video : '',
  };
  if (!work.title) { alert('请填写标题'); return; }

  const url = editingId ? '/api/works/' + encodeURIComponent(editingId) : '/api/works';
  setBusy(true);
  try {
    const res = await fetch(url, {
      method: editingId ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(work),
    });
    if (!res.ok) {
      let msg = '保存失败';
      try { msg = (await res.json()).error || msg; } catch { /* ignore */ }
      throw new Error(msg);
    }
    closeModal();
    resetForm();
    await loadWorks();
  } catch (err) {
    alert(err.message);
  } finally {
    setBusy(false);
  }
});

// ---------- 事件绑定 ----------
document.getElementById('btn-add').addEventListener('click', () => { resetForm(); openModal(); });
document.getElementById('modal-close').addEventListener('click', () => { closeModal(); resetForm(); });
document.getElementById('btn-cancel').addEventListener('click', () => { closeModal(); resetForm(); });
document.querySelectorAll('input[name="type"]').forEach((r) => r.addEventListener('change', toggleTypeFields));

modal.addEventListener('click', (e) => { if (e.target === modal) { closeModal(); resetForm(); } });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modal.hidden) { closeModal(); resetForm(); }
});

// ---------- 启动 ----------
resetForm();
loadWorks();
loadFiles();
