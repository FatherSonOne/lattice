/* Lattice choreography: one set of camera cues and transitions, read from story.json,
   authored onto a GSAP timeline in story seconds. The scroll page drives that timeline
   from the native scroll position; the HyperFrames composition plays it. */
(() => {
  // [scale, xPercent, yPercent] at the start and end of a scene, about the scene's focus point.
  const camera = {
    push:  { from: [1.02, 0, 0],    to: [1.12, 0, 0],    ease: 'sine.inOut' },
    pull:  { from: [1.12, 0, 0],    to: [1.02, 0, 0],    ease: 'sine.inOut' },
    drift: { from: [1.07, -1.6, 0], to: [1.07, 1.6, 0],  ease: 'none' },
    hold:  { from: [1.03, 0, 0],    to: [1.055, 0, 0],   ease: 'none' },
    pan:   { from: [1.09, 2.6, 0],  to: [1.09, -2.6, 0], ease: 'sine.inOut' }
  };
  const pct = ([x, y]) => (x * 100).toFixed(1) + '% ' + (y * 100).toFixed(1) + '%';

  // Story seconds for every scene: when it starts, how long its picture takes to arrive,
  // and how long it lasts before the next one begins to arrive.
  function schedule(story) {
    const T = story.timing;
    let clock = 0;
    const plan = story.scenes.map((s, i) => {
      const enter = T.enter[s.enter] ?? 1.2;
      const film = s.media.kind === 'film';
      const length = film ? s.media.duration + s.dwell : enter + T.stillBody + s.dwell;
      const settle = i === 0 ? 4.4 : enter * .85;           // the opening waits for the cover to lift
      const q = { s, i, start: clock, enter, length, film, settle };
      clock += length;
      return q;
    });
    plan.forEach((q, i) => { q.exit = (plan[i + 1]?.enter ?? 1.4); });
    return { plan, duration: clock };
  }

  function cameraMove(tl, q, cam) {
    const cue = camera[q.s.move] ?? camera.hold;
    const origin = pct(q.s.focus);
    tl.fromTo(cam, { scale: cue.from[0], xPercent: cue.from[1], yPercent: cue.from[2], transformOrigin: origin }, {
      scale: cue.to[0], xPercent: cue.to[1], yPercent: cue.to[2], transformOrigin: origin,
      duration: q.length + q.exit, ease: cue.ease, immediateRender: q.i === 0
    }, q.start);
  }

  function enter(tl, q, prev, el, prevEl) {
    const { start, enter: E, s } = q;
    const join = s.join ?? { from: s.focus, to: s.focus };
    const at = pct(join.to);
    switch (s.enter) {
      case 'through':
        // Push into the opening of the outgoing picture while the next world opens from that point,
        // inside a feathered circle.
        tl.fromTo(prevEl.lens, { scale: 1, transformOrigin: pct(join.from) }, {
          scale: 2.6, transformOrigin: pct(join.from), duration: E, ease: 'power2.in', immediateRender: false }, start);
        tl.fromTo(el.shot, { autoAlpha: 1, '--r': '0%', '--jx': (join.to[0] * 100) + '%', '--jy': (join.to[1] * 100) + '%' }, {
          '--r': '190%', duration: E, ease: 'power2.in', immediateRender: false }, start);
        tl.fromTo(el.lens, { scale: 1.4, transformOrigin: at }, {
          scale: 1, duration: E, ease: 'power2.out', immediateRender: false }, start);
        tl.set(prevEl.lens, { scale: 1 }, start + E * 1.12 + .01);
        break;
      case 'morph': {
        // Lay the incoming landmark over the outgoing one, then let it settle, feathered along a soft edge.
        const dx = (join.from[0] - join.to[0]) * 100, dy = (join.from[1] - join.to[1]) * 100;
        tl.fromTo(el.shot, { autoAlpha: 0, '--r': '0%', '--jx': (join.from[0] * 100) + '%', '--jy': (join.from[1] * 100) + '%' }, {
          autoAlpha: 1, '--r': '190%', duration: E, ease: 'sine.inOut', immediateRender: false }, start);
        tl.fromTo(el.lens, { scale: 1.16, xPercent: dx * .4, yPercent: dy * .4, transformOrigin: at }, {
          scale: 1, xPercent: 0, yPercent: 0, duration: E * 1.1, ease: 'sine.out', immediateRender: false }, start);
        tl.fromTo(prevEl.lens, { scale: 1, transformOrigin: pct(join.from) }, {
          scale: 1.06, duration: E, ease: 'sine.in', immediateRender: false }, start);
        tl.set(prevEl.lens, { scale: 1 }, start + E + .01);
        break;
      }
      case 'exploded': {
        // The outgoing picture breaks into bands that spread apart and fall away into depth.
        const strips = prevEl.strips ?? [];
        tl.set(strips, { autoAlpha: 1 }, start);
        tl.set(prevEl.lens, { autoAlpha: 0 }, start + .01);
        strips.forEach((strip, k) => {
          const off = k - (strips.length - 1) / 2;
          tl.fromTo(strip, { yPercent: 0, xPercent: 0, scale: 1, rotation: 0 }, {
            yPercent: off * 22, xPercent: (k % 2 ? 1 : -1) * 6, scale: .82 + .05 * Math.abs(off), rotation: off * 1.4,
            duration: E, ease: 'power2.inOut', immediateRender: false }, start + Math.abs(off) * .05);
          tl.to(strip, { autoAlpha: 0, duration: E * .45, ease: 'sine.in' }, start + E * .5);
        });
        tl.fromTo(el.shot, { autoAlpha: 0 }, { autoAlpha: 1, duration: E * .7, ease: 'sine.inOut', immediateRender: false }, start + E * .25);
        tl.fromTo(el.lens, { scale: 1.3, transformOrigin: at }, { scale: 1, duration: E, ease: 'power2.out', immediateRender: false }, start);
        tl.set(prevEl.lens, { autoAlpha: 1 }, start + E + .02);
        tl.set(strips, { autoAlpha: 0 }, start + E + .02);
        break;
      }
      case 'cover':
        tl.set(el.shot, { autoAlpha: 1 }, 0);
        break;
      default:
        tl.fromTo(el.shot, { autoAlpha: 0 }, { autoAlpha: 1, duration: E, ease: 'sine.inOut', immediateRender: false }, start);
    }
  }

  // els(i) returns { shot, lens, cam, caption, strips } for scene i; cover is optional.
  function author(tl, story, els, cover) {
    const { plan, duration } = schedule(story);
    plan.forEach((q, i) => {
      const el = els(i), prev = i ? els(i - 1) : null;
      if (i) gsap.set(el.shot, { autoAlpha: 0 });
      enter(tl, q, plan[i - 1], el, prev ? prev : null);
      cameraMove(tl, q, el.cam);
      // Once the next picture has fully arrived, this one leaves the stage.
      if (i < plan.length - 1) tl.set(el.shot, { autoAlpha: 0 }, q.start + q.length + q.exit + .05);
      const capStart = q.start + q.settle;
      window.latticeLettering.letter(tl, el.caption, capStart, q.start + q.length - capStart);
    });
    if (cover) {
      tl.fromTo(cover, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -14, duration: 1.1, ease: 'sine.inOut', immediateRender: false }, 3.1);
    }
    tl.to({}, { duration }, 0);
    return { plan, duration };
  }

  window.latticeChoreography = { camera, schedule, author };
})();
