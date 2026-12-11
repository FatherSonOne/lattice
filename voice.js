// Spoken captions. Each scene may carry voice: "voice/<id>.mp3" (pre-recorded, see
// editorial/build_voice.py). Sound starts off: browsers block audio until the reader asks
// for it. A line plays when its caption comes up and stops when another begins.
// Autoscroll waits for a line to finish before leaving its scene.
export function installVoice({ story, plan, reducedNow }) {
  const scenes = story.scenes;
  if (!story.voice || !scenes.some(s => s.voice)) return null;
  const nav = document.querySelector('.mast nav');
  const button = document.createElement('button');
  button.type = 'button';
  button.id = 'voice-toggle';
  button.setAttribute('aria-pressed', 'false');
  button.title = story.voice.disclosure;
  button.innerHTML = 'Voice&nbsp;<span class="state">off</span>';
  nav.insertBefore(button, nav.querySelector('#index-open'));
  const note = document.createElement('p');
  note.className = 'voice-note';
  note.setAttribute('role', 'status');
  document.body.append(note);

  const KEY = 'lattice-voice';
  const audio = new Audio();
  audio.preload = 'auto';
  let on = false, playing = -1, wanted = -1;

  function set(value) {
    on = value;
    button.setAttribute('aria-pressed', String(on));
    button.querySelector('.state').textContent = on ? 'on' : 'off';
    note.textContent = on ? story.voice.disclosure : '';
    try { sessionStorage.setItem(KEY, on ? '1' : '0'); } catch {}
    if (!on) stop();
    else if (wanted >= 0) play(wanted);
  }
  function stop() { audio.pause(); playing = -1; }
  function play(i) {
    const src = scenes[i]?.voice;
    if (!on || !src || playing === i) return;
    playing = i;
    audio.src = src;
    audio.currentTime = 0;
    audio.play().catch(() => { playing = -1; });
    // Warm the next line so it starts on time.
    const next = scenes[i + 1]?.voice;
    if (next) fetch(next).catch(() => {});
  }
  audio.addEventListener('ended', () => { playing = -1; });
  button.addEventListener('click', () => set(!on));
  try { if (sessionStorage.getItem(KEY) === '1') { on = true; button.setAttribute('aria-pressed', 'true'); button.querySelector('.state').textContent = 'on'; } } catch {}

  return {
    // Called from the compositor: i is the scene under the reader, captionUp whether its line shows.
    update(i, captionUp) {
      wanted = captionUp ? i : -1;
      if (captionUp) play(i);
      else if (playing >= 0 && playing !== i) stop();
    },
    // Autoscroll asks before moving past the end of scene i's caption window.
    holds(i, t) {
      if (!on || playing !== i || audio.paused) return false;
      const q = plan[i];
      return t >= q.start + q.length - .25;
    },
    stop,
    get on() { return on; },
  };
}
