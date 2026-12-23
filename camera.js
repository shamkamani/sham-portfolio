// Live camera preview for the recliner. Opened by any element with data-cam.
// The chair stands on an imagined floor: camera height + viewing angle give its size and place on screen.
// On phones the motion sensor supplies the angle, so the chair stays put while the phone turns.
// Nothing is recorded or uploaded: the picture never leaves the page unless the visitor saves a photo.
(() => {
const $ = i => document.getElementById(i), cl = (v, a, b) => Math.min(b, Math.max(a, v));
const dlg = $('cam'), video = $('camv'), photo = $('cami'), cv = $('camc'), cx = cv.getContext('2d');
const WIDE = 1.6, ANCHOR = [.55, .9], NEAR = 1.3, FAR = 7, AHEAD = 3.1; // metres; anchor = middle of the feet in the image
const chair = new Image(); chair.src = 'img/chair.webp';
const tinted = document.createElement('canvas'), tiny = document.createElement('canvas'); tiny.width = tiny.height = 12;
const tn = tinted.getContext('2d'), ty = tiny.getContext('2d', { willReadFrequently: true });

let src = null, stream = null, mirror = false, run = 0, raf = 0, shot = null, shotUrl = '', roomUrl = '';
let high = 1.4, basis = null, goal = null, sensing = false, spot = null, want = null, base = 1, size = 1, face = 1, light = [1, 1, 1], lightAt = 0, held = 0;

// ---------- Viewing angle ----------
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l) };
const level = deg => { const p = deg * Math.PI / 180; return { r: [1, 0, 0], u: [0, Math.sin(p), Math.cos(p)], f: [0, Math.cos(p), -Math.sin(p)] } };
function turned(e) {
  if (e.alpha == null || e.beta == null || e.gamma == null || src !== video || mirror) return;
  const k = Math.PI / 180, cA = Math.cos(e.alpha * k), sA = Math.sin(e.alpha * k), cB = Math.cos(e.beta * k), sB = Math.sin(e.beta * k), cG = Math.cos(e.gamma * k), sG = Math.sin(e.gamma * k);
  const X = [cA * cG - sA * sB * sG, sA * cG + cA * sB * sG, -cB * sG], Y = [-cB * sA, cA * cB, sB], Z = [cA * sG + sA * sB * cG, sA * sG - cA * sB * cG, cB * cG];
  const a = (screen.orientation?.angle ?? window.orientation ?? 0) * k, c = Math.cos(a), s = Math.sin(a);
  goal = { r: X.map((v, i) => c * v - s * Y[i]), u: X.map((v, i) => s * v + c * Y[i]), f: Z.map(v => -v) };
  if (!sensing) { sensing = true; basis = goal; ahead(); hint('Tap the floor to place the chair. Turn your phone and it stays put.') }
}
const ahead = () => { // stand the chair on the floor, straight in front
  if (!sensing) { // the real angle is unknown: start low in the picture, at a comfortable size
    const v = view(); want = toFloor(v.W / 2, v.H * .78, v); base = Math.min(v.W * .72, v.H * .8, 640) / (WIDE * v.F / toScreen(want, v).z); if (!spot) spot = want; return }
  base = 1;
  const b = basis, d = Math.hypot(b.f[0], b.f[1]) > .2 ? b.f : b.u, l = Math.hypot(d[0], d[1]) || 1;
  want = [d[0] / l * AHEAD, d[1] / l * AHEAD]; if (!spot) spot = want };

// ---------- Floor <-> screen ----------
const natural = () => src === video ? [video.videoWidth, video.videoHeight] : [photo.naturalWidth, photo.naturalHeight];
const view = () => { const W = cv.clientWidth, H = cv.clientHeight, [w, h] = natural(), k = Math.max(W / w, H / h); return { W, H, w, h, k, F: .77 * Math.max(w, h) * k } };
function toScreen(p, v) {
  const q = [p[0], p[1], -high], b = basis, z = dot(q, b.f), n = Math.max(z, .05);
  return { x: v.W / 2 + v.F * dot(q, b.r) / n, y: v.H / 2 - v.F * dot(q, b.u) / n, s: WIDE * base * size * v.F / n, z, side: dot(q, b.r) };
}
function toFloor(x, y, v) {
  const b = basis, d = [0, 1, 2].map(i => b.f[i] * v.F + b.r[i] * (x - v.W / 2) - b.u[i] * (y - v.H / 2)), l = Math.hypot(d[0], d[1]) || 1;
  const m = cl(d[2] < -1e-3 ? high * l / -d[2] : FAR, NEAR, FAR);
  return [d[0] / l * m, d[1] / l * m];
}

