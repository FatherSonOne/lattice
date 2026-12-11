import { installScrollControls } from './scroll-controls.js';
import { installVoice } from './voice.js';

// story.json owns the story: order, captions, transitions, framing and palette.
const story = await fetch('story.json').then(r => r.json());
const $ = s => document.querySelector(s);
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'];
const stage = $('#stage'), shotsEl = $('.shots'), capsEl = $('.captions'), track = $('#track'), cover = $('.cover');
const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
const portrait = matchMedia('(orientation: portrait)');
const { plan, duration } = latticeChoreography.schedule(story);
const SVH = story.timing.svhPerSecond;
let reduced = reducedQuery.matches, layout = [], scheduled = false, current = -1, native = null;
let timeline = null;

const movementName = m => 'Movement ' + ROMAN[m] + ' · ' + story.movements[m].title;

// ---- Build the stage, the markers, the index and the text version from the manifest.
$('.logline').textContent = story.logline;
document.querySelectorAll('.status').forEach(n => n.textContent = story.status);
const shots = plan.map((q, i) => {
  const s = q.s;
  const shot = document.createElement('div');
  shot.className = 'shot';
  shot.dataset.enter = s.enter;
  shot.style.zIndex = i + 1;
  shot.innerHTML = '<div class="amb"></div><div class="frame"><div class="lens"><div class="cam"></div></div></div>';
  shotsEl.append(shot);
  const nextExploded = plan[i + 1]?.s.enter === 'exploded';
  const strips = [];
  if (nextExploded) {
    for (let k = 0; k < 6; k++) {
      const strip = document.createElement('div');
      strip.className = 'strip';
      strip.style.clipPath = `inset(${(k * 100 / 6).toFixed(3)}% 0 ${(100 - (k + 1) * 100 / 6).toFixed(3)}% 0)`;
      shot.querySelector('.frame').append(strip);
      strips.push(strip);
    }
  }
  const caption = document.createElement('div');
  caption.className = 'cap';
  caption.dataset.scene = s.id;
  caption.innerHTML = '<p class="eyebrow">' + esc(movementName(s.movement)) + '<span class="num">' + String(s.n).padStart(2, '0') + '</span></p><p class="line">' + esc(s.caption) + '</p>';
  capsEl.append(caption);
  const marker = i ? document.createElement('section') : $('#opening');
  marker.id = i ? s.id : 'opening';
  marker.classList.add('marker');
  marker.dataset.movement = s.movement;
  marker.insertAdjacentHTML('beforeend', '<div class="sr"><h2>' + esc(s.title) + '</h2><p>' + esc(s.caption) + '</p></div>');
  if (i && s.movement !== plan[i - 1].s.movement) marker.insertAdjacentHTML('afterbegin', '<span class="movement-anchor" id="movement-' + (s.movement + 1) + '"></span>');
  if (i) track.append(marker);
  return { q, s, shot, lens: shot.querySelector('.lens'), cam: shot.querySelector('.cam'), amb: shot.querySelector('.amb'), frame: shot.querySelector('.frame'), strips, caption, marker, media: null };
});
$('#opening').insertAdjacentHTML('afterbegin', '<span class="movement-anchor" id="movement-1"></span>');

const indexList = $('.index-list'), textBody = $('.text-body');
story.movements.forEach((m, k) => {
  const scenes = shots.filter(x => x.s.movement === k);
  indexList.insertAdjacentHTML('beforeend', '<section><h3><a href="#movement-' + (k + 1) + '">' + esc(ROMAN[k] + ' · ' + m.title) + '</a></h3><ol>' +
    scenes.map(x => '<li><a href="#' + (x.q.i ? x.s.id : 'opening') + '"><span>' + String(x.s.n).padStart(2, '0') + '</span>' + esc(x.s.title) + '</a></li>').join('') + '</ol></section>');
  textBody.insertAdjacentHTML('beforeend', '<section><h3>' + esc(ROMAN[k] + '. ' + m.title) + '</h3>' +
    scenes.map(x => '<p>' + esc(x.s.caption) + ' <span class="plate">(' + esc(x.s.title) + ')</span></p>').join('') + '</section>');
});
textBody.insertAdjacentHTML('afterbegin', '<p class="text-lede">' + esc(story.logline) + '</p>');
for (const c of story.palette) {
  $('#swatches').insertAdjacentHTML('beforeend', '<div><i style="background:' + c.hex + '"></i><b>' + esc(c.name) + '</b><code>' + c.hex + ' · ' + esc(c.role) + '</code></div>');
}

