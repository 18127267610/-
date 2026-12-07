import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, readdir, stat, unlink } from 'node:fs/promises';
import { createReadStream, createWriteStream } from 'node:fs';
import { extname, join, resolve, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

// 用 fileURLToPath 而非 .pathname，避免目录名含空格/中文时被百分号编码导致 404
const ROOT = fileURLToPath(new URL('.', import.meta.url));
const DATA_DIR = join(ROOT, 'data');
const UPLOADS_DIR = join(ROOT, 'uploads');
const WORKS_FILE = join(DATA_DIR, 'works.json');

const PORT = Number(process.env.PORT) || 8123;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4v': 'video/mp4',
  '.mp3': 'audio/mpeg',
};

// ---------- 工具 ----------

function sanitizeSegment(s) {
  // 保留中英文、数字、点、下划线、连字符，其余换成下划线
  return String(s || '')
    .replace(/[^\w.\u4e00-\u9fa5-]+/g, '_')
    .replace(/^\.+/, '')
    .slice(0, 80);
}

function uniqueName(name) {
  const ext = extname(name).toLowerCase().replace(/[^\w.]+/g, '').slice(0, 10);
  const base = sanitizeSegment(name.slice(0, name.length - extname(name).length)) || 'file';
  const ts = Date.now().toString(36);
  const rnd = Math.random().toString(36).slice(2, 6);
  return `${ts}${rnd}_${base}${ext}`;
}

async function ensureDirs() {
  await mkdir(DATA_DIR, { recursive: true });
  await mkdir(UPLOADS_DIR, { recursive: true });
}

async function readWorks() {
  try {
    const raw = await readFile(WORKS_FILE, 'utf8');
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') throw new Error('bad data');
    if (!Array.isArray(data.works)) data.works = [];
    if (!data.site || typeof data.site !== 'object') data.site = {};
    return data;
  } catch {
    return { site: {}, works: [] };
  }
}

async function writeWorks(data) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(WORKS_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function normalizeWork(input, id) {
  const w = {
    id: id || input?.id || randomUUID(),
    title: String(input?.title ?? '').trim(),
    category: String(input?.category ?? '').trim(),
    year: String(input?.year ?? '').trim(),
    type: input?.type === 'video' ? 'video' : 'image',
    description: String(input?.description ?? '').trim(),
    cover: String(input?.cover ?? '').trim(),
    media: Array.isArray(input?.media)
      ? input.media.map((s) => String(s).trim()).filter(Boolean)
      : [],
    video: String(input?.video ?? '').trim(),
    link: String(input?.link ?? '').trim(),
  };
  if (!w.title) w.title = '未命名作品';
  return w;
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body));
}

function sendError(res, status, message) {
  send(res, status, { error: message });
}

