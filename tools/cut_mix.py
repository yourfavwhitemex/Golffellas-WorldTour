"""Cuts the live set into its songs: python3 tools/cut_mix.py bluenote-1996.mp3
CUTS are the changeovers in seconds, found by comparing key and sound either side of each blend and snapped to a beat.
To move one, change its number and run this again. Every song fades out over the next one's first 3 seconds."""
import os, subprocess, sys
CUTS = [2.05, 93.27, 646.63, 864.97, 1095.82, 1315.16, 1517.42, 1760.3, 2008.36, 2280.04, 2500.3, 2786.19, 3051.36, 3299.83, 3514.8, 3972.56, 4268.2]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'music'); N = len(CUTS) - 1
for i in range(N):
    a = CUTS[i] - (.04 if i else 0); L = CUTS[i + 1] - a + (3 if i < N - 1 else 0); fo = 3 if i < N - 1 else 1
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', sys.argv[1], '-af', f'atrim=start={a:.3f}:duration={L:.3f},asetpts=PTS-STARTPTS,afade=t=in:d={.2 if i else .02},afade=t=out:st={L - fo:.3f}:d={fo}', '-ac', '1', '-ar', '32000', '-c:a', 'libmp3lame', '-b:a', '64k', '-map_metadata', '-1', '-metadata', f'title=Song {i + 1}', '-metadata', f'track={i + 1}/{N}', '-metadata', 'artist=Alex Rose', '-metadata', 'album=Live at the Blue Note, Hoxton Square', '-id3v2_version', '3', f'{OUT}/track-{i + 1:02}.mp3'], check=True)
