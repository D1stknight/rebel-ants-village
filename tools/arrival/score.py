# tools/arrival/score.py: the scores of the villages' first-visit films (assets/village-arrival.js), about 15 s each, cut
# to the film's shots: A the village under its title (0-4.4 s), B its landmark (4.4), C the quest-giver's line (7.2: the
# music thins out under the words, five seconds so the line can be read), D over the player's shoulder (12.2, the last
# chord rings past the end at 14.2).
# Original music written here as MIDI and played on recorded instruments by fluidsynth with the MuseScore General
# soundfont (MIT; apt musescore-general-soundfont), mixed and levelled like the Hub's opening score (about -16.5 LUFS,
# peaks under -1.5 dBTP), written to assets/audio/music/arrive-<village>.mp3.
# Usage: python score.py <work dir> [village ...]   (numpy, scipy, mido, ffmpeg, fluidsynth)
import mido, os, sys, json, subprocess, wave
import numpy as np
from scipy.signal import lfilter, resample_poly
SF = '/usr/share/sounds/sf3/MuseScore_General_Full.sf3'
REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
GM = dict(celesta=8, glock=9, musicbox=10, vibes=11, marimba=12, xylo=13, tubular=14, organ=19, nylon=24, steelgtr=25, ebass=33,
          fretless=35, slap=36, violin=40, cello=42, tremstr=44, pizz=45, harp=46, timpani=47, strings=48, slowstr=49, synstr=50,
          choir=52, oohs=53, ohit=55, trumpet=56, trombone=57, tuba=58, mtrumpet=59, horn=60, brass=61, sax=65, tenor=66,
          oboe=68, bassoon=70, clarinet=71, piccolo=72, flute=73, recorder=74, panflute=75, shakuhachi=77, ocarina=79,
          sitar=104, banjo=105, shamisen=106, koto=107, kalimba=108, steeldrums=114, woodblock=115, taiko=116, melotom=117,
          revcym=119, epiano=4, rhodes=4, piano=0, clav=7, bell=112, agogo=113)
NN = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
def n(s):
    if isinstance(s, int): return s
    b = NN[s[0]]; i = 1
    while i < len(s) and s[i] in '#b': b += 1 if s[i] == '#' else -1; i += 1
    return b + 12 * (int(s[i:]) + 1)
class Song:
    """notes (t, ins, note(s), vel, dur) and expression ramps (t0, t1, ins, v0, v1); one channel per instrument, drums on 9"""
    def __init__(self, rev=72, cho=0, vol=None, pan=None):
        self.ev = []; self.ramps = []; self.rev = rev; self.cho = cho; self.vol = vol or {}; self.pan = pan or {}
    def note(self, t, ins, notes, vel, dur):
        for x in (notes if isinstance(notes, (list, tuple)) else [notes]): self.ev.append((t, ins, n(x), vel, dur))
    def run(self, t0, step, ins, notes, vel, dur, accent=0):
        for i, x in enumerate(notes): self.note(t0 + i * step, ins, x, vel + (accent if i == len(notes) - 1 else 0), dur)
    def ramp(self, t0, t1, ins, v0, v1): self.ramps.append((t0, t1, ins, v0, v1))
    def save(self, path):
        mid = mido.MidiFile(ticks_per_beat=960); tr = mido.MidiTrack(); mid.tracks.append(tr)
        tr.append(mido.MetaMessage('set_tempo', tempo=500000)); tps = 1920
        chans = {}
        def ch(ins):
            if ins == 'perc': return 9
            if ins not in chans: chans[ins] = [c for c in range(16) if c != 9][len(chans)]
            return chans[ins]
        msgs = []
        for t, ins, k, vel, dur in self.ev:
            c = ch(ins); msgs.append((int(t * tps), 1, mido.Message('note_on', channel=c, note=k, velocity=max(1, min(127, vel)))))
            msgs.append((int((t + dur) * tps), 0, mido.Message('note_off', channel=c, note=k, velocity=0)))
        for t0, t1, ins, v0, v1 in self.ramps:
            c = ch(ins); steps = max(2, int((t1 - t0) / .04))
            for i in range(steps + 1):
                u = i / steps; msgs.append((int((t0 + (t1 - t0) * u) * tps), 0, mido.Message('control_change', channel=c, control=11, value=int(round(v0 + (v1 - v0) * u)))))
        setup = []
        for ins, c in chans.items():
            setup += [mido.Message('program_change', channel=c, program=GM[ins]), mido.Message('control_change', channel=c, control=91, value=self.rev),
                      mido.Message('control_change', channel=c, control=93, value=self.cho), mido.Message('control_change', channel=c, control=7, value=self.vol.get(ins, 100)),
                      mido.Message('control_change', channel=c, control=10, value=self.pan.get(ins, 64))]
            if not any(r[2] == ins for r in self.ramps): setup.append(mido.Message('control_change', channel=c, control=11, value=127))
        setup += [mido.Message('control_change', channel=9, control=91, value=self.rev), mido.Message('control_change', channel=9, control=7, value=self.vol.get('perc', 100))]
        for m in setup: tr.append(m.copy(time=0))
        msgs.sort(key=lambda x: (x[0], x[1])); last = 0
        for tick, _, m in msgs: tr.append(m.copy(time=tick - last)); last = tick
        tr.append(mido.MetaMessage('end_of_track', time=tps)); mid.save(path)

# ---- the villages ----
A, B_, C_, D_, END = 0.0, 4.4, 7.2, 12.2, 14.2
CL = D_ - C_ + .05   # (the drone under the line: the whole close-up)
def ronin():
    # moonlit, silent, dangerous: D minor; a shakuhachi line over low tremolo strings, koto falling like leaves, deep taiko
    s = Song(rev=88, vol={'tremstr':92, 'shakuhachi':104, 'koto':96, 'taiko':120, 'strings':88, 'tubular':84, 'cello':96})
    s.note(0, 'tremstr', ['D2', 'A2'], 70, B_ + .2); s.ramp(0, B_, 'tremstr', 34, 96)
    s.note(0, 'taiko', 'D2', 92, .8)
    for t, k, d in [(.55, 'D5', .55), (1.15, 'F5', .4), (1.6, 'E5', .35), (2.0, 'D5', 1.1), (3.25, 'A4', 1.0)]: s.note(t, 'shakuhachi', k, 96, d)
    s.run(1.2, .19, 'koto', ['A4', 'G4', 'F4', 'D4'], 70, .9)
    s.run(3.3, .16, 'koto', ['D5', 'C5', 'A4'], 66, .9)
    # B: the bonsai under the moon: a deep hit, the strings open to F major, koto shimmer
    s.note(B_, 'taiko', 'D2', 124, 1.0); s.note(B_ + .02, 'tubular', 'D4', 78, 2.4)
    s.note(B_, 'strings', ['D3', 'A3', 'F4'], 78, 2.8); s.ramp(B_, C_, 'strings', 70, 110)
    s.note(B_, 'cello', 'D2', 88, 2.8)
    s.run(B_ + .25, .13, 'koto', ['D4', 'F4', 'A4', 'C5', 'D5', 'F5'], 80, 1.0)
    for t, k, d in [(B_ + 1.15, 'A5', .5), (B_ + 1.65, 'G5', .35), (B_ + 2.0, 'F5', .7)]: s.note(t, 'shakuhachi', k, 98, d)
    # C: the Watcher speaks: only a low drone and a far koto
    s.note(C_, 'taiko', 'D2', 80, .6); s.note(C_, 'tremstr', ['D2', 'A2'], 60, CL); s.ramp(C_, D_, 'tremstr', 70, 52)
    s.run(C_ + .5, .3, 'koto', ['D4', 'A4'], 56, 1.2); s.run(C_ + 1.9, .3, 'koto', ['C5', 'A4'], 52, 1.2)
    s.run(C_ + 3.1, .3, 'koto', ['F4', 'A4'], 50, 1.2); s.run(C_ + 4.3, .3, 'koto', ['G4', 'D4'], 46, 1.2)
    # D: over the shoulder: the last call and the moon chord
    s.note(D_, 'taiko', 'D2', 120, 1.0); s.note(D_ + .18, 'taiko', 'A2', 96, .8)
    s.note(D_, 'strings', ['D3', 'A3', 'D4', 'F4'], 86, 2.6); s.ramp(D_, END + .6, 'strings', 104, 40)
    s.note(D_, 'cello', 'D2', 92, 2.6)
    for t, k, d in [(D_ + .1, 'A4', .25), (D_ + .38, 'D5', 2.0)]: s.note(t, 'shakuhachi', k, 100, d)
    s.note(D_ + .05, 'tubular', 'D5', 74, 2.5)
    return s
