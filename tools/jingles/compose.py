# tools/jingles: the Quest complete / Progress jingles (Dec 19; Miguel picked Marimba hop for Quest complete and Celesta
# for Progress: assets/audio/progression/quest-complete.mp3, progress-milestone.mp3). Original melodies written as MIDI here,
# played on recorded instruments by fluidsynth with the MuseScore General soundfont (MIT; Debian/Ubuntu package
# musescore-general-soundfont), levelled to the sounds they replace by prep.py. Steps (numpy, scipy, mido, ffmpeg):
#   python compose.py                      -> mid/<id>.mid + meta.json (all the options: zq-* Quest complete, zp-* Progress)
#   for each: fluidsynth -ni -q -g 0.7 -r 44100 -o synth.reverb.active=1 -o synth.chorus.active=0 -F wav/<id>.wav \
#             /usr/share/sounds/sf3/MuseScore_General_Full.sf3 mid/<id>.mid
#   python prep.py .                        -> mp3/<id>.mp3 (Quest -13.1 / Progress -11.6 LUFS max momentary, under -1.5 dBTP)
# Every option's first note is at 0 s. GM programs (0-based).
import mido, os, sys, json, math
OUT = os.path.join(os.path.dirname(__file__), 'mid')
GM = dict(celesta=8, glock=9, musicbox=10, vibes=11, marimba=12, tubular=14, pizz=45, harp=46, timpani=47, strings=48,
          slowstr=49, choir=52, ohit=55, trumpet=56, horn=60, brass=61, flute=73, piccolo=72, shakuhachi=77, shamisen=106,
          koto=107, taiko=116, revcym=119, ocarina=79, kalimba=108, tremstr=44)
def n(s):  # note name -> midi number, e.g. 'C4', 'F#5', 'Bb3'
    base = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)[s[0]]; i = 1
    while i < len(s) and s[i] in '#b': base += 1 if s[i] == '#' else -1; i += 1
    return base + 12 * (int(s[i:]) + 1)
