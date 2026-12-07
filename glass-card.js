// 液态玻璃卡片：把背景视频逐帧画进 canvas，再用 SVG 滤镜折射。
// 卡片是背景视频的一块“折射窗口”，随视口缩放始终保持与背景对齐。

const video = document.getElementById('bg-video');
const card = document.querySelector('[data-glass-card]');
const container = document.getElementById('dup-video-container');
const canvas = document.getElementById('dup-image');
const ctx = canvas.getContext('2d');

// 有意保持 1×：SVG 滤镜的代价随像素数上升，折射是柔化的，4× 滤镜纯属浪费。
const DUP_PIXEL_RATIO = 1;

function sizeCanvas() {
  const w = document.documentElement.clientWidth;
  const h = document.documentElement.clientHeight;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  return [w, h];
}

function draw() {
  if (!video.videoWidth || !video.videoHeight) return;

  const rect = card.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;

  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;

  // 有意把副本定位到“视口大小”而不是卡片大小：滤镜按通道错位，元素自身前缘会露出
  // 通道分离带。放到视口大小后，这些带子落在卡片之外，只留下干净的折射。
  container.style.left = -rect.left + 'px';
  container.style.top = -rect.top + 'px';
  container.style.width = vw + 'px';
  container.style.height = vh + 'px';

  const [w, h] = sizeCanvas();
  try {
    // 复刻 object-fit: cover 的裁剪
    const cover = Math.max(vw / video.videoWidth, vh / video.videoHeight);
    const sw = vw / cover;
    const sh = vh / cover;
    const sx = (video.videoWidth - sw) / 2;
    const sy = (video.videoHeight - sh) / 2;
    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
  } catch (e) {
    // 某些帧可能尚不可解码
  }
}

let running = false;
function loop() {
  if (!running) return;
  draw();
  requestAnimationFrame(loop);
}

function start() {
  if (!running) {
    running = true;
    loop();
  }
}

function stop() {
  running = false;
}

// 视频加载失败时的兜底（例如素材域名不可达）
video.addEventListener('error', () => document.body.classList.add('video-failed'));

// 首屏滚出视口时暂停绘制，省电省资源
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    if (entries[0].isIntersecting) start();
    else stop();
  }, { threshold: 0 });
  io.observe(card);
} else {
  start();
}
