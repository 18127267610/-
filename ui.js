// 页面交互：菜单、数据加载、作品画廊、灯箱预览

let state = { site: {}, works: [] };
let currentList = [];      // 当前画廊中展示的作品列表
let lightboxIndex = -1;    // 灯箱当前作品在 currentList 中的下标
let currentMediaIndex = 0; // 图片型作品内，当前显示第几张

// ---------- 工具 ----------

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

function setText(el, text) {
  if (el && text != null && text !== '') el.textContent = text;
}

function truncate(s, n) {
  s = String(s || '').trim();
  return s.length > n ? s.slice(0, n - 1) + '…' : s;
}

// ---------- 菜单 ----------

const menu = document.getElementById('menu');
const menuOpenBtn = document.getElementById('menu-open');

function setMenu(open) {
  menu.classList.toggle('is-open', open);
  menuOpenBtn.setAttribute('aria-expanded', String(open));
  if (open) {
    document.getElementById('menu-close').focus({ preventScroll: true });
  } else {
    menuOpenBtn.focus({ preventScroll: true });
  }
}

menuOpenBtn.addEventListener('click', () => setMenu(true));
document.getElementById('menu-close').addEventListener('click', () => setMenu(false));
document.getElementById('menu-backdrop').addEventListener('click', () => setMenu(false));
document.querySelectorAll('.menu__link').forEach((link) =>
  link.addEventListener('click', () => setMenu(false))
);

// ---------- 数据加载 ----------

async function loadData() {
  try {
    // 直接读静态 works.json（本地服务器与 GitHub Pages 都能访问），加时间戳避免缓存
    const res = await fetch('./data/works.json?t=' + Date.now());
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    state.site = data.site || {};
    state.works = Array.isArray(data.works) ? data.works : [];
  } catch (e) {
    console.warn('作品数据加载失败，使用默认配置', e);
  }
  applySite();
  applyCard();
  renderWorks();
}

function applySite() {
  const s = state.site || {};
  if (s.name) document.title = s.name;
  if (Array.isArray(s.heroTitle) && s.heroTitle.length) {
    document.querySelector('.lede__title').innerHTML =
      s.heroTitle.map(escapeHtml).join('<br />');
  }
  setText(document.getElementById('lede-body'), s.heroBody);
  setText(document.getElementById('about-body'), s.about);
  if (s.email) {
    const mail = 'mailto:' + s.email;
    const cm = document.getElementById('contact-mail');
    const mm = document.getElementById('menu-mail');
    if (cm) { cm.href = mail; cm.textContent = s.email; }
    if (mm) { mm.href = mail; mm.textContent = s.email; }
  }
}

function applyCard() {
  const works = state.works;
  const t1 = document.getElementById('card-f1-title');
  const p1 = document.getElementById('card-f1-text');
  const t2 = document.getElementById('card-f2-title');
  const p2 = document.getElementById('card-f2-text');
  const idx = document.getElementById('card-index');

  if (!works.length) return; // 保留 HTML 里的占位文案

  const [a, b] = works;
  t1.textContent = a.title;
  p1.textContent = truncate(a.description || a.category || '暂无描述', 54);
  if (b) {
    t2.textContent = b.title;
    p2.textContent = truncate(b.description || b.category || '暂无描述', 54);
    idx.textContent = '//02';
  } else {
    t2.textContent = '—';
    p2.textContent = '—';
    idx.textContent = '//01';
  }
}

// ---------- 作品画廊 ----------

function renderWorks() {
  const works = state.works;
  const grid = document.getElementById('works-grid');
  const empty = document.getElementById('works-empty');
  const filtersEl = document.getElementById('works-filters');
  grid.innerHTML = '';

  if (!works.length) {
    empty.hidden = false;
    filtersEl.hidden = true;
    filtersEl.innerHTML = '';
    return;
  }
  empty.hidden = true;

  const cats = ['全部', ...new Set(works.map((w) => w.category).filter(Boolean))];
  if (cats.length <= 1) {
    filtersEl.hidden = true;
    filtersEl.innerHTML = '';
    renderGrid('全部');
    return;
  }

  filtersEl.hidden = false;
  filtersEl.innerHTML = '';
  cats.forEach((c, i) => {
    const b = document.createElement('button');
    b.className = 'filter' + (i === 0 ? ' is-active' : '');
    b.textContent = c;
    b.addEventListener('click', () => {
      filtersEl.querySelectorAll('.filter').forEach((x) => x.classList.remove('is-active'));
      b.classList.add('is-active');
      renderGrid(c);
    });
    filtersEl.appendChild(b);
  });
  renderGrid('全部');
}

function renderGrid(cat) {
  const grid = document.getElementById('works-grid');
  grid.innerHTML = '';
  currentList = state.works.filter((w) => cat === '全部' || w.category === cat);
  currentList.forEach((w, i) => grid.appendChild(workCard(w, i)));
}