// ---- Framing: show nearly the whole picture (at most 8% cropped on desktop, about 70% of
// the width on upright phones) over a blurred wash of itself, keeping the focus point in view.
function frameShot(x) {
  const W = innerWidth, H = innerHeight, a = x.s.media.w / x.s.media.h;
  const f = portrait.matches && W < 820 ? x.s.framing.phone : x.s.framing.desktop;
  const coverW = Math.max(W, H * a), containW = Math.min(W, H * a);
  const allow = f.fit === 'panorama' ? (portrait.matches ? 1.15 : 1) : (portrait.matches && W < 820 ? 1.43 : 1.087);
  const w = Math.min(coverW, containW * allow), h = w / a;
  const left = clamp(W / 2 - w * f.x / 100, W - w, 0), top = clamp(H / 2 - h * (f.y ?? 50) / 100, H - h, 0);
  x.frame.style.cssText = `width:${w.toFixed(1)}px;height:${h.toFixed(1)}px;left:${(w <= W ? (W - w) / 2 : left).toFixed(1)}px;top:${(h <= H ? (H - h) / 2 : top).toFixed(1)}px`;
  x.shot.classList.toggle('framed', w < W - 1 || h < H - 1);
}

// ---- Lazy media: keep the previous, current and next two scenes decoded; drop the rest.
// Until the reader first moves, films show their posters only, so the first screen stays light.
let warm = false;
function warmUp() {
  if (warm) return;
  warm = true;
  for (const x of shots) if (x.media && x.s.media.kind === 'film') unload(x);
  if (current >= 0) window_(current);
}
function load(x) {
  if (x.media) return;
  const m = x.s.media, film = m.kind === 'film' && !reduced && warm;
  x.amb.style.backgroundImage = 'url("' + m.sm + '")';
  const el = document.createElement(film ? 'video' : 'img');
  el.className = 'media';
  el.setAttribute('aria-hidden', 'true');
  if (film) {
    Object.assign(el, { muted: true, playsInline: true, preload: 'auto', poster: m.poster, loop: false });
    el.addEventListener('ended', () => { if (native === x) native = null; });
    el.src = m.src;
  } else {
    el.alt = ''; el.decoding = 'async';
    el.src = m.kind === 'film' ? m.poster : m.src;
  }
  x.cam.append(el);
  for (const strip of x.strips) strip.innerHTML = '<img alt="" src="' + (m.kind === 'film' ? m.poster : m.src) + '">';
  x.media = el;
}
function unload(x) {
  if (!x.media) return;
  if (x.media.tagName === 'VIDEO') { x.media.pause(); x.media.removeAttribute('src'); x.media.load(); }
  x.media.remove(); x.media = null;
  for (const strip of x.strips) strip.textContent = '';
  if (native === x) native = null;
}
function window_(i) {
  shots.forEach((x, k) => (k >= i - 1 && k <= i + (warm ? 2 : 1)) ? load(x) : unload(x));
}

// ---- Scroll <-> story time. Each marker is its scene's length in story seconds.
function measure() {
  for (const x of shots) {
    x.marker.style.height = reduced ? '' : (x.q.length * SVH).toFixed(2) + 'svh';
    frameShot(x);
  }
  layout = shots.map(x => ({ top: x.marker.getBoundingClientRect().top + scrollY, height: x.marker.offsetHeight }));
  request();
}
function locate(y) { const i = layout.findIndex(l => y < l.top + l.height); return i < 0 ? shots.length - 1 : i; }
function timeAt(y) {
  const i = locate(y), l = layout[i];
  return shots[i].q.start + shots[i].q.length * clamp((y - l.top) / l.height);
}
function yAt(t) {
  const i = Math.max(0, plan.findIndex(q => t < q.start + q.length));
  const q = plan[i], l = layout[i];
  return l.top + l.height * clamp((t - q.start) / q.length);
}

function syncFilms(t) {
  for (const x of shots) {
    const v = x.media;
    if (!v || v.tagName !== 'VIDEO' || native === x || v.readyState < 1 || v.seeking) continue;
    const desired = clamp(t - x.q.start, 0, x.s.media.duration - .05);
    if (Math.abs(v.currentTime - desired) > .04) v.currentTime = desired;
  }
}

function draw() {
  scheduled = false;
  if (!layout.length) return;
  const y = scrollY, i = locate(y);
  if (i !== current) { current = i; window_(i); }
  $('.mast').classList.toggle('solid', y > innerHeight * .6);
  controls.sync();
  if (reduced) {
    shots.forEach((x, k) => { x.shot.classList.toggle('on', k === i); x.caption.classList.toggle('on', k === i && (k > 0 || y > layout[0].height * .35)); });
    cover.classList.toggle('on', i === 0 && y < layout[0].height * .35);
    voice?.update(i, i > 0 || y > layout[0].height * .35);
    return;
  }
  const t = timeAt(y);
  timeline.time(t, false);
  cover.inert = t > 3.6;
  syncFilms(t);
  const q = shots[i].q;
  voice?.update(i, t >= q.start + q.settle && t < q.start + q.length);
}
function request() { if (!scheduled) { scheduled = true; requestAnimationFrame(draw); } }

