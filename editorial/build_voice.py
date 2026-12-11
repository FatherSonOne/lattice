"""Record the spoken captions with OpenAI TTS and wire them into story.json.

Run once where api.openai.com is reachable, with the key in the environment (never in the repo):
    OPENAI_API_KEY=... python3 editorial/build_voice.py            # all scenes missing audio
    OPENAI_API_KEY=... python3 editorial/build_voice.py --force 12 # re-record scene 12
    python3 editorial/build_voice.py --key-file F:/QNTM-Journies/_story-core/openai-key.txt
The key file must live outside the repo; the script refuses one inside it.
Writes voice/<scene-id>.mp3 (mono, 64 kb/s, loudness-normalised, metadata stripped) and sets
scene.voice and scene.voiceDuration. Needs ffmpeg. The voice is AI-generated, and the page
says so whenever narration is on (story.voice.disclosure), as OpenAI's usage policy requires.
"""
import argparse, json, os, subprocess, sys, tempfile, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KEY = ['']
VOICE = {
    'provider': 'OpenAI', 'model': 'gpt-4o-mini-tts', 'voice': 'marin',
    'instructions': ('Narrate a quiet, wondering nature film to one listener. Warm, unhurried, close to '
                     'the microphone, never theatrical. Leave a small breath at each full stop. '
                     'Speak plainly; no announcer tone.'),
    'disclosure': 'Narration is an AI-generated voice',
    'status': 'working',
}

def speak(text, out):
    body = json.dumps({'model': VOICE['model'], 'voice': VOICE['voice'], 'input': text,
                       'instructions': VOICE['instructions'], 'response_format': 'wav'}).encode()
    req = urllib.request.Request('https://api.openai.com/v1/audio/speech', data=body, headers={
        'Authorization': 'Bearer ' + KEY[0], 'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=120) as r, tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as f:
        f.write(r.read()); wav = f.name
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-af', 'loudnorm=I=-18:TP=-1.5,apad=pad_dur=0.25',
                    '-ac', '1', '-ar', '44100', '-b:a', '64k', '-map_metadata', '-1', str(out)], check=True)
    os.unlink(wav)
    d = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(out)],
                       capture_output=True, text=True, check=True).stdout
    return round(float(d), 2)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--force', type=int, nargs='*', default=[])
    ap.add_argument('--key-file', type=Path)
    a = ap.parse_args()
    if a.key_file:
        if ROOT in a.key_file.resolve().parents: sys.exit('Keep the key file outside the repo.')
        KEY[0] = a.key_file.read_text('utf8').strip()
    else:
        KEY[0] = os.environ.get('OPENAI_API_KEY', '')
    if not KEY[0]: sys.exit('Set OPENAI_API_KEY or pass --key-file.')
    path = ROOT / 'story.json'; story = json.loads(path.read_text('utf8'))
    story['voice'] = VOICE
    (ROOT / 'voice').mkdir(exist_ok=True)
    for s in story['scenes']:
        out = ROOT / 'voice' / (s['id'] + '.mp3')
        if out.exists() and s.get('voice') and s['n'] not in a.force: continue
        s['voiceDuration'] = speak(s['caption'], out); s['voice'] = 'voice/' + out.name
        print(f"{s['n']:02d} {s['voiceDuration']:5.2f}s {s['caption']}")
        path.write_text(json.dumps(story, indent=1, ensure_ascii=False) + '\n', 'utf8')
    long = [(s['n'], s['voiceDuration']) for s in story['scenes'] if s['voiceDuration'] > 5.5]
    print('Lines over 5.5 s (autoscroll waits for them):', long or 'none')

if __name__ == '__main__': main()