def pulse(s, t0, t1, step, ins, note, vel, dur, acc=None):
    """the same note every step from t0 up to t1 (acc: a velocity for every nth hit, as {n: vel})"""
    i = 0; t = t0
    while t < t1 - 1e-6:
        v = vel
        for k, av in (acc or {}).items():
            if i % k == 0: v = av
        s.note(t, ins, note, v, dur); i += 1; t += step
def roll(s, t0, t1, ins, note, v0, v1, step=.065):
    """a drum roll from v0 up (or down) to v1"""
    k = max(1, int((t1 - t0) / step))
    for i in range(k): s.note(t0 + i * step, ins, note, int(v0 + (v1 - v0) * i / k), step * 1.2)
# GM drum keys (channel 10)
KICK, SNARE, CLAP, HATC, HATO, CRASH, RIDE, TAMB, SHAKER, CLAVES, CONGA_H, CONGA_L, WHISTLE, TRIANGLE, TOM_L, TOM_H = 36, 38, 39, 42, 46, 49, 51, 54, 82, 75, 63, 64, 72, 81, 41, 47

def samurai():
    # loyal and bright: D major, horn calls over steady taiko, a koto answer; B lifts to G, D lands on the home chord
    s = Song(rev=80, vol={'horn':104, 'strings':92, 'taiko':120, 'koto':96, 'trumpet':96, 'cello':96, 'timpani':100})
    pulse(s, 0, B_ - .1, .6, 'taiko', 'D2', 78, .5, {4:100})
    s.note(0, 'strings', ['D3', 'A3'], 74, B_); s.ramp(0, B_, 'strings', 40, 100); s.note(0, 'cello', 'D2', 80, B_)
    for t, k, d in [(.6, 'D4', .5), (1.2, 'A4', .5), (1.8, 'D5', 1.0), (3.0, 'C#5', .35), (3.4, 'B4', .35), (3.8, 'A4', .55)]: s.note(t, 'horn', k, 98, d)
    s.run(2.1, .14, 'koto', ['A4', 'B4', 'D5', 'E5'], 74, .8)
    # B: the great dojo: a big hit, G major, trumpets join the call
    s.note(B_, 'taiko', 'D2', 126, 1.0); s.note(B_, 'timpani', 'G2', 110, 1.2)
    s.note(B_, 'strings', ['G3', 'B3', 'D4', 'G4'], 84, 2.8); s.ramp(B_, C_, 'strings', 80, 112); s.note(B_, 'cello', 'G2', 90, 2.8)
    for t, k, d in [(B_ + .3, 'G4', .4), (B_ + .75, 'B4', .4), (B_ + 1.2, 'D5', 1.2)]: s.note(t, 'trumpet', k, 96, d); s.note(t, 'horn', k, 88, d)
    s.run(B_ + .2, .12, 'koto', ['G4', 'A4', 'B4', 'D5', 'E5', 'G5'], 82, .9)
    pulse(s, B_ + .6, C_ - .1, .6, 'taiko', 'D2', 84, .5)
    # C: the Captain speaks: strings hold A, a soft koto
    s.note(C_, 'taiko', 'D2', 80, .6); s.note(C_, 'strings', ['A2', 'E3', 'A3'], 64, CL); s.ramp(C_, D_, 'strings', 74, 52)
    s.run(C_ + .5, .32, 'koto', ['A4', 'E5'], 58, 1.2); s.run(C_ + 1.8, .32, 'koto', ['D5', 'A4'], 54, 1.2)
    s.run(C_ + 3.1, .32, 'koto', ['E5', 'A4'], 52, 1.2); s.run(C_ + 4.3, .32, 'koto', ['C#5', 'A4'], 48, 1.2)
    # D: home: D major with horns and trumpets, a last taiko pair
    s.note(D_, 'taiko', 'D2', 124, 1.0); s.note(D_ + .3, 'taiko', 'A2', 100, .8); s.note(D_, 'timpani', 'D2', 108, 2.0)
    s.note(D_, 'strings', ['D3', 'A3', 'D4', 'F#4', 'A4'], 90, 2.8); s.ramp(D_, END + .6, 'strings', 108, 44); s.note(D_, 'cello', 'D2', 96, 2.8)
    for t, k, d in [(D_ + .1, 'A4', .3), (D_ + .45, 'D5', 2.1)]: s.note(t, 'horn', k, 100, d)
    s.note(D_ + .45, 'trumpet', ['F#4', 'A4'], 84, 2.0)
    return s

