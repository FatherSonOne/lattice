// The archive: every keeper and alternate from the album, by movement. Thumbnails load
// lazily; a plate opens in a dialog that returns focus to its thumbnail when it closes.
const [archive, story] = await Promise.all([fetch('archive.json').then(r => r.json()), fetch('story.json').then(r => r.json())]);
const $ = s => document.querySelector(s);
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const grid = $('#grid'), viewer = $('#viewer');
document.querySelectorAll('.status').forEach(n => n.textContent = story.status);
const films = archive.items.filter(i => i.kind === 'film').length;
$('.archive-note').textContent = `${archive.count} plates from the QNTM-Lattice album: ${archive.count - films} stills and ${films} films, grouped under the journey's seven movements. ` +
  `The ${story.scenes.length} plates that appear in the journey are marked. Generator alternates sit beside their keepers; small GIF loops and identical copies are left out.`;
const sceneOf = Object.fromEntries(story.scenes.map(s => [s.id, s]));
let shown = [], opener = null, at = 0;

function label(it) {
  const s = it.scene && sceneOf[it.scene];
  return s ? s.title : it.label.replace(/^(LOOPING|Painterly oil-and-gouache|Extreme macro( of| across| view)?)\s*/i, '').replace(/^./, c => c.toUpperCase());
}
function render(filter) {
  grid.textContent = '';
  shown = [];
  story.movements.forEach((m, k) => {
    const items = archive.items.filter(it => it.movement === k && (filter === 'all' || (filter === 'journey' ? it.scene : it.kind === filter)));
    if (!items.length) return;
    const section = document.createElement('section');
    section.id = 'm-' + (k + 1);
    section.innerHTML = `<h2>${ROMAN[k]} · ${esc(m.title)} <span>${items.length}</span></h2><ul></ul>`;
    const ul = section.querySelector('ul');
    for (const it of items) {
      const n = shown.push(it) - 1;
      ul.insertAdjacentHTML('beforeend', `<li><button type="button" data-n="${n}"><img loading="lazy" decoding="async" src="${it.thumb}" alt="">` +
        `<span class="tag${it.scene ? ' j' : ''}">${it.id}${it.kind === 'film' ? ' · film' : ''}${it.scene ? ' · in journey' : ''}</span>` +
        `<span class="cap-line">${esc(label(it))}</span></button></li>`);
    }
    grid.append(section);
  });
}
function show(n) {
  at = (n + shown.length) % shown.length;
  const it = shown[at], box = viewer.querySelector('.viewer-media');
  box.innerHTML = it.kind === 'film'
    ? `<video src="${it.view}" poster="${it.poster}" muted playsinline loop controls autoplay></video>`
    : `<img src="${it.view}" alt="${esc(label(it))}">`;
  const s = it.scene && sceneOf[it.scene];
  viewer.querySelector('.viewer-meta').innerHTML = `${it.id} · ${it.kind} · group ${it.group}${it.keeper ? ' · keeper' : ' · alternate'}` +
    (s ? ` · <a href="./#${s.n === 1 ? 'opening' : s.id}">scene ${s.n} in the journey</a>` : '');
  viewer.querySelector('h2').textContent = label(it);
}
grid.addEventListener('click', e => {
  const b = e.target.closest('button[data-n]');
  if (!b) return;
  opener = b;
  show(Number(b.dataset.n));
  viewer.showModal();
});
viewer.querySelector('.close').onclick = () => viewer.close();
viewer.querySelector('.prev').onclick = () => show(at - 1);
viewer.querySelector('.next').onclick = () => show(at + 1);
viewer.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') show(at - 1); if (e.key === 'ArrowRight') show(at + 1); });
viewer.addEventListener('click', e => { if (e.target === viewer) viewer.close(); });
viewer.addEventListener('close', () => { viewer.querySelector('.viewer-media').textContent = ''; opener?.focus(); });
document.querySelectorAll('[data-filter]').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('[data-filter]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
  render(b.dataset.filter);
}));
render('all');

// ---- Sticky card stack: one card per movement. Each card sticks as the next slides over it,
// and the one underneath recedes. Layout is plain position: sticky; the recede is a small
// scroll-linked transform (no smoothing, native scroll). Reduced motion keeps a plain list.
const stack = $('#stack');
const reducedQuery = matchMedia('(prefers-reduced-motion: reduce)');
story.movements.forEach((m, k) => {
  const scenes = story.scenes.filter(s => s.movement === k);
  const lead = scenes.find(s => s.media.kind === 'still') || scenes[0];
  const plate = lead.media.kind === 'film' ? lead.media.poster : lead.media.src;
  const count = archive.items.filter(it => it.movement === k).length;
  stack.insertAdjacentHTML('beforeend', `<li class="card" style="--i:${k}"><a href="#m-${k + 1}">` +
    `<img src="${plate}" alt="" loading="${k < 2 ? 'eager' : 'lazy'}" decoding="async">` +
    `<span class="card-body"><small>Movement ${ROMAN[k]} · ${scenes.length} scenes · ${count} plates</small>` +
    `<strong>${esc(m.title)}</strong><span class="job">${esc(m.job)}</span><span class="go">See the plates →</span></span></a></li>`);
});
const cards = [...stack.children];
let ticking = false;
function recede() {
  ticking = false;
  const h = innerHeight;
  cards.forEach((card, i) => {
    const next = cards[i + 1];
    if (!next || reducedQuery.matches) { card.style.removeProperty('--p'); return; }
    const top = next.getBoundingClientRect().top;
    const p = Math.min(1, Math.max(0, (h * .78 - top) / (h * .54)));
    card.style.setProperty('--p', p.toFixed(3));
  });
}
const ask = () => { if (!ticking) { ticking = true; requestAnimationFrame(recede); } };
addEventListener('scroll', ask, { passive: true });
addEventListener('resize', ask);
reducedQuery.addEventListener('change', ask);
recede();