async function readRaw(req, limit = 10 * 1024 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) {
      const err = new Error('请求体过大');
      err.code = 'PAYLOAD_TOO_LARGE';
      throw err;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function readJSON(req) {
  const buf = await readRaw(req);
  if (!buf.length) return {};
  return JSON.parse(buf.toString('utf8'));
}

function streamUpload(req, target) {
  return new Promise((resolvePromise, rejectPromise) => {
    const ws = createWriteStream(target);
    req.pipe(ws);
    ws.on('finish', resolvePromise);
    ws.on('error', rejectPromise);
    req.on('error', rejectPromise);
  });
}

async function listUploads() {
  const names = await readdir(UPLOADS_DIR).catch(() => []);
  const items = [];
  for (const name of names) {
    const p = join(UPLOADS_DIR, name);
    const st = await stat(p).catch(() => null);
    if (!st || !st.isFile()) continue;
    items.push({
      name,
      url: '/uploads/' + encodeURIComponent(name),
      size: st.size,
      mtime: st.mtimeMs,
    });
  }
  items.sort((a, b) => b.mtime - a.mtime);
  return items;
}

// ---------- API ----------

async function handleApi(req, res, url) {
  const pathname = url.pathname;
  const method = req.method;

  if (pathname === '/api/data' && method === 'GET') {
    return send(res, 200, await readWorks());
  }

  if (pathname === '/api/works') {
    if (method === 'GET') {
      const data = await readWorks();
      return send(res, 200, data.works);
    }
    if (method === 'POST') {
      const body = await readJSON(req);
      const data = await readWorks();
      const work = normalizeWork(body, null);
      data.works.unshift(work);
      await writeWorks(data);
      return send(res, 201, work);
    }
  }

  const worksMatch = pathname.match(/^\/api\/works\/([^/]+)$/);
  if (worksMatch) {
    const id = decodeURIComponent(worksMatch[1]);
    const data = await readWorks();
    const idx = data.works.findIndex((w) => w.id === id);
    if (method === 'PUT') {
      if (idx === -1) return sendError(res, 404, '作品不存在');
      const body = await readJSON(req);
      data.works[idx] = normalizeWork(body, id);
      await writeWorks(data);
      return send(res, 200, data.works[idx]);
    }
    if (method === 'DELETE') {
      if (idx === -1) return sendError(res, 404, '作品不存在');
      const [removed] = data.works.splice(idx, 1);
      await writeWorks(data);
      return send(res, 200, { ok: true, removed });
    }
  }

  if (pathname === '/api/upload' && method === 'POST') {
    const name = url.searchParams.get('name') || 'file';
    const filename = uniqueName(name);
    await streamUpload(req, join(UPLOADS_DIR, filename));
    return send(res, 201, { url: '/uploads/' + encodeURIComponent(filename) });
  }

  if (pathname === '/api/files' && method === 'GET') {
    return send(res, 200, await listUploads());
  }

  if (pathname === '/api/files' && method === 'DELETE') {
    const name = url.searchParams.get('name');
    if (!name) return sendError(res, 400, '缺少 name 参数');
    const safe = basename(name);
    await unlink(join(UPLOADS_DIR, safe)).catch(() => {});
    return send(res, 200, { ok: true });
  }

  return sendError(res, 404, '接口不存在');
}

// ---------- 静态服务（含 Range 支持，视频可拖动进度） ----------

function resolveStatic(pathname) {
  let rel = decodeURIComponent(pathname).replace(/^\/+/, '');
  if (rel === '') rel = 'index.html';
  const p = resolve(ROOT, rel);
  if (p !== ROOT && !p.startsWith(ROOT)) return null;
  return p;
}

async function serveStatic(req, res, pathname) {
  const p = resolveStatic(pathname);
  if (!p) return sendError(res, 403, 'forbidden');

  let st = await stat(p).catch(() => null);
  if (!st) return sendError(res, 404, 'not found');

  let filePath = p;
  if (st.isDirectory()) {
    filePath = join(p, 'index.html');
    st = await stat(filePath).catch(() => null);
    if (!st) return sendError(res, 404, 'not found');
  }

  const type = MIME[extname(filePath).toLowerCase()] || 'application/octet-stream';
  const size = st.size;
  const range = req.headers.range;

  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    if (m) {
      let start = m[1] === '' ? 0 : parseInt(m[1], 10);
      let end = m[2] === '' ? size - 1 : parseInt(m[2], 10);
      if (Number.isNaN(start) || start < 0) start = 0;
      if (Number.isNaN(end) || end >= size) end = size - 1;
      if (start > end || start >= size) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` });
        return res.end();
      }
      res.writeHead(206, {
        'Content-Type': type,
        'Content-Length': end - start + 1,
        'Content-Range': `bytes ${start}-${end}/${size}`,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'no-store',
      });
      return createReadStream(filePath, { start, end }).pipe(res);
    }
  }

  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': size,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
  });
  return createReadStream(filePath).pipe(res);
}

// ---------- 服务器 ----------

await ensureDirs();

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
    } else {
      await serveStatic(req, res, url.pathname);
    }
  } catch (e) {
    console.error(e);
    if (!res.headersSent) {
      sendError(res, e.code === 'PAYLOAD_TOO_LARGE' ? 413 : 500, e.message || 'server error');
    } else {
      res.end();
    }
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log('');
  console.log('  作品网站已启动');
  console.log(`  前台：http://127.0.0.1:${PORT}/`);
  console.log(`  后台：http://127.0.0.1:${PORT}/admin.html`);
  console.log('');
});