// ---------- Drawing (the live view and the saved photo share this) ----------
function tint() { // match the chair to the light in the room
  const w = tinted.width = chair.naturalWidth, h = tinted.height = chair.naturalHeight;
  const m = Math.max(...light), a = 1 - Math.min(...light);
  tn.drawImage(chair, 0, 0); tn.globalCompositeOperation = 'source-atop'; tn.fillStyle = `rgba(${light.map(v => v / m * 70 | 0)},${a * .8})`; tn.fillRect(0, 0, w, h); tn.globalCompositeOperation = 'source-over';
}
function readLight(now) {
  if (now - lightAt < 500) return; const first = !lightAt; lightAt = now;
  ty.drawImage(src, 0, 0, 12, 12); const d = ty.getImageData(0, 0, 12, 12).data, a = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let j = 0; j < 3; j++) a[j] += d[i + j] / 144;
  const L = Math.max(8, (a[0] + a[1] + a[2]) / 3), b = cl(.5 + L / 255 * .95, .5, 1);
  light = a.map((v, j) => { const t = cl(b * (1 + .3 * (v / L - 1)), .35, 1); return first ? t : light[j] + (t - light[j]) * .35 }); tint();
}
function drawChair(c, v, ring) {
  const p = toScreen(spot, v); if (p.z < .3 || !tinted.width) return p;
  const w = p.s, h = w * chair.naturalHeight / chair.naturalWidth;
  c.save(); c.translate(p.x, p.y); c.rotate(Math.atan2(basis.r[2], basis.u[2])); c.scale(face, 1);
  c.save(); c.scale(1, .27); const g = c.createRadialGradient(0, 0, w * .12, 0, 0, w * .56);
  g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(.55, 'rgba(0,0,0,.34)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, w * .56, 0, 7); c.fill();
  if (ring) { c.beginPath(); c.arc(0, 0, w * .53, 0, 7); c.restore(); c.lineWidth = 2.5; c.strokeStyle = '#ffc83d'; c.stroke() } else c.restore();
  c.drawImage(tinted, -w * ANCHOR[0], -h * ANCHOR[1], w, h); c.restore(); return p;
}
function loop(now) {
  raf = requestAnimationFrame(loop); if (!src || !natural()[0] || !basis || shot) return;
  const d = Math.min(devicePixelRatio || 1, 2), v = view(), W = Math.round(v.W * d), H = Math.round(v.H * d);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H }
  if (goal) { const m = (a, b) => unit(a.map((x, i) => x + (b[i] - x) * .35)); basis = { r: m(basis.r, goal.r), u: m(basis.u, goal.u), f: m(basis.f, goal.f) } }
  if (!spot) ahead(); const e = held ? .6 : .2; spot = spot.map((x, i) => x + (want[i] - x) * e);
  if (chair.complete && chair.naturalWidth) readLight(now);
  cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, v.W, v.H);
  const p = drawChair(cx, v, held), off = p.z < .3 || p.x < -p.s * .3 || p.x > v.W + p.s * .3 || p.y < 0 || p.y - p.s * .6 > v.H;
  $('camback').hidden = !off;
}

// ---------- Touch, mouse and keyboard ----------
const pts = new Map(); let grab = null, pinch = null, tap = null;
const at = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] };
const regrip = () => {
  const q = [...pts.values()]; grab = pinch = null; held = q.length;
  if (q.length === 1) { const p = toScreen(want, view()); grab = [p.x - q[0][0], p.y - q[0][1]] }
  if (q.length === 2) pinch = [Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]) || 1, size];
};
cv.onpointerdown = e => { if (!basis || !want || pts.size > 1) return; cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, at(e)); tap = pts.size === 1 ? at(e) : null; regrip() };
cv.onpointermove = e => {
  if (!pts.has(e.pointerId)) return; const p = at(e); pts.set(e.pointerId, p);
  if (pinch) { const q = [...pts.values()]; size = cl(pinch[1] * Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]) / pinch[0], .5, 1.8); return }
  if (tap && Math.hypot(p[0] - tap[0], p[1] - tap[1]) < 8) return; tap = null;
  if (grab) want = toFloor(p[0] + grab[0], p[1] + grab[1], view());
};
const drop = e => { if (!pts.delete(e.pointerId)) return; if (tap && e.type === 'pointerup') want = toFloor(...tap, view()); tap = null; regrip() };
cv.onpointerup = cv.onpointercancel = drop;
const zoom = n => size = cl(size + n, .5, 1.8);
cv.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY < 0 ? .05 : -.05) }, { passive: false });
cv.onkeydown = e => {
  const s = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -14], ArrowDown: [0, 14] }[e.key];
  if (s && want) { e.preventDefault(); const v = view(), p = toScreen(want, v); want = toFloor(p.x + s[0], p.y + s[1], v) }
  if (e.key === '+' || e.key === '=') zoom(.08); if (e.key === '-') zoom(-.08); if (e.key === 'f') face *= -1;
};
$('camflip').onclick = () => face *= -1; $('camless').onclick = () => zoom(-.1); $('cammore').onclick = () => zoom(.1); $('camback').onclick = ahead;