// Autoscroll: films play natively and the page follows their playhead; elsewhere story time
// runs at 1x, which moves about one viewport every 7 s.
function nextPosition(y, elapsed) {
  const t = timeAt(y), i = locate(y), x = shots[i];
  if (voice?.holds(i, t)) return y;
  const local = t - x.q.start;
  const v = x.media;
  if (v && v.tagName === 'VIDEO' && local >= 0 && local < x.s.media.duration - .12 && v.readyState >= 2) {
    if (native !== x) {
      if (native?.media) native.media.pause();
      native = x; v.currentTime = local; v.play().catch(() => { native = null; });
    }
    if (native === x && !v.paused) return Math.max(y, yAt(x.q.start + v.currentTime));
  } else if (native) { native.media?.pause(); native = null; }
  return yAt(t + elapsed / 1000);
}
const voice = installVoice({ story, plan, reducedNow: () => reduced });
const controls = installScrollControls({
  positionName(y) {
    if (y >= $('#closing').offsetTop - innerHeight * .5) return ['The end', 'The palette'];
    const x = shots[locate(y)];
    return [movementName(x.s.movement), x.s.title];
  },
  nextPosition,
  stepStops: () => layout.map(l => l.top).concat($('#closing').offsetTop),
  isReduced: () => reduced,
  onStop() { if (native?.media) native.media.pause(); native = null; request(); }
});

function build() {
  if (timeline) { timeline.progress(0).kill(); }
  gsap.set(shots.flatMap(x => [x.shot, x.lens, x.cam, x.caption, ...x.strips]), { clearProps: 'all' });
  gsap.set(cover, { clearProps: 'all' });
  shots.forEach(x => {
    x.shot.style.zIndex = x.q.i + 1;
    x.strips.forEach((strip, k) => strip.style.clipPath = `inset(${(k * 100 / 6).toFixed(3)}% 0 ${(100 - (k + 1) * 100 / 6).toFixed(3)}% 0)`);
  });
  if (reduced) { timeline = null; return; }
  timeline = gsap.timeline({ paused: true });
  latticeChoreography.author(timeline, story, i => shots[i], cover);
}
function setMode() {
  const keep = layout.length ? shots[locate(scrollY)] : null;
  controls.stop();
  reduced = reducedQuery.matches;
  document.documentElement.classList.toggle('reduced', reduced);
  shots.forEach(unload); current = -1;
  build();
  measure();
  if (keep && keep.q.i) keep.marker.scrollIntoView();
  request();
}
function jump() {
  const node = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (!node) return;
  const marker = node.closest('.marker');
  if (!marker) return;
  const x = shots.find(v => v.marker === marker);
  const l = layout[x.q.i];
  // Land with the picture settled and its caption up.
  scrollTo(0, Math.ceil(reduced || !x.q.i ? l.top : l.top + l.height * clamp((x.q.settle + .7) / x.q.length)) + 1);
  request();
}

$('.cover .enter').addEventListener('click', event => {
  event.preventDefault();
  if (!reduced) scrollTo(0, yAt(shots[0].q.settle - .3));
  else scrollTo(0, layout[1].top);
  if (!controls.playing) $('#autoscroll').click();
});
for (const [open, id] of [['#index-open', '#index'], ['#text-open', '#text']]) {
  const dialog = $(id), trigger = $(open);
  trigger.addEventListener('click', () => { controls.stop(); dialog.showModal(); });
  dialog.querySelector('.close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => {
    if (e.target === dialog) dialog.close();
    const a = e.target.closest('a');
    if (a) { dialog.close(); if (a.hash === location.hash) requestAnimationFrame(jump); }
  });
  dialog.addEventListener('close', () => trigger.focus());
}
reducedQuery.addEventListener('change', setMode);
portrait.addEventListener('change', () => { controls.stop(); measure(); });
addEventListener('resize', measure);
addEventListener('scroll', () => { if (scrollY > 2) warmUp(); request(); }, { passive: true });
$('#autoscroll').addEventListener('click', warmUp);
addEventListener('hashchange', jump);
setMode();
if (location.hash) requestAnimationFrame(jump);
window.__lattice = { plan, duration, timeAt, yAt, shots, locate };
dispatchEvent(new Event('lattice:ready'));
