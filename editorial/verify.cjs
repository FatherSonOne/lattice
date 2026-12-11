// Browser checks for Lattice. Run against a static server that answers byte ranges:
//   node preview.cjs & node editorial/verify.cjs [http://127.0.0.1:4790/]
// Uses the Playwright that ships with the environment (require('playwright')).
// Screenshots go to $TMPDIR/lattice-verification. Exit code 1 on any failed check.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.resolve(__dirname, '..');
const BASE = process.argv[2] || 'http://127.0.0.1:4790/';
const OUT = path.join(os.tmpdir(), 'lattice-verification'); fs.mkdirSync(OUT, { recursive: true });
const story = JSON.parse(fs.readFileSync(path.join(ROOT, 'story.json'), 'utf8'));
const archive = JSON.parse(fs.readFileSync(path.join(ROOT, 'archive.json'), 'utf8'));
const results = []; let failed = 0;
const check = (ok, msg) => { results.push((ok ? 'PASS ' : 'FAIL ') + msg); if (!ok) failed++; };
const lum = hex => { const c = hex.match(/\w\w/g).map(h => parseInt(h, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; };
const BONE = lum('efdcc8');

async function page(browser, opts) {
  const ctx = await browser.newContext(opts);
  const p = await ctx.newPage();
  p.errors = []; p.bad = [];
  p.on('console', m => m.type() === 'error' && p.errors.push(m.text()));
  p.on('pageerror', e => p.errors.push(String(e)));
  p.on('response', r => { if (r.status() >= 400) p.bad.push(r.status() + ' ' + r.url()); });
  return p;
}

(async () => {
  // 1. Every file the manifests name exists on disk and is served.
  const files = new Set();
  for (const s of story.scenes) for (const k of ['src', 'poster', 'sm']) if (s.media[k]) files.add(s.media[k]);
  for (const a of archive.items || archive) for (const k of ['src', 'poster', 'sm']) if (a[k]) files.add(a[k]);
  const missing = [...files].filter(f => !fs.existsSync(path.join(ROOT, f)));
  check(!missing.length, `All ${files.size} manifest media files exist (${missing.slice(0, 3).join(', ')})`);
  const sample = [...files].filter((_, i) => i % 25 === 0).concat(['story.json', 'archive.json', 'archive.html', 'motion/index.html']);
  const codes = await Promise.all(sample.map(f => fetch(BASE + f, { method: 'HEAD' }).then(r => r.status)));
  check(codes.every(c => c === 200), `Sample of ${sample.length} URLs return 200`);
  const film = story.scenes.find(s => s.media.kind === 'film').media.src;
  const range = await fetch(BASE + film, { headers: { Range: 'bytes=0-1023' } });
  check(range.status === 206, 'MP4 answers a range request with 206');

  const browser = await chromium.launch();
  for (const [name, vp, reduced] of [
    ['desktop', { width: 1440, height: 900 }, false],
    ['desktop-reduced', { width: 1440, height: 900 }, true],
    ['phone-portrait', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, false],
    ['phone-landscape', { width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, false],
    ['phone-reduced', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }, true],
  ]) {
    const p = await page(browser, { viewport: vp, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: 1, reducedMotion: reduced ? 'reduce' : 'no-preference' });
    // Bytes actually received before the reader moves (CDP counts partial range reads honestly).
    const cdp = await p.context().newCDPSession(p); await cdp.send('Network.enable');
    let bytes = 0; const sizer = e => { bytes += e.dataLength; };
    cdp.on('Network.dataReceived', sizer);
    await p.goto(BASE, { waitUntil: 'load' }); await p.waitForTimeout(2500);
    cdp.off('Network.dataReceived', sizer);
    if (name === 'desktop' || name === 'phone-portrait') check(bytes < 1.5e6, `${name}: first screen ${(bytes / 1e6).toFixed(2)} MB < 1.5 MB`);
    await p.screenshot({ path: path.join(OUT, name + '-cover.jpg'), quality: 60, type: 'jpeg' });
    check(await p.evaluate(() => document.documentElement.classList.contains('reduced')) === reduced, `${name}: reduced route = ${reduced}`);
    // Every scene marker is reachable through its hash, and lands on that scene.
    let wrong = [];
    for (const s of story.scenes) {
      if (s.n === 1) continue;
      await p.evaluate(id => { location.hash = id; }, s.id); await p.waitForTimeout(reduced ? 60 : 120);
      const on = await p.evaluate(() => __lattice.locate(scrollY));
      if (on !== s.n - 1) wrong.push(s.n + '→' + (on + 1));
      if (s.n % 9 === 0) await p.screenshot({ path: path.join(OUT, `${name}-s${String(s.n).padStart(2, '0')}.jpg`), quality: 55, type: 'jpeg' });
    }
    check(!wrong.length, `${name}: all ${story.scenes.length - 1} scene links land on their scene ${wrong.slice(0, 5).join(' ')}`);
    // Autoscroll: starts, a wheel pauses it.
    await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(300);
    await p.click('#autoscroll'); await p.waitForTimeout(reduced ? 9500 : 2500);
    const moved = await p.evaluate(() => scrollY);
    check(moved > 0, `${name}: autoscroll moves (${Math.round(moved)} px)`);
    check(await p.isVisible('#pause-float'), `${name}: floating Pause shows while playing`);
    await p.mouse.wheel(0, 40); await p.waitForTimeout(400);
    const a = await p.evaluate(() => scrollY); await p.waitForTimeout(1200); const b = await p.evaluate(() => scrollY);
    check(Math.abs(b - a) < 2 && (await p.textContent('#autoscroll')).includes('Autoscroll'), `${name}: wheel input pauses autoscroll`);
    // Replay at the end.
    await p.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(500);
    check((await p.textContent('#autoscroll')).includes('Replay'), `${name}: link reads Replay at the end`);
    await p.screenshot({ path: path.join(OUT, name + '-closing.jpg'), quality: 55, type: 'jpeg' });
    await p.click('#autoscroll'); await p.waitForTimeout(600);
    check(await p.evaluate(() => scrollY < innerHeight * 2), `${name}: Replay returns to the opening`);
    await p.click('#autoscroll'); await p.waitForTimeout(200);
    // Dialogs: index, text, Explore. Each closes with Esc and returns focus.
    for (const [trig, dlg] of [['#index-open', '#index'], ['#text-open', '#text'], ['.explore-trigger', '#explore-panel']]) {
      await p.evaluate(() => scrollTo(0, 0)); await p.waitForTimeout(150);
      await p.click(trig); await p.waitForTimeout(500);
      const open = await p.evaluate(d => document.querySelector(d)?.open, dlg);
      await p.keyboard.press('Escape'); await p.waitForTimeout(600);
      const focus = await p.evaluate(t => document.activeElement === document.querySelector(t), trig);
      check(open && focus, `${name}: ${dlg} opens, closes with Esc, focus returns`);
    }
    await p.click('#index-open'); await p.waitForTimeout(300);
    await p.click('#index a[href="#movement-4"]'); await p.waitForTimeout(500);
    check(await p.evaluate(() => location.hash === '#movement-4'), `${name}: index movement link jumps`);
    // Captions: worst-frame contrast of Bone text over what sits behind it (desktop only).
    if (name === 'desktop' || name === 'phone-portrait') {
      const worst = [];
      for (const s of story.scenes) {
        await p.evaluate(id => { location.hash = id === 'opening' ? '' : id; }, s.n === 1 ? 'opening' : s.id);
        if (s.n === 1) await p.evaluate(() => scrollTo(0, innerHeight * 3));
        await p.waitForTimeout(250);
        const box = await p.evaluate(() => { const x = __lattice.shots[__lattice.locate(scrollY)], c = x.caption.querySelector('.line'); if (getComputedStyle(x.caption).visibility === 'hidden' || +getComputedStyle(x.caption).opacity < .5) return null; const r = c.getBoundingClientRect(); document.querySelector('.captions').style.visibility = 'hidden'; return { x: r.x, y: r.y, width: r.width, height: r.height }; });
        if (!box) { worst.push([s.n, 0]); continue; }
        const buf = await p.screenshot({ clip: box, type: 'png' });
        await p.evaluate(() => { document.querySelector('.captions').style.visibility = ''; });
        const L = await p.evaluate(async b64 => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; const ls = []; for (let i = 0; i < d.length; i += 16) { const f = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; ls.push(.2126 * f(d[i]) + .7152 * f(d[i + 1]) + .0722 * f(d[i + 2])); } ls.sort((a, b) => a - b); return ls[Math.floor(ls.length * .9)]; }, buf.toString('base64'));
        worst.push([s.n, (BONE + .05) / (L + .05)]);
      }
      worst.sort((a, b) => a[1] - b[1]);
      fs.writeFileSync(path.join(OUT, name + '-contrast.json'), JSON.stringify(worst));
      check(worst[0][1] >= 3, `${name}: caption contrast, worst scene ${worst[0][0]} at ${worst[0][1].toFixed(2)}:1 (90th-percentile background; large text needs 3:1)`);
    }
    check(!p.errors.length, `${name}: no console errors ${p.errors.slice(0, 2).join(' | ')}`);
    check(!p.bad.length, `${name}: no failed requests ${p.bad.slice(0, 2).join(' | ')}`);
    await p.context().close();
  }
  // Archive page and the HyperFrames composition.
  const ar = await page(browser, { viewport: { width: 1440, height: 900 } });
  await ar.goto(BASE + 'archive.html'); await ar.waitForTimeout(1200);
  const tiles = await ar.evaluate(() => document.querySelectorAll('main li button, section ul li').length);
  check(tiles >= 300, `archive: ${tiles} tiles`);
  await ar.screenshot({ path: path.join(OUT, 'archive.jpg'), quality: 55, type: 'jpeg' });
  check(!ar.errors.length && !ar.bad.length, `archive: no console errors or failed requests ${ar.errors.concat(ar.bad).slice(0, 2).join(' | ')}`);
  const mo = await page(browser, { viewport: { width: 1920, height: 1080 } });
  await mo.goto(BASE + 'motion/index.html'); await mo.waitForTimeout(1500);
  const tl = await mo.evaluate(() => window.__timelines?.lattice?.duration());
  check(tl > 300, `motion: composition timeline ${tl?.toFixed(1)} s`);
  check(!mo.errors.length, 'motion: no console errors');
  await browser.close();
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed}/${results.length} passed. Screenshots: ${OUT}`);
  process.exit(failed ? 1 : 0);
})();