// ---------- Opening, messages, closing ----------
let ht = 0;
const hint = t => { $('camhint').textContent = t; $('camhint').classList.add('on'); clearTimeout(ht); ht = setTimeout(() => $('camhint').classList.remove('on'), 6000) };
const state = s => dlg.dataset.s = s; // wait, live, ask, shot
const ask = (title, text) => { state('ask'); $('camt').textContent = title; $('camp').textContent = text };
function stop() {
  run++; stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; src = null;
  removeEventListener('deviceorientation', turned); sensing = false; goal = basis = spot = want = null; lightAt = 0; pts.clear(); grab = pinch = tap = null; held = 0;
}
function begin(source, angle, height) {
  src = source; basis = level(angle); high = height; size = 1; face = 1; $('camback').hidden = true; video.hidden = source !== video; photo.hidden = source === video;
  state('live'); hint('Drag the chair, or tap the floor to place it.'); cv.focus({ preventScroll: true });
}
async function start() {
  stop(); clearShot(); const id = run; state('wait');
  if (!navigator.mediaDevices?.getUserMedia) return ask('The camera is not available here', 'Browsers only allow the camera on a secure (https) page. You can still try the chair on a photo of your room.');
  // iPhones ask separately for motion access, and only right after a tap. The preview also works without it.
  try { await window.DeviceOrientationEvent?.requestPermission?.() } catch { }
  if (id !== run) return;
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    if (id !== run) return s.getTracks().forEach(t => t.stop());
    stream = s; const track = s.getVideoTracks()[0]; mirror = track.getSettings().facingMode !== 'environment'; video.classList.toggle('mir', mirror);
    track.onended = () => { if (id === run) { stop(); ask('The camera stopped', 'Another app may have taken it over. Try again, or use a photo of your room.') } };
    video.srcObject = s; await video.play(); if (id !== run) return;
    begin(video, mirror ? 10 : 20, mirror ? 1.1 : 1.4); addEventListener('deviceorientation', turned);
  } catch (e) {
    if (id !== run) return; stop();
    if (e.name === 'NotAllowedError') ask('Camera access is off', 'Allow the camera for this site in your browser settings and try again, or use a photo of your room.');
    else if (e.name === 'NotFoundError') ask('No camera found', 'You can still try the chair on a photo of your room.');
    else ask('The camera did not start', 'Another app may be using it. Close that app and try again, or use a photo of your room.');
  }
}
document.addEventListener('click', e => { if (!e.target.closest('[data-cam]')) return; if (!dlg.open) dlg.showModal(); if (!raf) raf = requestAnimationFrame(loop); start() });
$('camagain').onclick = start; $('campick').onclick = () => $('camf').click();
$('camf').onchange = e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  stop(); const id = run; mirror = false; URL.revokeObjectURL(roomUrl); roomUrl = URL.createObjectURL(f);
  photo.onload = () => { if (id === run) begin(photo, 18, 1.4) }; photo.onerror = () => { if (id === run) ask('That photo did not open', 'Try a JPG or PNG photo of your room.') }; photo.src = roomUrl;
};
$('camx').onclick = () => dlg.close();
dlg.addEventListener('close', () => { stop(); clearShot(); cancelAnimationFrame(raf); raf = 0 });

// ---------- Photo ----------
function clearShot() { shot = null; URL.revokeObjectURL(shotUrl); shotUrl = ''; $('camo').removeAttribute('src') }
$('camshot').onclick = () => {
  if (!src || !spot) return; const id = run, v = view(), k = cl(1 / v.k, 1, 3), o = document.createElement('canvas'), c = o.getContext('2d'); o.width = v.W * k; o.height = v.H * k;
  c.save(); if (mirror) { c.translate(o.width, 0); c.scale(-1, 1) } c.drawImage(src, (v.w - v.W / v.k) / 2, (v.h - v.H / v.k) / 2, v.W / v.k, v.H / v.k, 0, 0, o.width, o.height); c.restore();
  c.scale(k, k); drawChair(c, v, false);
  try {
    o.toBlob(b => {
      if (!b || id !== run) return; shot = new File([b], 'visioncart-recliner.jpg', { type: 'image/jpeg' }); shotUrl = URL.createObjectURL(b);
      $('camo').src = $('camsave').href = shotUrl; $('camshare').hidden = !navigator.canShare?.({ files: [shot] }); state('shot'); $('camsave').focus() }, 'image/jpeg', .9);
  } catch { hint('Photos can be saved once this page is online. Opened as a file, the browser blocks it.') }
};
$('camshare').onclick = () => navigator.share({ files: [shot] }).catch(() => { });
$('camredo').onclick = () => { clearShot(); state('live'); cv.focus({ preventScroll: true }) };
})();