def shogun():
    # regal: E-flat major, a timpani roll into choir and brass, the herald's fanfare on the bridge, a crowned last chord
    s = Song(rev=92, vol={'brass':104, 'choir':96, 'timpani':110, 'trumpet':100, 'horn':100, 'tubular':86, 'strings':90, 'tuba':96})
    roll(s, 0, 1.4, 'timpani', 'Eb2', 30, 100)
    s.note(1.4, 'timpani', 'Eb2', 112, 1.2); s.note(1.4, 'choir', ['Eb3', 'Bb3', 'G4'], 86, 3.0); s.ramp(1.4, B_, 'choir', 60, 104)
    s.note(1.4, 'tuba', 'Eb2', 88, 3.0); s.note(1.4, 'strings', ['Eb3', 'G3', 'Bb3'], 70, 3.0)
    for t, k, d in [(1.8, 'Bb3', .4), (2.25, 'Eb4', .4), (2.7, 'G4', .6), (3.4, 'F4', .45), (3.85, 'Eb4', .5)]: s.note(t, 'horn', k, 98, d)
    # B: the bridge in the garden: an A-flat fanfare, a bell
    s.note(B_, 'timpani', 'Ab2', 120, 1.2); s.note(B_ + .02, 'tubular', 'Eb5', 82, 2.6)
    s.note(B_, 'brass', ['Ab3', 'C4', 'Eb4', 'Ab4'], 100, 1.2); s.note(B_, 'choir', ['Ab3', 'C4', 'Eb4'], 90, 2.8); s.ramp(B_, C_, 'choir', 96, 70)
    for t, k, d in [(B_ + .45, 'Eb5', .22), (B_ + .7, 'Eb5', .22), (B_ + .95, 'Ab5', .5), (B_ + 1.5, 'G5', .3), (B_ + 1.85, 'Eb5', .8)]: s.note(t, 'trumpet', k, 98, d)
    s.note(B_, 'tuba', 'Ab1', 92, 2.8)
    # C: the Herald: the choir hums low
    s.note(C_, 'timpani', 'Eb2', 76, .8); s.note(C_, 'choir', ['Eb3', 'Bb3'], 66, CL); s.ramp(C_, D_, 'choir', 72, 50); s.note(C_ + 1.4, 'tubular', 'Bb4', 54, 1.4); s.note(C_ + 3.5, 'tubular', 'G4', 50, 1.4)
    # D: the keep: a full E-flat chord, trumpets on top
    roll(s, D_ - .5, D_, 'timpani', 'Bb2', 50, 104)
    s.note(D_, 'timpani', 'Eb2', 126, 1.6)
    s.note(D_, 'brass', ['Eb3', 'Bb3', 'Eb4', 'G4'], 104, 2.7); s.ramp(D_, END + .6, 'brass', 112, 50)
    s.note(D_, 'choir', ['Eb3', 'G3', 'Bb3', 'Eb4'], 96, 2.8); s.note(D_, 'tuba', 'Eb1', 96, 2.8)
    for t, k, d in [(D_ + .15, 'Bb4', .3), (D_ + .5, 'Eb5', 2.0)]: s.note(t, 'trumpet', k, 102, d)
    s.note(D_ + .05, 'tubular', 'Eb5', 80, 2.5)
    return s

def bushi():
    # the mind behind the blade: G minor, a measured pizzicato march, a horn that plans ahead, a sunrise chord at the end
    s = Song(rev=76, vol={'pizz':100, 'horn':104, 'strings':92, 'cello':100, 'timpani':104, 'snare':90, 'oboe':92})
    for i in range(int(B_ / .2)): s.note(i * .2, 'pizz', ['G2', 'D3', 'G3', 'D3'][i % 4], 86 if i % 4 == 0 else 70, .18)
    s.note(0, 'cello', 'G2', 70, B_); s.ramp(0, B_, 'cello', 50, 100)
    for t, k, d in [(.8, 'D4', .4), (1.2, 'G4', .4), (1.6, 'A4', .4), (2.0, 'Bb4', 1.0), (3.2, 'A4', .4), (3.6, 'G4', .7)]: s.note(t, 'horn', k, 96, d)
    roll(s, 3.9, B_, 'perc', SNARE, 40, 96, .06)
    # B: the sand yard: an E-flat lift, the march goes on
    s.note(B_, 'timpani', 'Eb2', 118, 1.2); s.note(B_, 'perc', CRASH, 90, 1.5)
    s.note(B_, 'strings', ['Eb3', 'G3', 'Bb3', 'Eb4'], 86, 2.8); s.ramp(B_, C_, 'strings', 90, 110); s.note(B_, 'cello', 'Eb2', 92, 2.8)
    for i in range(int((C_ - B_) / .2)): s.note(B_ + i * .2, 'pizz', ['Eb3', 'Bb3', 'G3', 'Bb3'][i % 4], 82 if i % 4 == 0 else 66, .18)
    for t, k, d in [(B_ + .4, 'G4', .35), (B_ + .8, 'Bb4', .35), (B_ + 1.2, 'Eb5', .8), (B_ + 2.1, 'D5', .6)]: s.note(t, 'horn', k, 98, d)
    # C: the Foreman: the march thins to a heartbeat
    for i in range(int((D_ - C_) / .4)): s.note(C_ + i * .4, 'pizz', 'G2', 60, .2)
    s.note(C_, 'strings', ['G2', 'D3'], 58, CL); s.ramp(C_, D_, 'strings', 70, 48); s.note(C_ + 1.6, 'oboe', 'D5', 60, 1.0); s.note(C_ + 3.6, 'oboe', 'Bb4', 56, 1.0)
    # D: sunrise: G major at last
    s.note(D_, 'timpani', 'G2', 124, 1.4); s.note(D_, 'perc', CRASH, 92, 2.0)
    s.note(D_, 'strings', ['G2', 'D3', 'G3', 'B3', 'D4'], 90, 2.8); s.ramp(D_, END + .6, 'strings', 108, 44); s.note(D_, 'cello', 'G2', 96, 2.8)
    for t, k, d in [(D_ + .1, 'D4', .3), (D_ + .45, 'G4', .3), (D_ + .8, 'B4', 1.8)]: s.note(t, 'horn', k, 100, d)
    return s

