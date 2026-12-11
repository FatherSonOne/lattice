// Autoscroll, the scrub rail and back-to-top. The document's native scroll position stays
// the single source of truth: autoscroll only calls scrollTo, and any wheel, touch, key or
// pointer input hands control straight back to the reader.
export function installScrollControls({ positionName, nextPosition, stepStops, isReduced, onStop }) {
  const slider = document.querySelector('#journey-scrub');
  const rail = document.querySelector('.journey-rail');
  const label = rail.querySelector('output span');
  const group = rail.querySelector('output small');
  const backToTop = rail.querySelector('#back-to-top');
  const link = document.querySelector('#autoscroll');
  const pause = document.querySelector('#pause-float');
  const maximum = () => Math.max(0, document.documentElement.scrollHeight - innerHeight);
  let playing = false, frame = 0, previous = 0, reading = 0, playhead = 0;

  function sync() {
    const max = maximum();
    const y = Math.min(max, Math.max(0, scrollY));
    const [movement, name] = positionName(y);
    slider.max = max;
    slider.value = Math.round(y);
    slider.setAttribute('aria-valuetext', name + ', ' + Math.round(y / (max || 1) * 100) + '%');
    label.textContent = name;
    group.textContent = movement;
    backToTop.hidden = y < innerHeight * .5;
    if (!playing) link.textContent = y >= max - 1 ? 'Replay journey' : 'Autoscroll journey';
  }

  function stop() {
    if (playing) onStop();
    playing = false;
    cancelAnimationFrame(frame);
    link.removeAttribute('data-playing');
    pause.hidden = true;
    sync();
  }

  function advance(time) {
    if (!playing) return;
    const elapsed = previous ? Math.min(time - previous, 80) : 0;
    previous = time;
    const max = maximum();
    if (isReduced()) {
      // One scene at a time: hold each still for reading, then step.
      reading += elapsed;
      if (reading >= 8800) {
        const next = stepStops().find(y => y > scrollY + 2);
        scrollTo(0, Math.min(next ?? max, max));
        reading = 0;
      }
    } else {
      playhead = Math.min(max, nextPosition(playhead, elapsed));
      scrollTo(0, playhead);
    }
    if (scrollY >= max - 1) { scrollTo(0, max); stop(); }
    else frame = requestAnimationFrame(advance);
  }

  function start() {
    if (scrollY >= maximum() - 1) scrollTo(0, 0);
    playhead = scrollY;
    previous = reading = 0;
    playing = true;
    link.textContent = 'Pause autoscroll';
    link.dataset.playing = '';
    pause.hidden = false;
    frame = requestAnimationFrame(advance);
  }

  link.addEventListener('click', event => {
    event.preventDefault();
    if (playing) stop(); else start();
  });
  pause.addEventListener('click', () => { stop(); link.focus(); });
  backToTop.addEventListener('click', stop);
  slider.addEventListener('input', () => { if (playing) stop(); scrollTo(0, Number(slider.value)); sync(); });
  slider.addEventListener('keydown', event => {
    const d = { ArrowDown: .1, ArrowRight: .1, ArrowUp: -.1, ArrowLeft: -.1, PageDown: 1, PageUp: -1 }[event.key];
    if (d === undefined && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault();
    if (event.key === 'Home') scrollTo(0, 0);
    else if (event.key === 'End') scrollTo(0, maximum());
    else scrollBy(0, innerHeight * d);
  });
  function interrupt(event) {
    if (!playing) return;
    if (event.type === 'pointerdown' && (link.contains(event.target) || pause.contains(event.target))) return;
    stop();
  }
  addEventListener('wheel', interrupt, { passive: true });
  addEventListener('touchstart', interrupt, { passive: true });
  addEventListener('pointerdown', interrupt, { passive: true });
  addEventListener('keydown', event => {
    if ((event.target === link || event.target === pause) && (event.key === 'Enter' || event.key === ' ')) return;
    if ([' ', 'Escape', 'PageDown', 'PageUp', 'Home', 'End', 'ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(event.key)) interrupt(event);
  }, true);
  addEventListener('blur', () => playing && stop());
  addEventListener('hashchange', () => playing && stop());
  document.addEventListener('visibilitychange', () => { if (document.hidden && playing) stop(); });
  rail.hidden = link.hidden = false;
  return { sync, stop, start, get playing() { return playing; } };
}
