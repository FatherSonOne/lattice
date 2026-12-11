/* Caption lettering, shared by the scroll-driven page and the HyperFrames composition.
   A soft rise and fade, word by word; the whole reveal takes under 600 ms of story time. */
(() => {
  function split(node) {
    const line = node.querySelector('.line');
    if (!line || line.dataset.split) return line ? [...line.querySelectorAll('.w')] : [];
    const words = line.textContent.trim().split(/\s+/);
    line.textContent = '';
    words.forEach((word, i) => {
      const span = document.createElement('span');
      span.className = 'w';
      span.textContent = word;
      line.append(span);
      if (i < words.length - 1) line.append(' ');
    });
    line.dataset.split = '1';
    return [...line.querySelectorAll('.w')];
  }

  // start/duration are story seconds. The caption is fully gone by start + duration.
  function letter(timeline, node, start, duration) {
    const words = split(node);
    const enter = Math.min(.5, duration * .2);
    const leave = Math.min(.45, duration * .18);
    const stagger = words.length > 1 ? Math.min(.035, .55 / words.length) : 0;
    timeline.fromTo(node, { autoAlpha: 0 }, { autoAlpha: 1, duration: .01, immediateRender: false }, start);
    timeline.fromTo(node.querySelector('.eyebrow'), { opacity: 0, y: 6 }, {
      opacity: 1, y: 0, duration: enter, ease: 'sine.out', immediateRender: false
    }, start);
    timeline.fromTo(words, { opacity: 0, y: 9 }, {
      opacity: 1, y: 0, duration: enter, ease: 'sine.out', stagger, immediateRender: false
    }, start + .06);
    timeline.to(node, { autoAlpha: 0, y: -5, duration: leave, ease: 'sine.inOut' }, start + duration - leave);
    return timeline;
  }

  window.latticeLettering = { split, letter };
})();
