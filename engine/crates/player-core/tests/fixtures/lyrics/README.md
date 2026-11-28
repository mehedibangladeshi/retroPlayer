# Original tagged silence fixtures

CC0-1.0: original generated silence and newly authored strings from lyrics-spike.md.
Runtime/tests do not require ffmpeg. Regenerate offline: `python3 generate.py`.

ffmpeg version n9.0.1 Copyright (c) 2000-2026 the FFmpeg developers

0.25s, 44100 Hz mono. MP3: libmp3lame with explicit ID3v2.3 UTF-16/BOM or v2.4 UTF-8 USLT; malformed encoding and unsupported SYLT controls. MP4: ©lyr UTF-8 data; FLAC/Ogg: Vorbis LYRICS comments.

Commands (output paths relative to the repository):
```
['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '0.25', '-map_metadata', '-1', '-c:a', 'flac', '-metadata', 'LYRICS=Copper spool test one\n\nPaper moon test two\nটেপ পরীক্ষা\nテープ試験\n', '-metadata', 'title=Copper spool', '-metadata', 'artist=Tape tester', '/home/mehedi/Documents/projects/retroPlayer/engine/crates/player-core/tests/fixtures/lyrics/vorbis.flac']
['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '0.25', '-map_metadata', '-1', '-c:a', 'libvorbis', '-metadata', 'lyrics=Copper spool test one\n\nPaper moon test two\nটেপ পরীক্ষা\nテープ試験\n', '-metadata', 'title=Copper spool', '-metadata', 'artist=Tape tester', '/home/mehedi/Documents/projects/retroPlayer/engine/crates/player-core/tests/fixtures/lyrics/vorbis.ogg']
['ffmpeg', '-v', 'error', '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono', '-t', '0.25', '-map_metadata', '-1', '-c:a', 'aac', '-metadata', 'lyrics=Copper spool test one\n\nPaper moon test two\nটেপ পরীক্ষা\nテープ試験\n', '-metadata', 'title=Copper spool', '-metadata', 'artist=Tape tester', '/home/mehedi/Documents/projects/retroPlayer/engine/crates/player-core/tests/fixtures/lyrics/mp4.m4a']
```
MP3 base: same lavfi arguments, `-c:a libmp3lame -write_id3v2 0 base.mp3`; script constructs tag/frame lengths.

SHA-256:
```
363f6be79161eb1628cb4102f9528e0c89a8a85e97da2b4ab96c9fe443bbb0c1  malformed.mp3
3db21f85d42bbcef6143408255466790ffda6133afd6f136a1b32161f7d6ad1a  mp4.m4a
08258caebecd9e3bc8bbe0aaa7283198837d9fb60bae4c10d44ae181571d1ec2  sylt.mp3
bd74eb4f1ae30408bb1eaf321cb73055856fd49c57751ee5e5731c2d16f158a2  uslt-utf8.mp3
4c7fdb420b7fd825cf2d34e7042b26fe78bf228da33f03f5bce14b3dce407b65  uslt.mp3
c4a522b048358d2b3dfcebe1772e0c85c6d6ddc2239629a658c3dccb9ce32aef  vorbis.flac
94d5c666032c50e7b8405f6e24c63e2b62f7b0b1cea78a162bc3653300fc3190  vorbis.ogg
```

Ticket 12 timed.flac: CC0 generated silence and original spike text. Same FLAC lavfi
command above (0.25s, mono), `-map_metadata -1`, with sole tag:
```
LYRICS=[offset:-200]
[00:01.2][00:02.345]Copper spool test one
[00:03]Paper moon test two
```
SHA-256: `ddb499379ab6204672f2344574c9f4836743a6e7cd4a9dba1bcae0a2edf8d824  timed.flac`.
