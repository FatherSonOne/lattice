/* Explore: one slide-out panel linking the Lattice journey, its archive and the sibling
   QNTM stories. The button reads "Explore" at the top of the page and shrinks to its
   symbol once the reader scrolls. Closes with Esc, the backdrop or ×, and focus returns
   to the trigger. Load with data-current="journey|archive". */
(() => {
  'use strict';

  const LINKS = [
    { id: 'journey', title: 'Lattice', note: 'The journey, river to moonlight', href: './' },
    { id: 'archive', title: 'Lattice archive', note: 'Every plate and film in the album', href: 'archive.html' },
    { id: 'dream', title: 'Magan’s Dream', note: 'A celestial scroll', href: 'https://dream.qntmecos.com/' },
    { id: 'ascension', title: 'The Ascension', note: 'The ascent through nine dimensions', href: 'https://ascend.qntmecos.com/' },
    { id: 'library', title: 'The Ascension library', note: 'Every image and film, by dimension', href: 'https://ascend.qntmecos.com/library/' },
  ];

  const script = document.currentScript;
  const current = script?.dataset.current ?? '';
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function build() {
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'explore-trigger';
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.setAttribute('aria-controls', 'explore-panel');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.innerHTML =
      '<span class="explore-symbol" aria-hidden="true">✶</span><span class="explore-label">Explore</span>';

    const slot = document.querySelector('[data-explore-slot]');
    if (slot) slot.append(trigger);
    else {
      trigger.classList.add('explore-floating');
      document.body.append(trigger);
    }

    const panel = document.createElement('dialog');
    panel.id = 'explore-panel';
    panel.className = 'explore-panel';
    panel.setAttribute('aria-labelledby', 'explore-title');
    const items = LINKS.map((link) => {
      const here = link.id === current;
      return `<li><a href="${link.href}"${here ? ' aria-current="page"' : ''}>
        <span class="explore-title">${link.title}</span>
        <span class="explore-note">${here ? 'You are here' : link.note}</span></a></li>`;
    }).join('');
    panel.innerHTML = `<div class="explore-sheet">
        <div class="explore-head">
          <h2 id="explore-title"><span aria-hidden="true">✶</span> Explore</h2>
          <button type="button" class="explore-close" aria-label="Close">×</button>
        </div>
        <nav aria-label="Explore"><ol>${items}</ol></nav>
        <p class="explore-foot">Quantum Ecosystems</p>
      </div>`;
    document.body.append(panel);

    const close = () => {
      if (!panel.open || panel.classList.contains('explore-closing')) return;
      if (reduceMotion.matches) {
        panel.close();
        return;
      }
      panel.classList.add('explore-closing');
      setTimeout(() => {
        panel.classList.remove('explore-closing');
        panel.close();
      }, 220);
    };

    trigger.addEventListener('click', () => {
      panel.showModal();
      trigger.setAttribute('aria-expanded', 'true');
    });
    panel.addEventListener('close', () => { trigger.setAttribute('aria-expanded', 'false'); trigger.focus(); });
    panel.addEventListener('cancel', (event) => {
      event.preventDefault();
      close();
    });
    panel.addEventListener('click', (event) => {
      if (event.target === panel || event.target.closest('.explore-close')) close();
    });

    let ticking = false;
    const update = () => {
      ticking = false;
      document.documentElement.classList.toggle('explore-compact', window.scrollY > 80);
    };
    window.addEventListener(
      'scroll',
      () => {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(update);
        }
      },
      { passive: true },
    );
    update();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