def buke():
    # steadfast: B-flat minor, a low brass march on the snare, the canals' chime, a strong last chord
    s = Song(rev=74, vol={'trombone':104, 'tuba':100, 'horn':98, 'strings':88, 'timpani':104, 'glock':80, 'perc':100})
    for i in range(int(B_ / .3)):
        s.note(i * .3, 'perc', SNARE, 88 if i % 2 == 0 else 62, .1)
        if i % 2 == 0: s.note(i * .3, 'tuba', ['Bb1', 'F2'][(i // 2) % 2], 88, .28)
    for t, k, d in [(.6, 'F3', .5), (1.2, 'Bb3', .5), (1.8, 'Db4', .5), (2.4, 'C4', .5), (3.0, 'Bb3', 1.0)]: s.note(t, 'trombone', k, 98, d)
    s.note(0, 'strings', ['Bb2', 'F3'], 64, B_); s.ramp(0, B_, 'strings', 40, 92)
    s.run(3.6, .12, 'glock', ['F5', 'Ab5', 'Bb5'], 64, .5)
    # B: the canals: G-flat, a crash, the horns lift
    s.note(B_, 'timpani', 'Gb2', 120, 1.2); s.note(B_, 'perc', CRASH, 96, 1.6); s.note(B_, 'perc', KICK, 110, .3)
    s.note(B_, 'trombone', ['Gb3', 'Bb3', 'Db4'], 96, 2.0); s.note(B_, 'tuba', 'Gb1', 96, 2.8)
    s.note(B_, 'strings', ['Gb3', 'Db4', 'Gb4'], 84, 2.8); s.ramp(B_, C_, 'strings', 88, 108)
    for t, k, d in [(B_ + .5, 'Db4', .4), (B_ + 1.0, 'Gb4', .4), (B_ + 1.5, 'F4', .5), (B_ + 2.1, 'Db4', .6)]: s.note(t, 'horn', k, 98, d)
    for i in range(int((C_ - B_) / .3)): s.note(B_ + .3 + i * .3, 'perc', SNARE, 74 if i % 2 else 56, .1)
    # C: the Engineer: low strings and a single chime
    s.note(C_, 'strings', ['Bb2', 'F3'], 58, CL); s.ramp(C_, D_, 'strings', 70, 46); s.note(C_, 'tuba', 'Bb1', 64, 2.0); s.note(C_ + 2.5, 'tuba', 'F1', 60, 2.0)
    s.note(C_ + .8, 'glock', 'F5', 54, .8); s.note(C_ + 2.0, 'glock', 'Db5', 50, .8); s.note(C_ + 3.2, 'glock', 'F5', 48, .8); s.note(C_ + 4.3, 'glock', 'Bb4', 44, .8)
    # D: unity: B-flat major
    roll(s, D_ - .45, D_, 'perc', SNARE, 50, 100, .05)
    s.note(D_, 'timpani', 'Bb1', 126, 1.6); s.note(D_, 'perc', CRASH, 100, 2.0); s.note(D_, 'perc', KICK, 116, .3)
    s.note(D_, 'trombone', ['Bb2', 'F3', 'Bb3', 'D4'], 104, 2.7); s.ramp(D_, END + .6, 'trombone', 112, 46)
    s.note(D_, 'tuba', 'Bb1', 100, 2.8); s.note(D_, 'strings', ['Bb2', 'F3', 'Bb3', 'D4', 'F4'], 88, 2.8)
    for t, k, d in [(D_ + .15, 'F4', .3), (D_ + .5, 'Bb4', 1.9)]: s.note(t, 'horn', k, 100, d)
    return s

def ashigaru():
    # the fields: F major, a folk flute over koto and plucked strings, a warm swell, a happy last chord
    s = Song(rev=78, vol={'flute':100, 'koto':94, 'pizz':90, 'strings':86, 'horn':90, 'harp':92, 'glock':74, 'cello':92})
    for i in range(int(B_ / .3)): s.note(i * .3, 'pizz', ['F2', 'C3', 'A3', 'C3'][i % 4], 74 if i % 4 == 0 else 60, .25)
    s.note(0, 'strings', ['F3', 'C4'], 60, B_); s.ramp(0, B_, 'strings', 40, 84)
    for t, k, d in [(.4, 'C5', .3), (.75, 'F5', .3), (1.1, 'A5', .6), (1.8, 'G5', .3), (2.15, 'F5', .3), (2.5, 'D5', .6), (3.2, 'C5', .3), (3.55, 'F5', .7)]: s.note(t, 'flute', k, 96, d)
    s.run(1.3, .15, 'koto', ['F4', 'A4', 'C5'], 70, .8); s.run(3.0, .15, 'koto', ['G4', 'C5', 'E5'], 66, .8)
    # B: the great dojo across the green: B-flat, horns and harp
    s.note(B_, 'harp', ['Bb2', 'F3', 'Bb3', 'D4', 'F4', 'Bb4'], 86, 2.4); s.run(B_, .07, 'harp', ['Bb3', 'D4', 'F4', 'Bb4', 'D5', 'F5'], 80, 1.2)
    s.note(B_, 'strings', ['Bb2', 'F3', 'D4'], 82, 2.8); s.ramp(B_, C_, 'strings', 80, 104); s.note(B_, 'cello', 'Bb1', 84, 2.8)
    s.note(B_, 'horn', ['F3', 'Bb3', 'D4'], 82, 2.6)
    for t, k, d in [(B_ + .5, 'D5', .3), (B_ + .85, 'F5', .3), (B_ + 1.2, 'Bb5', .8), (B_ + 2.1, 'A5', .5)]: s.note(t, 'flute', k, 98, d)
    s.note(B_ + .6, 'glock', 'F6', 60, .6)
    # C: the Lantern Keeper: koto alone, soft
    s.note(C_, 'strings', ['F3', 'C4'], 52, CL); s.ramp(C_, D_, 'strings', 64, 44)
    s.run(C_ + .4, .3, 'koto', ['F4', 'C5'], 58, 1.1); s.run(C_ + 1.7, .3, 'koto', ['A4', 'F4'], 54, 1.1)
    s.run(C_ + 3.0, .3, 'koto', ['G4', 'C5'], 52, 1.1); s.run(C_ + 4.2, .3, 'koto', ['A4', 'F4'], 48, 1.1)
    # D: home in the fields: F major
    s.note(D_, 'harp', ['F2', 'C3', 'F3', 'A3', 'C4', 'F4'], 90, 2.6); s.run(D_, .06, 'harp', ['F4', 'A4', 'C5', 'F5', 'A5'], 82, 1.4)
    s.note(D_, 'strings', ['F2', 'C3', 'F3', 'A3', 'C4'], 86, 2.8); s.ramp(D_, END + .6, 'strings', 104, 44); s.note(D_, 'cello', 'F1', 88, 2.8)
    for t, k, d in [(D_ + .1, 'C5', .3), (D_ + .45, 'A5', .3), (D_ + .8, 'F5', 1.8)]: s.note(t, 'flute', k, 100, d)
    return s

def kenshi():
    # stillness: E minor pentatonic, koto and shakuhachi with long space, one cut of the taiko, a calm last chord
    s = Song(rev=94, vol={'koto':96, 'shakuhachi':100, 'strings':84, 'tubular':80, 'taiko':112, 'harp':84})
    s.note(0, 'strings', ['E3', 'B3'], 56, B_); s.ramp(0, B_, 'strings', 30, 76)
    s.run(.3, .45, 'koto', ['E4', 'G4', 'A4', 'B4', 'D5', 'E5'], 74, 1.4)
    for t, k, d in [(1.0, 'B4', 1.1), (2.3, 'A4', .5), (2.85, 'G4', .45), (3.35, 'E4', 1.0)]: s.note(t, 'shakuhachi', k, 92, d)
    s.note(.05, 'tubular', 'E4', 60, 3.0)
    # B: the raked yard: one cut, G major opens
    s.note(B_, 'taiko', 'E2', 118, 1.0); s.note(B_ + .02, 'tubular', 'B4', 74, 2.4)
    s.note(B_, 'strings', ['G3', 'D4', 'B4'], 76, 2.8); s.ramp(B_, C_, 'strings', 74, 98)
    s.run(B_ + .3, .2, 'koto', ['G4', 'A4', 'B4', 'D5', 'E5', 'G5'], 78, 1.2)
    for t, k, d in [(B_ + 1.4, 'D5', .5), (B_ + 1.95, 'B4', .7)]: s.note(t, 'shakuhachi', k, 94, d)
    # C: the Duelist: almost silence
    s.note(C_, 'strings', ['E3', 'B3'], 48, CL); s.ramp(C_, D_, 'strings', 58, 40); s.note(C_ + 1.2, 'koto', 'E5', 50, 1.4); s.note(C_ + 3.4, 'koto', 'B4', 46, 1.4)
    # D: calm: E minor (add nine)
    s.note(D_, 'taiko', 'E2', 104, 1.0); s.note(D_ + .02, 'tubular', 'E5', 76, 2.6)
    s.note(D_, 'strings', ['E2', 'B2', 'E3', 'G3', 'B3', 'F#4'], 80, 2.8); s.ramp(D_, END + .6, 'strings', 96, 40)
    s.note(D_, 'harp', ['E3', 'B3', 'E4', 'F#4', 'G4'], 76, 2.6)
    for t, k, d in [(D_ + .2, 'B4', .3), (D_ + .55, 'E5', 2.0)]: s.note(t, 'shakuhachi', k, 96, d)
    return s

def yamabushi():
    # the mountain's breath: D dorian, a choir drone, bells in the mist, a glassy shimmer, an open last chord
    s = Song(rev=110, vol={'oohs':96, 'choir':92, 'tubular':90, 'celesta':80, 'cello':92, 'harp':84, 'strings':84, 'glock':70})
    s.note(0, 'oohs', ['D3', 'A3'], 70, B_); s.ramp(0, B_, 'oohs', 30, 100); s.note(0, 'cello', 'D2', 72, B_); s.ramp(0, B_, 'cello', 40, 96)
    for t, k in [(.2, 'D5'), (1.4, 'A4'), (2.6, 'E5'), (3.6, 'D5')]: s.note(t, 'tubular', k, 74, 1.8)
    s.run(.9, .18, 'celesta', ['A5', 'E5', 'D5', 'B4'], 56, .6); s.run(3.0, .18, 'celesta', ['D6', 'A5', 'G5'], 52, .6)
    # B: the dojo in the mist: G major (the dorian sixth), choir opens, harp
    s.note(B_, 'choir', ['G3', 'B3', 'D4', 'G4'], 90, 2.8); s.ramp(B_, C_, 'choir', 90, 110)
    s.note(B_, 'cello', 'G2', 86, 2.8); s.note(B_ + .02, 'tubular', 'G4', 86, 2.4)
    s.run(B_, .08, 'harp', ['G3', 'B3', 'D4', 'G4', 'B4', 'D5', 'G5'], 78, 1.2)
    s.run(B_ + .9, .16, 'glock', ['B5', 'D6', 'E6'], 56, .7)
    # C: the Seer: the drone only, one bell
    s.note(C_, 'oohs', ['D3', 'A3'], 58, CL); s.ramp(C_, D_, 'oohs', 70, 46); s.note(C_ + 1.0, 'tubular', 'A4', 52, 1.6); s.note(C_ + 3.2, 'tubular', 'D5', 48, 1.6)
    # D: open: D with the sus and the ninth
    s.note(D_, 'choir', ['D3', 'A3', 'D4', 'E4', 'A4'], 94, 2.8); s.ramp(D_, END + .6, 'choir', 108, 44)
    s.note(D_, 'cello', 'D2', 92, 2.8); s.note(D_, 'strings', ['D3', 'A3', 'E4'], 70, 2.8)
    for t, k in [(D_ + .02, 'D5'), (D_ + .5, 'A4'), (D_ + 1.0, 'E5')]: s.note(t, 'tubular', k, 80, 2.0)
    s.run(D_ + .2, .14, 'celesta', ['D6', 'A5', 'E5', 'D5'], 56, .8)
    return s

def sohei():
    # the temple bell: C minor, choir and taiko, the bell's long ring, a resolved last chord
    s = Song(rev=104, vol={'tubular':96, 'choir':94, 'taiko':120, 'cello':94, 'strings':86, 'shakuhachi':92, 'oohs':86})
    s.note(0, 'tubular', ['C3', 'G3'], 100, 3.6); s.note(0, 'taiko', 'C2', 100, .8)
    s.note(.6, 'choir', ['C3', 'G3'], 70, B_ - .6); s.ramp(.6, B_, 'choir', 40, 96); s.note(0, 'cello', 'C2', 72, B_)
    pulse(s, 1.6, B_ - .2, .8, 'taiko', 'C2', 80, .6)
    for t, k, d in [(1.2, 'G4', .8), (2.2, 'Ab4', .4), (2.7, 'G4', .4), (3.2, 'Eb4', .9)]: s.note(t, 'shakuhachi', k, 90, d)
    # B: the bell tower: A-flat, the bell again
    s.note(B_, 'taiko', 'C2', 126, 1.0); s.note(B_ + .02, 'tubular', ['Ab2', 'Eb3'], 98, 2.6)
    s.note(B_, 'choir', ['Ab3', 'C4', 'Eb4'], 92, 2.8); s.ramp(B_, C_, 'choir', 96, 112); s.note(B_, 'cello', 'Ab1', 88, 2.8)
    s.note(B_, 'strings', ['Ab3', 'Eb4'], 70, 2.8)
    pulse(s, B_ + .8, C_ - .1, .8, 'taiko', 'C2', 84, .6)
    # C: the Bell Keeper: a hum and one far bell
    s.note(C_, 'oohs', ['C3', 'G3'], 58, CL); s.ramp(C_, D_, 'oohs', 68, 44); s.note(C_ + 1.3, 'tubular', 'G3', 56, 1.5); s.note(C_ + 3.5, 'tubular', 'Eb3', 52, 1.5)
    # D: C minor to C major: the bell rings out
    s.note(D_, 'taiko', 'C2', 124, 1.0); s.note(D_ + .26, 'taiko', 'G2', 100, .8)
    s.note(D_, 'tubular', ['C3', 'G3', 'C4'], 100, 2.8)
    s.note(D_, 'choir', ['C3', 'G3', 'C4', 'E4', 'G4'], 96, 2.8); s.ramp(D_, END + .6, 'choir', 110, 44); s.note(D_, 'cello', 'C2', 96, 2.8)
    return s

def wokou():
    # the tides: A minor, strings rising and falling like waves, horns on the swell, timpani thunder, a sea-wide last chord
    s = Song(rev=96, vol={'tremstr':96, 'horn':104, 'strings':94, 'timpani':108, 'cello':100, 'harp':86, 'oboe':88})
    s.note(0, 'tremstr', ['A2', 'E3', 'A3'], 80, B_)
    for i, (a, b) in enumerate([(0, 1.1), (1.1, 2.2), (2.2, 3.3), (3.3, B_)]): s.ramp(a, b, 'tremstr', 46 if i % 2 == 0 else 104, 104 if i % 2 == 0 else 50)
    s.note(0, 'cello', 'A1', 80, B_)
    for t, k, d in [(.5, 'A3', .4), (.95, 'E4', .4), (1.4, 'D4', .4), (1.85, 'C4', .7), (2.75, 'B3', .4), (3.2, 'C4', .4), (3.65, 'A3', .7)]: s.note(t, 'horn', k, 98, d)
    roll(s, 3.8, B_, 'timpani', 'E2', 40, 100)
    # B: the crane on the quay: F major on the big wave
    s.note(B_, 'timpani', 'F2', 120, 1.2); s.note(B_, 'perc', CRASH, 84, 1.8)
    s.note(B_, 'strings', ['F2', 'C3', 'F3', 'A3', 'C4'], 88, 2.8); s.ramp(B_, C_, 'strings', 96, 116); s.note(B_, 'cello', 'F1', 92, 2.8)
    for t, k, d in [(B_ + .35, 'C4', .35), (B_ + .75, 'F4', .35), (B_ + 1.15, 'A4', .9), (B_ + 2.15, 'G4', .55)]: s.note(t, 'horn', k, 100, d)
    s.run(B_ + .1, .07, 'harp', ['F3', 'A3', 'C4', 'F4', 'A4', 'C5'], 76, 1.0)
    # C: the Broker: the sea breathes under the words
    s.note(C_, 'tremstr', ['A2', 'E3'], 60, CL); s.ramp(C_, C_ + 1.4, 'tremstr', 70, 46); s.ramp(C_ + 1.4, C_ + 3.0, 'tremstr', 46, 60); s.ramp(C_ + 3.0, D_, 'tremstr', 60, 48)
    s.note(C_ + 1.0, 'oboe', 'E5', 56, .8); s.note(C_ + 1.9, 'oboe', 'C5', 52, .8); s.note(C_ + 3.2, 'oboe', 'D5', 50, .8); s.note(C_ + 4.1, 'oboe', 'A4', 46, .8)
    # D: the open sea: A minor, horns high
    s.note(D_, 'timpani', 'A1', 124, 1.6); s.note(D_, 'perc', CRASH, 92, 2.2)
    s.note(D_, 'strings', ['A2', 'E3', 'A3', 'C4', 'E4'], 92, 2.8); s.ramp(D_, END + .6, 'strings', 110, 44); s.note(D_, 'cello', 'A1', 98, 2.8)
    for t, k, d in [(D_ + .15, 'E4', .3), (D_ + .5, 'A4', .3), (D_ + .85, 'C5', 1.7)]: s.note(t, 'horn', k, 102, d)
    return s

def warrior():
    # war drums: E minor, taiko and low brass on an ostinato, a C-major charge, a power chord to finish
    s = Song(rev=70, vol={'taiko':124, 'trombone':104, 'tuba':100, 'brass':100, 'strings':90, 'timpani':108, 'melotom':96})
    pat = [(0, 108), (.3, 70), (.6, 96), (.75, 80), (.9, 104), (1.2, 70), (1.5, 96), (1.65, 84)]
    for bar in range(3):
        for t, v in pat: s.note(bar * 1.8 + t - .0, 'taiko', 'E2', v, .4)
    for i in range(int(B_ / .3)): s.note(i * .3, 'tuba', ['E1', 'E1', 'G1', 'E1', 'B1', 'E1'][i % 6], 84, .26)
    for t, k, d in [(.9, 'E3', .4), (1.5, 'G3', .4), (2.1, 'B3', .7), (3.0, 'A3', .4), (3.5, 'G3', .7)]: s.note(t, 'trombone', k, 100, d)
    s.note(0, 'strings', ['E2', 'B2'], 66, B_); s.ramp(0, B_, 'strings', 40, 98)
    # B: the yard: C major charge
    s.note(B_, 'taiko', 'E2', 127, 1.0); s.note(B_, 'timpani', 'C2', 118, 1.2); s.note(B_, 'perc', CRASH, 96, 1.6)
    s.note(B_, 'brass', ['C3', 'G3', 'C4', 'E4'], 104, 1.4); s.note(B_, 'tuba', 'C1', 96, 2.8)
    s.note(B_, 'strings', ['C3', 'G3', 'C4'], 86, 2.8); s.ramp(B_, C_, 'strings', 96, 114)
    for bar in range(2):
        for t, v in pat[2:]: s.note(B_ + .3 + bar * 1.35 + t * .75, 'taiko', 'E2', v - 6, .35)
    # C: the Drill Master: a heartbeat on the drums
    for i in range(int((D_ - C_) / .7)): s.note(C_ + i * .7, 'taiko', 'E2', 70, .4); s.note(C_ + i * .7 + .22, 'taiko', 'E2', 54, .3)
    s.note(C_, 'strings', ['E2', 'B2'], 56, CL); s.ramp(C_, D_, 'strings', 66, 46)
    # D: the power chord
    roll(s, D_ - .4, D_, 'melotom', 'E3', 60, 110, .05)
    s.note(D_, 'taiko', 'E2', 127, 1.2); s.note(D_ + .3, 'taiko', 'B2', 110, .8); s.note(D_, 'timpani', 'E2', 124, 1.6); s.note(D_, 'perc', CRASH, 100, 2.2)
    s.note(D_, 'brass', ['E2', 'B2', 'E3', 'B3', 'E4'], 108, 2.6); s.ramp(D_, END + .6, 'brass', 114, 46)
    s.note(D_, 'trombone', ['E3', 'B3'], 100, 2.6); s.note(D_, 'tuba', 'E1', 100, 2.8); s.note(D_, 'strings', ['E2', 'B2', 'E3', 'G3', 'B3'], 86, 2.8)
    return s

def chumpz():
    # the cove: C major calypso, steel drums and marimba, a bass that walks, shakers and congas, a whistle at the end
    s = Song(rev=60, vol={'steeldrums':104, 'marimba':94, 'ebass':100, 'perc':94, 'trumpet':92, 'strings':76})
    beat = .25
    def groove(t0, t1, chords):
        i = 0; t = t0
        while t < t1 - 1e-6:
            s.note(t, 'perc', SHAKER, 54 if i % 2 else 70, .1)
            if i % 4 == 0: s.note(t, 'perc', KICK, 92, .1)
            if i % 4 == 2: s.note(t, 'perc', CONGA_L, 74, .1)
            if i % 8 in (3, 6): s.note(t, 'perc', CONGA_H, 70, .1)
            ch = chords[int((t - t0) / (beat * 8)) % len(chords)]
            if i % 4 in (1, 3): s.note(t, 'marimba', ch[1:], 70, .2)
            if i % 4 == 0: s.note(t, 'ebass', ch[0], 92, .3)
            if i % 4 == 2: s.note(t, 'ebass', ch[0][:-1] + str(int(ch[0][-1]) + 1), 76, .2)
            i += 1; t += beat
    groove(0, B_, [['C2', 'E4', 'G4', 'C5'], ['F2', 'F4', 'A4', 'C5'], ['G2', 'D4', 'G4', 'B4'], ['C2', 'E4', 'G4', 'C5']])
    for t, k, d in [(.5, 'E5', .2), (.75, 'G5', .2), (1.0, 'C6', .45), (1.5, 'A5', .2), (1.75, 'C6', .2), (2.0, 'A5', .45), (2.5, 'B5', .2), (2.75, 'G5', .2), (3.0, 'D5', .45), (3.5, 'E5', .2), (3.75, 'G5', .5)]: s.note(t, 'steeldrums', k, 96, d)
    # B: the Banana Bar: F major, trumpets join
    s.note(B_, 'perc', CRASH, 80, 1.4)
    groove(B_, C_, [['F2', 'F4', 'A4', 'C5'], ['G2', 'D4', 'G4', 'B4'], ['C2', 'E4', 'G4', 'C5']])
    for t, k, d in [(B_, 'A5', .2), (B_ + .25, 'C6', .2), (B_ + .5, 'F6', .5), (B_ + 1.0, 'E6', .2), (B_ + 1.25, 'D6', .2), (B_ + 1.5, 'C6', .5), (B_ + 2.0, 'D6', .25), (B_ + 2.25, 'B5', .3)]: s.note(t, 'steeldrums', k, 98, d)
    s.note(B_ + .5, 'trumpet', ['A4', 'C5'], 84, .25); s.note(B_ + 1.5, 'trumpet', ['G4', 'C5'], 80, .25)
    # C: Big Chain: the band lays back
    i = 0; t = C_
    while t < D_ - .05: s.note(t, 'perc', SHAKER, 46, .1); s.note(t, 'marimba', ['E4', 'G4'] if i % 8 < 4 else ['F4', 'A4'], 46, .2) if i % 2 else None; i += 1; t += beat
    for k, nn in enumerate(['C2', 'F2', 'G2', 'C2', 'G2']): s.note(C_ + k, 'ebass', nn, 70 if k == 0 else 66, .5)
    # D: the big finish: C major, a whistle
    s.note(D_, 'perc', CRASH, 96, 2.0); s.note(D_, 'perc', KICK, 110, .2); s.note(D_ + .12, 'perc', WHISTLE, 80, .4)
    for t, k, d in [(D_, 'G5', .2), (D_ + .25, 'E5', .2), (D_ + .5, 'G5', .2), (D_ + .75, 'C6', 1.6)]: s.note(t, 'steeldrums', k, 100, d)
    s.note(D_ + .75, 'marimba', ['C4', 'E4', 'G4', 'C5'], 86, 1.2); s.note(D_ + .75, 'ebass', 'C2', 98, 1.6)
    s.note(D_ + .75, 'trumpet', ['E4', 'G4', 'C5'], 90, 1.4); s.ramp(D_ + .75, END + .6, 'trumpet', 110, 40)
    s.note(D_ + .75, 'strings', ['C3', 'G3', 'E4'], 70, 2.0)
    return s

def saints_la():
    # the block: E-flat funk, a slap bass riff, tight drums, brass stabs, a big last hit
    s = Song(rev=50, vol={'slap':104, 'brass':100, 'perc':100, 'epiano':84, 'tenor':94, 'strings':72})
    step = .15   # (16ths at 100 bpm)
    riff = [('Eb2', 100), (None, 0), ('Eb3', 82), ('Eb2', 90), (None, 0), ('Db3', 80), ('Bb2', 86), (None, 0), ('Eb2', 98), (None, 0), ('Gb2', 84), ('G2', 88), (None, 0), ('Bb2', 86), ('Db3', 80), ('Eb3', 84)]
    def groove(t0, t1, vol=1.0, riffs=True):
        i = 0; t = t0
        while t < t1 - 1e-6:
            k = i % 16
            s.note(t, 'perc', HATC, int((70 if k % 2 == 0 else 52) * vol), .05)
            if k in (0, 10): s.note(t, 'perc', KICK, int(100 * vol), .1)
            if k in (4, 12): s.note(t, 'perc', SNARE, int(96 * vol), .1)
            if k == 7: s.note(t, 'perc', SNARE, int(48 * vol), .05)
            if riffs:
                nk, v = riff[k]
                if nk: s.note(t, 'slap', nk, int(v * vol), step * .9)
            i += 1; t += step
    groove(.6, B_)
    s.note(0, 'perc', HATO, 60, .5); s.note(.3, 'perc', SNARE, 70, .1); s.note(.45, 'perc', SNARE, 80, .1)
    for t in [1.5, 2.7, 3.9]: s.note(t, 'brass', ['Bb3', 'Db4', 'F4'], 96, .18)
    s.note(.6, 'epiano', ['G3', 'Bb3', 'Db4', 'F4'], 60, 1.6); s.note(3.0, 'epiano', ['Ab3', 'C4', 'Eb4', 'Gb4'], 58, 1.4)
    # B: the court: A-flat nine, a crash, the sax answers
    s.note(B_, 'perc', CRASH, 100, 1.6); s.note(B_, 'brass', ['Ab3', 'C4', 'Eb4', 'Gb4', 'Bb4'], 104, .4)
    groove(B_ + .15, C_)
    for t, k, d in [(B_ + .6, 'Eb5', .2), (B_ + .9, 'Gb5', .2), (B_ + 1.2, 'Ab5', .4), (B_ + 1.8, 'Gb5', .2), (B_ + 2.1, 'Eb5', .5)]: s.note(t, 'tenor', k, 94, d)
    for t in [B_ + 1.5, B_ + 2.4]: s.note(t, 'brass', ['Ab3', 'C4', 'Eb4'], 92, .16)
    # C: the Greeter: just the hats and the low riff
    groove(C_, D_ - .3, .55, riffs=False); s.note(C_, 'slap', 'Eb2', 76, .4); s.note(C_ + 1.2, 'slap', 'Bb1', 70, .4); s.note(C_ + 2.4, 'slap', 'Db2', 70, .3); s.note(C_ + 3.6, 'slap', 'Eb2', 70, .4)
    s.note(C_, 'epiano', ['G3', 'Bb3', 'Db4', 'F4'], 50, 2.4); s.note(C_ + 2.4, 'epiano', ['Ab3', 'C4', 'Eb4', 'Gb4'], 46, D_ - C_ - 2.6)
    # D: the hit
    for t in [D_ - .3, D_ - .15]: s.note(t, 'perc', SNARE, 90, .08)
    s.note(D_, 'perc', CRASH, 104, 2.2); s.note(D_, 'perc', KICK, 116, .2)
    s.note(D_, 'brass', ['Eb3', 'Bb3', 'Eb4', 'G4', 'Bb4'], 108, 2.2); s.ramp(D_, END + .6, 'brass', 112, 40)
    s.note(D_, 'slap', 'Eb2', 104, 1.6); s.note(D_, 'strings', ['Eb3', 'Bb3', 'G4'], 70, 2.6)
    s.note(D_ + .3, 'tenor', 'Bb4', 90, .2); s.note(D_ + .55, 'tenor', 'Eb5', 94, 1.6)
    return s

def cute_creepy():
    # a moonlit waltz: A minor in three, pizzicato and celesta, a hushed choir, a little bell, a spooky-sweet last chord
    s = Song(rev=100, vol={'pizz':98, 'celesta':96, 'oohs':90, 'glock':80, 'tubular':78, 'harp':84, 'clarinet':86})
    beat = .42
    chords = [['A2', 'C4', 'E4'], ['E2', 'B3', 'E4'], ['F2', 'A3', 'C4'], ['E2', 'G#3', 'B3']]
    def waltz(t0, t1, vol=1.0):
        i = 0; t = t0
        while t < t1 - 1e-6:
            ch = chords[(i // 3) % len(chords)]
            if i % 3 == 0: s.note(t, 'pizz', ch[0], int(90 * vol), .3)
            else: s.note(t, 'celesta', ch[1:], int(62 * vol), .3)
            i += 1; t += beat
    waltz(0, B_)
    s.note(0, 'oohs', ['A3', 'E4'], 60, B_); s.ramp(0, B_, 'oohs', 30, 84)
    for t, k, d in [(.42, 'E5', .4), (.84, 'A5', .4), (1.26, 'C6', .8), (2.1, 'B5', .4), (2.52, 'G#5', .4), (2.94, 'E5', .8), (3.78, 'F5', .5)]: s.note(t, 'glock', k, 82, d)
    # B: the manor under the moon: F major, a bell, the choir rises
    s.note(B_, 'tubular', 'A4', 80, 2.4); s.note(B_, 'harp', ['F2', 'C3', 'F3', 'A3', 'C4'], 80, 2.2)
    s.note(B_, 'oohs', ['F3', 'A3', 'C4', 'F4'], 84, 2.8); s.ramp(B_, C_, 'oohs', 80, 104)
    chords[:] = [['F2', 'A3', 'C4'], ['C2', 'G3', 'C4'], ['D2', 'F3', 'A3'], ['E2', 'G#3', 'B3']]
    waltz(B_ + beat, C_)
    s.run(B_ + .3, .1, 'celesta', ['C5', 'E5', 'A5', 'C6', 'E6'], 70, .5)
    for t, k, d in [(B_ + 1.26, 'A5', .4), (B_ + 1.68, 'G5', .4), (B_ + 2.1, 'F5', .7)]: s.note(t, 'clarinet', k, 80, d)
    # C: Mamoru: the waltz tiptoes
    chords[:] = [['A2', 'C4', 'E4'], ['E2', 'B3', 'E4']]
    waltz(C_, D_ - .2, .55); s.note(C_, 'oohs', ['A3', 'E4'], 50, D_ - C_ - .2); s.ramp(C_, D_, 'oohs', 64, 40)
    # D: the end of the dance: A minor with a raised sixth, the bell
    s.note(D_, 'tubular', ['A4', 'E5'], 84, 2.6); s.note(D_, 'pizz', 'A2', 100, .5)
    s.note(D_, 'harp', ['A2', 'E3', 'A3', 'C4', 'F#4'], 84, 2.6); s.run(D_ + .1, .08, 'celesta', ['A5', 'C6', 'E6', 'F#6', 'A6'], 74, 1.2)
    s.note(D_, 'oohs', ['A3', 'C4', 'E4', 'F#4'], 90, 2.8); s.ramp(D_, END + .6, 'oohs', 100, 40)
    s.note(D_ + .55, 'glock', 'A6', 70, 1.4)
    return s

VILLAGES = { 'ronin':ronin, 'samurai':samurai, 'shogun':shogun, 'bushi':bushi, 'buke':buke, 'ashigaru':ashigaru, 'kenshi':kenshi,
             'yamabushi':yamabushi, 'sohei':sohei, 'wokou':wokou, 'warrior':warrior, 'chumpz':chumpz, 'saints-la':saints_la,
             'cute-creepy':cute_creepy }

# ---- mix and level ----
def read(f):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '2', '-ar', '44100', '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype='<f4').reshape(-1, 2).T.astype(float)
def kw(x, fs=44100):
    f0, G, Q = 1681.974450955533, 3.999843853973347, 0.7071752369554196
    K = np.tan(np.pi * f0 / fs); Vh = 10 ** (G / 20); Vb = Vh ** 0.4996667741545416; a0 = 1 + K / Q + K * K
    y = lfilter([(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0], [1, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0], x)
    f0, Q = 38.13547087602444, 0.5003270373238773; K = np.tan(np.pi * f0 / fs); d = 1 + K / Q + K * K
    return lfilter([1, -2, 1], [1, 2 * (K * K - 1) / d, (1 - K / Q + K * K) / d], y)
def integrated(x, fs=44100):
    y = np.sum(kw(x, fs) ** 2, axis=0); w = int(.4 * fs); h = int(.1 * fs)
    ms = np.array([np.mean(y[i:i + w]) for i in range(0, len(y) - w, h)]); ms = ms[ms > 0]
    L = -0.691 + 10 * np.log10(ms); ms = ms[L > -70]; L1 = -0.691 + 10 * np.log10(np.mean(ms)); ms = ms[(-0.691 + 10 * np.log10(ms)) > L1 - 10]
    return -0.691 + 10 * np.log10(np.mean(ms))
def tp(x): return 20 * np.log10(np.max(np.abs(resample_poly(x, 4, 1, axis=1))) + 1e-12)
def limit(x, ceil, la=64, rel=0.9995):
    from scipy.ndimage import maximum_filter1d
    a = np.max(np.abs(x), axis=0); need = np.minimum(1.0, ceil / np.maximum(maximum_filter1d(a, 2 * la + 1), 1e-9))
    g = np.empty_like(need); cur = 1.0
    for i in range(len(need)): cur = min(need[i], 1 - (1 - cur) * rel); g[i] = cur
    return x * g
def render(v, work):
    s = VILLAGES[v](); mid = os.path.join(work, v + '.mid'); wav = os.path.join(work, v + '.wav'); s.save(mid)
    subprocess.run(['fluidsynth', '-ni', '-q', '-g', '0.6', '-r', '44100', '-o', 'synth.reverb.active=1', '-o', 'synth.chorus.active=0', '-F', wav, SF, mid], check=True, capture_output=True)
    x = read(wav)
    a = np.max(np.abs(x), axis=0); i0 = int(np.argmax(a > a.max() * 1e-3)); x = x[:, max(0, i0 - 44):]   # (the first note at 0 s)
    x = x[:, :int((END + .9) * 44100)]; f = int(.6 * 44100); x[:, -f:] *= np.linspace(1, 0, f) ** 2
    TARGET, CEIL = -16.5, 10 ** (-1.7 / 20)
    y = x * 10 ** ((TARGET - integrated(x)) / 20)
    for _ in range(4):
        if np.max(np.abs(y)) > CEIL: y = limit(y, CEIL)
        d = TARGET - integrated(y)
        if abs(d) < .2: break
        y = y * 10 ** (d / 20)
    tmp = os.path.join(work, v + '.lev.wav'); out = os.path.join(REPO, 'assets', 'audio', 'music', 'arrive-' + v + '.mp3')
    w = wave.open(tmp, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(44100); w.writeframes((np.clip(y, -1, 1).T * 32767).astype('<i2').tobytes()); w.close()
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-b:a', '160k', '-ar', '44100', out], check=True)
    z = read(out)
    print('%-12s len %.2f s  I %.1f LUFS  TP %.1f dBTP  %d KB' % (v, z.shape[1] / 44100, integrated(z), tp(z), os.path.getsize(out) // 1024))
if __name__ == '__main__':
    work = sys.argv[1]; os.makedirs(work, exist_ok=True)
    for v in (sys.argv[2:] or list(VILLAGES)): render(v, work)