def song(name, events, tempo_s=None, rev=70, vol=None):
    """events: (t, instrument|'perc', note(s), vel, dur). One channel per instrument (perc = 9)."""
    mid = mido.MidiFile(ticks_per_beat=960); tr = mido.MidiTrack(); mid.tracks.append(tr)
    tr.append(mido.MetaMessage('set_tempo', tempo=500000))  # 120 bpm: 1 s = 1920 ticks
    tps = 1920
    chans = {}; msgs = []
    for t, ins, notes, vel, dur in events:
        if ins == 'perc': ch = 9
        else:
            if ins not in chans: chans[ins] = [c for c in range(16) if c != 9][len(chans)]
            ch = chans[ins]
        for nn in (notes if isinstance(notes, (list, tuple)) else [notes]):
            k = n(nn) if isinstance(nn, str) else nn
            msgs.append((int(t * tps), 1, mido.Message('note_on', channel=ch, note=k, velocity=vel)))
            msgs.append((int((t + dur) * tps), 0, mido.Message('note_off', channel=ch, note=k, velocity=0)))
    setup = []
    for ins, ch in chans.items():
        setup.append(mido.Message('program_change', channel=ch, program=GM[ins]))
        setup.append(mido.Message('control_change', channel=ch, control=91, value=rev))
        setup.append(mido.Message('control_change', channel=ch, control=93, value=0))
        setup.append(mido.Message('control_change', channel=ch, control=7, value=(vol or {}).get(ins, 100)))
    setup.append(mido.Message('control_change', channel=9, control=91, value=rev))
    for m in setup: tr.append(m.copy(time=0))
    msgs.sort(key=lambda x: (x[0], x[1]))
    last = 0
    for tick, _, m in msgs: tr.append(m.copy(time=tick - last)); last = tick
    tr.append(mido.MetaMessage('end_of_track', time=tps // 2))
    mid.save(os.path.join(OUT, name + '.mid'))

def run(notes, t0, step, ins, vel, dur, accent_last=0):
    return [(t0 + i * step, ins, x, vel + (accent_last if i == len(notes) - 1 else 0), dur) for i, x in enumerate(notes)]

J = {}
# ---------------- Quest complete (bigger) ----------------
J['zq-harp-bells'] = ('quest', 'Harp and bells', 'A harp sweeps up and lands on a ringing bell chord over soft strings.',
  run(['C4', 'D4', 'E4', 'G4', 'A4', 'C5', 'D5', 'E5', 'G5', 'A5', 'C6'], 0, .025, 'harp', 88, .9)
  + [(.27, 'celesta', ['C6', 'E6', 'G6'], 105, 1.3), (.27, 'glock', 'C7', 80, 1.2), (0, 'strings', ['C4', 'E4', 'G4', 'C5'], 72, 1.7)])
J['zq-fanfare'] = ('quest', 'Brass fanfare', 'Two short brass notes and a big held chord, with timpani and a cymbal.',
  [(0, 'brass', ['G4', 'D5'], 108, .09), (.12, 'brass', ['G4', 'D5'], 108, .09), (.24, 'brass', ['C5', 'E5', 'G5'], 118, 1.0),
   (0, 'trumpet', 'G5', 100, .09), (.12, 'trumpet', 'G5', 100, .09), (.24, 'trumpet', 'C6', 112, 1.0),
   (0, 'timpani', 'G2', 110, .12), (.12, 'timpani', 'G2', 110, .12), (.24, 'timpani', 'C2', 125, 1.0),
   (.24, 'perc', 49, 80, 1.5), (.24, 'strings', ['C4', 'G4', 'C5', 'E5'], 80, 1.2)])
J['zq-discovery'] = ('quest', 'Discovery', 'A bright run of celesta notes climbing to a sparkling chord: something found.',
  run(['G5', 'C6', 'E6', 'G6', 'B6', 'D7'], 0, .06, 'celesta', 100, .5)
  + [(.36, 'celesta', ['C6', 'E6', 'G6', 'C7'], 110, 1.3), (.36, 'glock', ['E7', 'G7'], 70, 1.0),
     (0, 'harp', ['C3', 'G3', 'C4'], 70, 1.6), (.36, 'strings', ['C4', 'E4', 'B4', 'E5'], 75, 1.3)])
J['zq-heroic'] = ('quest', 'Heroic horns', 'Horns call up in three steps to a bold chord, with timpani.',
  [(0, 'horn', ['G3', 'E3'], 105, .14), (.15, 'horn', ['C4', 'G3'], 108, .14), (.3, 'horn', ['E4', 'C4'], 118, 1.1),
   (0, 'timpani', 'G2', 105, .14), (.3, 'timpani', 'C2', 125, 1.1), (.3, 'perc', 57, 70, 1.4),
   (.3, 'strings', ['C4', 'G4', 'C5', 'E5'], 90, 1.1), (.3, 'trumpet', 'G5', 92, 1.0)])
J['zq-shrine'] = ('quest', 'Shrine light', 'A temple bell, a harp arpeggio and a choir chord rising like light.',
  [(0, 'tubular', 'C5', 110, 1.8)] + run(['C4', 'E4', 'G4', 'C5', 'E5', 'G5', 'C6'], 0, .045, 'harp', 92, 1.0)
  + [(0, 'choir', ['C4', 'E4', 'G4', 'C5'], 95, 1.8), (.3, 'celesta', ['E6', 'G6', 'C7'], 85, 1.2)])
J['zq-taiko-koto'] = ('quest', 'Taiko and koto', 'A taiko hit with a quick koto run and a shakuhachi call on top.',
  [(0, 'taiko', 'C3', 127, .5), (.13, 'taiko', 'C3', 112, .5)]
  + run(['D4', 'E4', 'G4', 'A4', 'B4', 'D5'], 0, .045, 'koto', 105, .7)
  + [(.27, 'koto', ['D4', 'A4', 'D5'], 112, 1.2), (.27, 'shakuhachi', 'A5', 95, 1.0), (.27, 'strings', ['D4', 'A4', 'D5'], 70, 1.2)])
J['zq-music-box'] = ('quest', 'Music box', 'A music box plays a little rising tune over warm strings. Gentle.',
  run(['C6', 'E6', 'G6', 'C7', 'E7'], 0, .08, 'musicbox', 105, .8)
  + [(.4, 'musicbox', ['G6', 'C7'], 100, 1.0), (0, 'strings', ['C4', 'G4', 'E5'], 70, 1.4), (0, 'harp', 'C3', 80, 1.2)])
J['zq-flute'] = ('quest', 'Flute flourish', 'A flute runs up to a long high note, with harp and strings under it.',
  run(['G5', 'A5', 'B5', 'C6', 'D6', 'E6'], 0, .04, 'flute', 100, .1)
  + [(.24, 'flute', 'G6', 108, .9), (.24, 'harp', ['C4', 'E4', 'G4', 'C5'], 90, 1.2), (.24, 'strings', ['C4', 'G4', 'C5', 'E5'], 82, 1.1),
     (.24, 'glock', 'G7', 60, .8)])
J['zq-victory'] = ('quest', 'Victory', 'Strings and brass punch out a short victory phrase.',
  [(0, 'strings', ['C5', 'E5'], 110, .1), (.1, 'strings', ['D5', 'F5'], 110, .1), (.2, 'strings', ['E5', 'G5'], 118, .9),
   (0, 'brass', ['C4', 'G4'], 105, .1), (.1, 'brass', ['D4', 'A4'], 105, .1), (.2, 'brass', ['C4', 'E4', 'G4', 'C5'], 118, .9),
   (.2, 'timpani', 'C2', 120, .8), (.2, 'perc', 49, 65, 1.2)])
J['zq-tubular'] = ('quest', 'Temple bells', 'Two deep temple bells and a ringing high chord.',
  [(0, 'tubular', 'G4', 112, 1.6), (.16, 'tubular', 'C5', 118, 1.8), (.16, 'celesta', ['C6', 'G6'], 80, 1.3), (.16, 'strings', ['C4', 'G4'], 70, 1.4)])
J['zq-marimba'] = ('quest', 'Marimba hop', 'A bouncy marimba line with pizzicato strings. Playful.',
  run(['C5', 'E5', 'G5', 'C6'], 0, .07, 'marimba', 110, .3) + [(.28, 'marimba', ['E6', 'G6'], 115, .6),
  (0, 'pizz', ['C4', 'G4'], 100, .2), (.28, 'pizz', ['C4', 'E4', 'C5'], 105, .3), (.28, 'glock', 'C7', 60, .7)])
J['zq-shamisen'] = ('quest', 'Shamisen', 'A quick shamisen figure answered by a taiko hit.',
  run(['A4', 'C5', 'D5', 'E5', 'A5'], 0, .055, 'shamisen', 110, .3) + [(.22, 'taiko', 'C3', 125, .5), (.22, 'shamisen', ['A4', 'E5', 'A5'], 118, .9),
  (.22, 'shakuhachi', 'E6', 80, .8)])

J['zq-secret'] = ('quest', 'Secret found', 'A mysterious harp run that opens up into a bright chord with celesta and strings.',
  run(['C4', 'E4', 'G#4', 'C5', 'E5', 'G#5'], 0, .05, 'harp', 92, .8)
  + [(.3, 'harp', ['A3', 'E4', 'A4', 'C#5'], 96, 1.4), (.3, 'celesta', ['A5', 'C#6', 'E6'], 100, 1.3), (.3, 'strings', ['A3', 'E4', 'C#5', 'A5'], 78, 1.4),
     (0, 'strings', ['C4', 'G#4'], 55, .3)])
J['zq-ocarina'] = ('quest', 'Ocarina', 'A clay ocarina plays a quick rising phrase and holds the top note over a harp chord.',
  run(['G5', 'A5', 'B5', 'D6'], 0, .07, 'ocarina', 100, .1)
  + [(.28, 'ocarina', 'E6', 108, 1.0), (.28, 'harp', ['E3', 'B3', 'E4', 'G#4', 'B4'], 92, 1.4), (.28, 'strings', ['E4', 'B4', 'G#5'], 70, 1.2), (.28, 'glock', 'B6', 50, .8)])
J['zq-swell'] = ('quest', 'Orchestra swell', 'Strings rush up into a full orchestra chord with brass, timpani and a cymbal.',
  [(0, 'tremstr', ['G3', 'D4'], 60, .1), (.1, 'tremstr', ['A3', 'E4'], 80, .1), (.2, 'tremstr', ['B3', 'F#4'], 100, .1)]
  + [(.3, 'strings', ['D4', 'A4', 'D5', 'F#5'], 112, 1.1), (.3, 'brass', ['D4', 'F#4', 'A4', 'D5'], 112, 1.0), (.3, 'horn', ['A3', 'D4'], 105, 1.0),
     (.3, 'timpani', 'D2', 125, .9), (.3, 'perc', 49, 85, 1.5)] + run(['D5', 'F#5', 'A5', 'D6', 'F#6'], .3, .03, 'harp', 80, .8))
J['zq-kalimba'] = ('quest', 'Kalimba magic', 'A kalimba and harp twinkle up to a soft, magical chord.',
  run(['C5', 'E5', 'G5', 'B5', 'C6', 'E6'], 0, .055, 'kalimba', 105, .5)
  + [(.33, 'kalimba', ['C5', 'G5', 'E6'], 108, 1.0), (.33, 'harp', ['C3', 'G3', 'E4', 'B4'], 88, 1.4), (.33, 'celesta', 'G6', 70, 1.0)])

# ---------------- Progress (small) ----------------
J['zp-harp'] = ('progress', 'Harp rise', 'Four quick harp notes up, with a soft low note under them.', run(['C5', 'E5', 'G5', 'C6'], 0, .04, 'harp', 100, .7) + [(0, 'harp', 'C3', 75, .9)])
J['zp-celesta'] = ('progress', 'Celesta', 'Three celesta notes up over a soft harp chord.', run(['G5', 'C6', 'E6'], 0, .06, 'celesta', 105, .6) + [(0, 'harp', ['C3', 'G3', 'E4'], 70, .9), (0, 'strings', ['C4', 'G4'], 50, .8)])
J['zp-glock'] = ('progress', 'Glockenspiel', 'A bright two-note ding over a harp chord.', run(['E6', 'G6'], 0, .08, 'glock', 95, .6) + [(0, 'harp', ['C4', 'E4', 'G4'], 80, .8)])
J['zp-music-box'] = ('progress', 'Music box', 'Three music-box notes over soft strings.', run(['C6', 'E6', 'G6'], 0, .07, 'musicbox', 105, .6) + [(0, 'strings', ['C4', 'G4', 'E5'], 55, .8)])
J['zp-koto'] = ('progress', 'Koto run', 'A quick four-note koto run with a low koto note.', run(['D5', 'E5', 'G5', 'A5'], 0, .05, 'koto', 108, .6) + [(0, 'koto', 'D3', 95, .8)])
J['zp-bell'] = ('progress', 'Temple bell and harp', 'One soft temple bell over a harp chord.', [(0, 'tubular', 'G5', 100, .9), (0, 'harp', ['G3', 'D4', 'G4'], 72, .9)])
J['zp-pizz'] = ('progress', 'Pizzicato', 'Two plucked string notes.', run(['G4', 'C5'], 0, .08, 'pizz', 115, .3))
J['zp-marimba'] = ('progress', 'Marimba', 'Three warm marimba notes up over a low chord.', run(['G4', 'C5', 'E5'], 0, .06, 'marimba', 108, .4) + [(0, 'marimba', ['C3', 'G3'], 100, .6), (0, 'strings', ['C4', 'G4'], 45, .7)])
J['zp-vibes'] = ('progress', 'Vibraphone', 'A soft vibraphone arpeggio over strings.', run(['C5', 'E5', 'G5', 'B5'], 0, .05, 'vibes', 100, .8) + [(0, 'strings', ['C4', 'G4'], 50, .9)])
J['zp-flute'] = ('progress', 'Flute lift', 'A short flute slur up.', [(0, 'flute', 'G5', 95, .08), (.07, 'flute', 'C6', 105, .35)])
J['zp-sparkle'] = ('progress', 'Sparkle', 'Four quick celesta notes up, with harp under them.', run(['C6', 'E6', 'G6', 'C7'], 0, .035, 'celesta', 100, .5) + [(0, 'harp', ['C4', 'G4'], 80, .8)])
J['zp-shakuhachi'] = ('progress', 'Bamboo flute', 'A breathy bamboo flute slur over a koto pluck.', [(0, 'shakuhachi', 'D5', 95, .1), (.08, 'shakuhachi', 'A5', 105, .35), (0, 'koto', ['D4', 'A4'], 90, .7)])
J['zp-ocarina'] = ('progress', 'Ocarina', 'Two ocarina notes over a harp chord.', [(0, 'ocarina', 'E5', 100, .1), (.09, 'ocarina', 'A5', 108, .4), (0, 'harp', ['A3', 'E4', 'C#5'], 78, .8)])
J['zp-harp-gliss'] = ('progress', 'Harp glissando', 'A quick harp sweep up to a soft high note.', run(['C4', 'E4', 'G4', 'C5', 'E5', 'G5', 'C6'], 0, .022, 'harp', 85, .7) + [(.16, 'harp', 'E6', 98, .8)])
J['zp-secret'] = ('progress', 'Small secret', 'Three mysterious celesta notes that settle on a bright one.', run(['C5', 'E5', 'G#5'], 0, .06, 'celesta', 95, .3) + [(.18, 'celesta', 'A5', 108, .7), (.18, 'harp', ['A3', 'E4', 'C#5'], 78, .8)])
J['zp-kalimba'] = ('progress', 'Kalimba', 'Three kalimba notes with a low one under them.', run(['E5', 'G5', 'C6'], 0, .06, 'kalimba', 108, .5) + [(0, 'kalimba', 'C4', 95, .7)])

for k, (slot, label, desc, ev) in J.items():
    song(k, ev, rev=60 if slot == 'progress' else 72)
json.dump({k: dict(slot=v[0], label=v[1], desc=v[2]) for k, v in J.items()}, open(os.path.join(os.path.dirname(__file__), 'meta.json'), 'w'), indent=1)
print(len(J), 'songs')