function workCard(w, index) {
  const cover = w.cover || (w.type === 'image' ? (w.media && w.media[0]) || '' : '');
  const a = document.createElement('a');
  a.className = 'work-card';
  a.href = '#works';

  if (cover) {
    const img = document.createElement('img');
    img.className = 'work-card__media';
    img.src = cover;
    img.alt = w.title;
    img.loading = 'lazy';
    a.appendChild(img);
  } else {
    a.classList.add('work-card--placeholder');
  }

  const tag = document.createElement('span');
  tag.className = 'work-card__tag';
  tag.textContent = w.type === 'video' ? '视频' : (w.category || '图片');
  a.appendChild(tag);

  const overlay = document.createElement('div');
  overlay.className = 'work-card__overlay';
  const title = document.createElement('div');
  title.className = 'work-card__title';
  title.textContent = w.title;
  const meta = document.createElement('div');
  meta.className = 'work-card__meta';
  meta.textContent = [w.category, w.year].filter(Boolean).join(' · ');
  overlay.appendChild(title);
  overlay.appendChild(meta);
  a.appendChild(overlay);

  a.addEventListener('click', (e) => {
    e.preventDefault();
    openLightbox(index);
  });
  return a;
}

// ---------- 灯箱 ----------

const lightbox = document.getElementById('lightbox');

function openLightbox(index) {
  lightboxIndex = index;
  currentMediaIndex = 0;
  lightbox.hidden = false;
  document.body.style.overflow = 'hidden';
  renderLightbox();
}

function closeLightbox() {
  const v = lightbox.querySelector('video');
  if (v) v.pause();
  lightbox.hidden = true;
  document.body.style.overflow = '';
}

function navigate(dir) {
  if (!currentList.length) return;
  lightboxIndex = (lightboxIndex + dir + currentList.length) % currentList.length;
  currentMediaIndex = 0;
  renderLightbox();
}

function linkBtn(label, href, download) {
  const a = document.createElement('a');
  a.href = href;
  a.textContent = label;
  if (download) a.setAttribute('download', '');
  else { a.target = '_blank'; a.rel = 'noopener'; }
  return a;
}

function renderLightbox() {
  const w = currentList[lightboxIndex];
  if (!w) return;
  const stage = document.getElementById('lightbox-stage');
  const title = document.getElementById('lightbox-title');
  const desc = document.getElementById('lightbox-desc');
  const actions = document.getElementById('lightbox-actions');

  title.textContent = [w.title, w.year].filter(Boolean).join(' · ');
  desc.textContent = w.description || '';
  actions.innerHTML = '';
  stage.innerHTML = '';

  const imgs = (w.type === 'image' && Array.isArray(w.media) && w.media.length)
    ? w.media
    : (w.type === 'image' && w.cover ? [w.cover] : []);

  if (w.type === 'video' && w.video) {
    const v = document.createElement('video');
    v.src = w.video;
    if (w.cover) v.poster = w.cover;
    v.controls = true;
    v.autoplay = true;
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    stage.appendChild(v);
    actions.appendChild(linkBtn('下载视频', w.video, true));
  } else if (imgs.length) {
    const img = document.createElement('img');
    img.src = imgs[currentMediaIndex % imgs.length];
    img.alt = w.title;
    stage.appendChild(img);
    actions.appendChild(linkBtn('下载图片', imgs[currentMediaIndex % imgs.length], true));

    if (imgs.length > 1) {
      const wrap = document.createElement('div');
      wrap.className = 'lightbox-thumbs';
      imgs.forEach((src, i) => {
        const t = document.createElement('button');
        t.className = 'lightbox-thumb' + (i === currentMediaIndex ? ' is-active' : '');
        const im = document.createElement('img');
        im.src = src;
        im.alt = '';
        t.appendChild(im);
        t.addEventListener('click', () => {
          currentMediaIndex = i;
          renderLightbox();
        });
        wrap.appendChild(t);
      });
      actions.appendChild(wrap);
    }
  } else {
    stage.innerHTML = '<div class="lightbox-empty">暂无预览</div>';
  }

  if (w.link) actions.appendChild(linkBtn('访问链接', w.link, false));

  // 上/下一件作品
  const hasMany = currentList.length > 1;
  document.getElementById('lightbox-prev').style.display = hasMany ? 'flex' : 'none';
  document.getElementById('lightbox-next').style.display = hasMany ? 'flex' : 'none';
}

document.getElementById('lightbox-close').addEventListener('click', closeLightbox);
document.getElementById('lightbox-prev').addEventListener('click', () => navigate(-1));
document.getElementById('lightbox-next').addEventListener('click', () => navigate(1));

lightbox.addEventListener('click', (e) => {
  if (e.target === lightbox) closeLightbox();
});

// ---------- 键盘 ----------

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (!lightbox.hidden) closeLightbox();
  else if (menu.classList.contains('is-open')) setMenu(false);
});

// ---------- 启动 ----------

loadData();
