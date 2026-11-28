"""Offline fixture generation only; original silence and text dedicated CC0-1.0."""
from pathlib import Path
import subprocess, hashlib
root = Path(__file__).parent
text = 'Copper spool test one\n\nPaper moon test two\nটেপ পরীক্ষা\nテープ試験\n'
base = ['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '0.25', '-map_metadata', '-1']
commands = []
for name, codec, key in [('vorbis.flac', 'flac', 'LYRICS'), ('vorbis.ogg', 'libvorbis', 'lyrics'), ('mp4.m4a', 'aac', 'lyrics')]:
    cmd = base + ['-c:a', codec, '-metadata', key+'='+text, '-metadata', 'title=Copper spool', '-metadata', 'artist=Tape tester', str(root/name)]
    subprocess.run(cmd, check=True)
    commands.append(repr(cmd))
mp4 = (root/'mp4.m4a').read_bytes()
lyr = mp4.index(b'\xa9lyr')
assert mp4[lyr+8:lyr+12] == b'data' and mp4[lyr+12:lyr+16] == b'\0\0\0\1'
assert b'LYRICS=' in (root/'vorbis.flac').read_bytes()
assert b'lyrics=' in (root/'vorbis.ogg').read_bytes()
subprocess.run(base + ['-c:a', 'libmp3lame', '-write_id3v2', '0', str(root/'base.mp3')], check=True)
# Discard ffmpeg's tag; prepend authored USLT with explicit framing.
audio = (root/'base.mp3').read_bytes()
if audio[:3] == b'ID3':
    size = sum(b << s for b,s in zip(audio[6:10], [21,14,7,0]))
    audio = audio[10+size:]
for name, version, body in [('uslt.mp3', 3, b'\x01eng\xff\xfe\0\0'+text.encode('utf-16')), ('uslt-utf8.mp3', 4, b'\x03XXX\0'+text.encode()), ('malformed.mp3', 3, b'\xffeng\0invalid'), ('sylt.mp3', 3, b'\x03eng\x02\x01\0opaque')]:
    sync = lambda n: bytes((n>>s)&127 for s in [21,14,7,0])
    frame = (b'SYLT' if name=='sylt.mp3' else b'USLT') + (sync(len(body)) if version==4 else len(body).to_bytes(4,'big')) + b'\0\0' + body
    (root/name).write_bytes(b'ID3'+bytes([version,0,0])+sync(len(frame))+frame+audio)
(root/'base.mp3').unlink()
version = subprocess.check_output(['ffmpeg', '-version']).decode().splitlines()[0]
files = sorted(p for p in root.iterdir() if p.suffix in ['.mp3','.m4a','.flac','.ogg'])
(root/'README.md').write_text('# Original tagged silence fixtures\n\nCC0-1.0: original generated silence and newly authored strings from lyrics-spike.md.\nRuntime/tests do not require ffmpeg. Regenerate offline: `python3 generate.py`.\n\n'+version+'\n\n0.25s, 44100 Hz mono. MP3: libmp3lame with explicit ID3v2.3 UTF-16/BOM or v2.4 UTF-8 USLT; malformed encoding and unsupported SYLT controls. MP4: ©lyr UTF-8 data; FLAC/Ogg: Vorbis LYRICS comments.\n\nCommands (output paths relative to the repository):\n```\n'+'\n'.join(commands)+'\n```\nMP3 base: same lavfi arguments, `-c:a libmp3lame -write_id3v2 0 base.mp3`; script constructs tag/frame lengths.\n\nSHA-256:\n```\n'+'\n'.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+p.name for p in files)+'\n```\n')
