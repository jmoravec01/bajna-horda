// Music scores: only the notes (melody + chords) of famous public-domain tunes, one per place. audio.js plays what compile() builds from them.
// Melody notation: space-separated "c#5:3" = note name, octave, optional length in steps ("-" is a rest); a token without length lasts `u` steps.
// A step is 1/spq of a quarter note (4 = a sixteenth, 3 = a triplet eighth); a bar has `bar` steps and one chord.
export const SCORES = {
  // menu: Mozart, Eine kleine Nachtmusik
  menu: { bpm: 104, u: 4, w: { lead: 'square' }, bass: 2, chords: 'G G D7 G',
    lead: 'g4:4 d4:2 g4:2 d4:2 g4:2 d4:2 g4:2  b4:4 d5:12  c5:4 a4:2 c5:2 a4:2 c5:2 a4:2 c5:2  d5:4 c5:2 b4:2 a4:4 g4:4' },
  // Louka / Meadow: Beethoven, Ode to Joy
  s1: { bpm: 112, u: 4, lo: 12, w: { lead: 'square', bass: 'triangle' }, bass: 4, drums: 'k...h...k...h...', chords: 'C G C G C G C C',
    lead: 'e4 e4 f4 g4  g4 f4 e4 d4  c4 c4 d4 e4  e4:6 d4:2 d4:8  e4 e4 f4 g4  g4 f4 e4 d4  c4 c4 d4 e4  d4:6 c4:2 c4:8' },
  // Krypta / Crypt: Beethoven, Moonlight Sonata (the triplets)
  s2: { bpm: 54, spq: 3, bar: 12, u: 12, w: { lead: 'sine', arp: 'triangle', bass: 'triangle', pad: 'sine' }, chorus: 6, bass: 1, pad: true, arp: { p: [2, 3, 4], e: 1 }, chords: 'C#m B A G#7 C#m F#m G#7 C#m',
    lead: 'g#4:12 f#4:9 g#4:3 e4:12 f#4:6 d#4:6  c#5:9 b4:3 a4:6 c#5:6 d#5:6 c5:6 c#5:12' },
  // Sopka / Volcano: Beethoven, Symphony No. 5
  s3: { bpm: 150, u: 2, w: { lead: 'sawtooth', bass: 'triangle' }, bass: 4, drums: 'k.hhs.h.k.hks.h.', chords: 'Cm G7 Cm Fm Eb Fm Cm G7',
    lead: '-:2 g4:2 g4:2 g4:2 eb4:8  -:2 f4:2 f4:2 f4:2 d4:8  -:2 g4:2 g4:2 g4:2 eb5:8  -:2 ab4:2 ab4:2 ab4:2 f4:8  -:2 bb4:2 bb4:2 bb4:2 g4:8  -:2 ab4:2 ab4:2 ab4:2 f4:8  -:2 g4:2 g4:2 g4:2 eb4:8  -:2 f4:2 f4:2 f4:2 d4:8' },
  // Jeskyně / Cave (team): Grieg, In the Hall of the Mountain King
  m1: { bpm: 126, u: 2, harm: -12, chorus: 6, w: { lead: 'square', harm: 'sawtooth', bass: 'triangle', arp: 'square', pad: 'triangle' }, bass: 8, pad: true, arp: { p: [0, 1, 2, 1], e: 2 },
    drums: 'k.hhs.h.k.hks.h.', chords: 'Bm Bdim Bm Bm Bdim Bm Bm Bm',
    lead: 'b3:2 c#4:2 d4:2 e4:2 f#4:2 d4:2 f#4:4  f4:2 c#4:2 f4:4 e4:2 c4:2 e4:4  eb4:2 b3:2 eb4:4 d4:2 b3:2 d4:4  b4:2 c#5:2 d5:2 e5:2 f#5:2 d5:2 f#5:4  f5:2 c#5:2 f5:4 e5:2 c5:2 e5:4  eb5:2 b4:2 eb5:4 d5:2 b4:2 d5:4  b4:2 c#5:2 d5:2 e5:2 f#5:2 d5:2 f#5:2 b5:2  b5:2 f#5:2 d5:2 f#5:2 b4:8' },
  // Bažina / Swamp (team): Greensleeves (6/8)
  m2: { bpm: 132, bar: 12, u: 2, harm: -12, chorus: 7, w: { lead: 'triangle', harm: 'sine', bass: 'triangle', arp: 'sine', pad: 'sine' }, bass: 2, pad: true, arp: { p: [0, 1, 2], e: 2 },
    drums: 'k.h.h.s.h.h.', chords: 'Am G Am E Em G Am E',
    lead: 'c5:4 d5:2 e5:3 f5:1 e5:2  d5:4 b4:2 g4:3 a4:1 b4:2  c5:4 a4:2 a4:3 g#4:1 a4:2  b4:4 g#4:2 e4:4 a4:2  g5:6 f#5:2 e5:4  d5:4 b4:2 g4:3 a4:1 b4:2  c5:4 a4:2 a4:3 g#4:1 a4:2  b4:4 g#4:2 e4:4 a4:2' },
  // Ledovec / Glacier (team): Beethoven, Für Elise
  m3: { bpm: 132, bar: 12, u: 1, harm: 12, chorus: 5, w: { lead: 'triangle', harm: 'sine', bass: 'triangle', arp: 'sine', pad: 'sine' }, bass: 2, pad: true, arp: { p: [0, 1, 2, 3, 2, 1], e: 2 },
    drums: 'k.....h.....', chords: 'Am E Am Am Am E Am Am',
    lead: 'e5 d#5 e5 d#5 e5 b4 d5 c5 a4:2 -:2  c4 e4 a4 b4:3 e4 g#4 b4 c5:3  e5 d#5 e5 d#5 e5 b4 d5 c5 a4:2 -:2  c4 e4 a4 b4:3 e4 c5 b4 a4:3  e5 d#5 e5 d#5 e5 b4 d5 c5 a4:2 -:2  c4 e4 a4 b4:3 e4 g#4 b4 c5:3  e5 d#5 e5 d#5 e5 b4 d5 c5 a4:2 -:2  c4 e4 a4 b4:3 e4 c5 b4 a4:3' },
  // Černý les / Black Forest (single): Dvořák, New World Symphony (Largo)
  s4: { bpm: 60, u: 4, w: { lead: 'sine', bass: 'triangle' }, bass: 2, chords: 'Db Gb Db Ab Db Gb Ab Db',
    lead: 'f4:8 ab4:4 f4:4  eb4:8 f4:4 ab4:4  f4:8 ab4:4 f4:4  eb4:8 f4:4 ab4:4  f4:8 ab4:4 f4:4  eb4:8 f4:4 ab4:4  f4:8 ab4:4 f4:4  eb4:8 f4:4 ab4:4' },
  // Hradiště / Hill Fort (single): Smetana, Vltava (main theme)
  s5: { bpm: 120, u: 4, w: { lead: 'square', bass: 'triangle' }, bass: 4, drums: 'k...h...k...h...', chords: 'E A E B7 E A B7 E',
    lead: 'e4:8 a4:4 e4:4  b4:8 e4:4 a4:4  e4:8 a4:4 e4:4  b4:8 e4:4 a4:4  e4:8 a4:4 e4:4  b4:8 e4:4 a4:4  e4:8 a4:4 e4:4  b4:8 e4:4 a4:4' },
  // Žitné lány / Rye Fields (single): a slow pastoral loop in G
  s6: { bpm: 84, u: 4, w: { lead: 'triangle', bass: 'sine' }, bass: 2, chords: 'G Em C D G Em D G',
    lead: 'g4:4 b4:4 d5:4 b4:4  e4:4 g4:4 b4:4 g4:4  c5:4 e5:4 g5:4 e5:4  d5:4 a4:4 f#4:4 a4:4  g4:4 b4:4 d5:4 g5:4  e5:4 d5:4 b4:4 g4:4  a4:4 f#4:4 a4:4 d5:4  g4:8 -:8' },
  // Bouřná hora / Thunder Peak (single): fast minor storm, Perun's mountain
  s7: { bpm: 140, u: 4, w: { lead: 'sawtooth', bass: 'triangle' }, bass: 4, drums: 'k.h.s.h.k.h.s.hh', chords: 'Am F C G Am F E Am',
    lead: 'a4:2 c5:2 e5:4 a5:4 e5:4  f4:2 a4:2 c5:4 f5:4 c5:4  c5:2 e5:2 g5:4 c6:4 g5:4  g4:2 b4:2 d5:4 g5:4 d5:4  a4:2 c5:2 e5:4 a5:4 e5:4  f4:2 a4:2 c5:4 f5:4 c5:4  e4:2 g#4:2 b4:4 e5:4 b4:4  a4:8 -:8' },
  // Zapomenutý hřbitov / Forgotten Graveyard (single): slow minor dirge
  s8: { bpm: 72, u: 4, w: { lead: 'triangle', bass: 'sine' }, bass: 2, chords: 'Dm Bb Gm A Dm Bb A Dm',
    lead: 'd4:4 f4:4 a4:4 d5:4  bb3:4 d4:4 f4:4 bb4:4  g4:4 bb4:4 d5:4 bb4:4  e4:4 a4:4 c#5:4 e5:4  d5:4 a4:4 f4:4 a4:4  bb4:4 f4:4 d4:4 f4:4  e4:4 a4:4 c#5:4 a4:4  d4:8 -:8' },
  // Šumavské hřebeny / Šumava Peaks (single): cold wind, sparse high notes
  s9: { bpm: 96, u: 4, w: { lead: 'sine', bass: 'triangle' }, bass: 2, chords: 'Em C G D Em C D Em',
    lead: 'e5:4 g5:4 b5:4 e6:4  c5:4 e5:4 g5:4 c6:4  g4:4 b4:4 d5:4 g5:4  d5:4 f#5:4 a5:4 d6:4  e5:4 b4:4 g4:4 b4:4  c5:4 g4:4 e4:4 g4:4  d5:4 a4:4 f#4:4 a4:4  e4:8 -:8' },
  // Rašeliniště / Rasel Peat Bog (single): slow minor drone, a will-o'-the-wisp melody
  s10: { bpm: 84, u: 4, w: { lead: 'triangle', bass: 'sine' }, bass: 2, chords: 'Am G F E Am G F E',
    lead: 'a4:4 c5:4 e5:4 a4:4  g4:4 b4:4 d5:4 g4:4  f4:4 a4:4 c5:4 f5:4  e4:4 g#4:4 b4:4 e5:4  a4:4 c5:4 e5:4 c5:4  g4:4 b4:4 d5:4 b4:4  f4:4 a4:4 c5:4 a4:4  e4:8 -:8' },
  // Kostnice Sedlec / Sedlec Ossuary (single): a dance of the dead, minor and rattling
  s11: { bpm: 100, u: 4, w: { lead: 'square', bass: 'triangle' }, bass: 2, chords: 'Dm Bb F C Dm Bb C Dm',
    lead: 'd4:4 f4:2 a4:2 d5:4 c5:4  bb4:4 d5:2 f5:2 bb5:4 a4:4  f4:4 a4:2 c5:2 f5:4 e5:4  c4:4 e4:2 g4:2 c5:4 g4:4  d4:4 f4:2 a4:2 d5:4 c5:4  bb4:4 d5:2 f5:2 bb5:4 a4:4  c4:4 e4:2 g4:2 c5:4 b4:4  d4:8 -:8' },
  // Krakonošova vánice / Krakonoš's Blizzard (single): wide cold chords, a rising wind melody
  s12: { bpm: 92, u: 4, w: { lead: 'sine', bass: 'triangle' }, bass: 2, chords: 'Bb Gm Eb F Bb Gm F Bb',
    lead: 'bb4:4 d5:4 f5:4 bb5:4  g4:4 bb4:4 d5:4 g5:4  eb5:4 g5:4 bb5:4 eb6:4  f5:4 a5:4 c6:4 f6:4  bb4:4 d5:4 f5:4 d5:4  g4:4 bb4:4 d5:4 bb4:4  f4:4 a4:4 c5:4 a4:4  bb4:8 -:8' },
  // Houska / Houska Hell Gate (single): a low, dark march with a rising tritone
  s13: { bpm: 104, u: 4, w: { lead: 'sawtooth', bass: 'square' }, bass: 2, chords: 'Dm Ab Bb Dm Dm Ab Gm A',
    lead: 'd4:4 f4:4 a4:4 d5:4  ab4:4 c5:4 eb5:4 ab5:4  bb4:4 d5:4 f5:4 bb5:4  d4:4 f4:4 a4:4 d5:4  d4:4 f4:4 ab4:4 d5:4  ab4:4 c5:4 eb5:4 ab5:4  g4:4 bb4:4 d5:4 g5:4  a4:4 c#5:4 e5:4 a4:4' },
  // Lysá bažina / Lysa Mire (single): a slow, sticky march in E minor
  s14: { bpm: 88, u: 4, w: { lead: 'triangle', bass: 'sine' }, bass: 2, chords: 'Em C D Em Em C D Em',
    lead: 'e4:8 g4:4 b4:4  c4:8 e4:4 g4:4  d4:8 f#4:4 a4:4  e4:8 b3:4 e4:4  e4:8 g4:4 b4:4  c4:8 e4:4 g4:4  d4:8 f#4:4 a4:4  e4:8 -:8' },
  // Zvonice / Bell Tower (single): a pealing A minor with a bright bell in the top line
  s15: { bpm: 96, u: 4, w: { lead: 'triangle', bass: 'square' }, bass: 2, chords: 'Am F C G Am F G Am',
    lead: 'a4:4 c5:4 e5:4 c5:4  f4:4 a4:4 c5:4 a4:4  c5:8 g4:4 e4:4  g4:4 b4:4 d5:4 b4:4  a4:8 e5:4 c5:4  f4:4 a4:4 c5:4 f5:4  g4:4 b4:4 d5:4 g5:4  a4:8 -:8' },
  // Skleněná hora / Glass Mountain (single): a bright, glassy E-flat theme that rings like shards
  s16: { bpm: 112, u: 4, w: { lead: 'sine', bass: 'triangle' }, bass: 2, chords: 'Eb Cm Ab Bb Eb Cm Bb Eb',
    lead: 'eb5:4 g5:4 bb5:4 g5:4  c5:4 eb5:4 g5:4 eb5:4  ab4:4 c5:4 eb5:4 c5:4  bb4:4 d5:4 f5:4 d5:4  eb5:8 bb4:4 g4:4  c5:4 eb5:4 g5:4 eb5:4  bb4:4 d5:4 f5:4 bb5:4  eb5:8 -:8' },
  // Mlžné údolí / Misty Valley (single): a hushed, drifting waltz in G minor
  s17: { bpm: 84, u: 4, w: { lead: 'sine', bass: 'triangle' }, bass: 2, chords: 'Gm Eb Cm D Gm Eb D Gm',
    lead: 'g4:8 bb4:4 d5:4  eb4:8 g4:4 bb4:4  c4:8 eb4:4 g4:4  d4:8 f#4:4 a4:4  g4:8 bb4:4 d5:4  eb4:8 g4:4 bb4:4  d4:8 f#4:4 a4:4  g4:8 -:8' },
  // Lávové praskliny / Lava Cracks (single): a driving D minor with a hot, square bass
  s18: { bpm: 120, u: 4, w: { lead: 'triangle', bass: 'square' }, bass: 2, chords: 'Dm Bb F C Dm Bb C Dm',
    lead: 'd4:8 f4:4 a4:4  bb3:8 d4:4 f4:4  f4:8 a4:4 c5:4  c4:8 e4:4 g4:4  d4:8 f4:4 a4:4  bb3:8 d4:4 f4:4  c4:8 e4:4 g4:4  d4:8 -:8' },
  // Trnová stezka / Thorn Path (single): a prickly A minor with a sawtooth lead
  s19: { bpm: 100, u: 4, w: { lead: 'sawtooth', bass: 'triangle' }, bass: 2, chords: 'Am G Dm E Am G F E',
    lead: 'a4:8 c5:4 e5:4  g4:8 b4:4 d5:4  d4:8 f4:4 a4:4  e4:8 g#4:4 b4:4  a4:8 c5:4 e5:4  g4:8 b4:4 d5:4  f4:8 a4:4 c5:4  e4:8 -:8' },
  // Ozvěnná sluj / Echo Cave (single): a call and answer in D minor, every phrase repeated softly
  s21: { bpm: 92, u: 4, w: { lead: 'triangle', bass: 'sine' }, bass: 2, chords: 'Dm Gm A Dm Dm Gm A Dm',
    lead: 'd5:4 f5:4 a5:4 -:4  d5:8 a4:8  g4:4 bb4:4 d5:4 -:4  a4:8 e4:8  d5:4 f5:4 a5:4 -:4  a5:8 f5:8  g4:4 bb4:4 d5:4 -:4  d4:8 -:8' },
  // Blesková step / Lightning Steppe (single): a fast C-and-A-minor sawtooth run, sharp like a strike
  s23: { bpm: 116, u: 4, w: { lead: 'square', bass: 'triangle' }, bass: 2, chords: 'Am F C G Am F E Am',
    lead: 'a4:8 c5:4 e5:4  f4:8 a4:4 c5:4  c4:8 e4:4 g4:4  g4:8 b4:4 d5:4  a4:8 c5:4 e5:4  f4:8 a4:4 c5:4  e4:8 g#4:4 b4:4  a4:8 -:8' },
  // Závratná propast / Dizzy Abyss (single): a slow G minor that keeps tipping, a lilt that falls back to the root
  s24: { bpm: 84, u: 4, w: { lead: 'sawtooth', bass: 'sine' }, bass: 2, chords: 'Gm Eb Bb F Gm Eb D Gm',
    lead: 'g4:4 bb4:4 d5:8  eb4:4 g4:4 bb4:8  bb4:4 d5:4 f5:8  f4:4 a4:4 c5:8  g4:4 bb4:4 d5:8  eb4:4 g4:4 bb4:8  d4:4 f#4:4 a4:8  g4:8 -:8' },
  // Vřídelní údolí / Geyser Vale (single): a dry bouncy D minor line with a sawtooth lead, vents puffing under it
  s25: { bpm: 96, u: 4, w: { lead: 'sawtooth', bass: 'triangle' }, bass: 2, chords: 'Dm Bb F C Dm Bb A Dm',
    lead: 'd4:4 f4:4 a4:8  g4:4 f4:4 d4:8  bb3:4 d4:4 f4:8  c4:4 d4:4 f4:8  f4:4 a4:4 d5:8  bb4:4 a4:4 g4:8  a4:4 c#5:4 e5:8  d5:8 c5:4 a4:4' },
  // Hustý háj / Thicket Grove (single): a gentle lilt in G major, the leaves rustling
  s26: { bpm: 100, u: 4, w: { lead: 'sine', bass: 'triangle' }, bass: 2, chords: 'G Em C D G Em C D',
    lead: 'g4:4 b4:4 d5:8  e5:4 d5:4 b4:8  c5:4 g4:4 e4:8  d4:4 f#4:4 a4:8  g4:4 b4:4 d5:8  e4:4 g4:4 b4:8  c5:4 e5:4 g5:8  d5:4 f#5:4 a4:8' },
  // Kolovratova dráha / Kolovrat Track (single): a slow A minor lilt, the wheel turning under it
  s27: { bpm: 88, u: 4, w: { lead: 'sine', bass: 'sine' }, bass: 2, chords: 'Am F C G Am F E Am',
    lead: 'a4:4 c5:4 e5:8  f5:4 e5:4 c5:8  c5:4 g4:4 e4:8  g4:4 a4:4 c5:8  a4:4 c5:4 e5:8  f5:4 e5:4 d5:8  e5:4 g#5:4 b5:8  a5:8 -:8' },
  // Rozštěpená skála / Split Crag (single): a driving C minor, the stones knocking under it
  s28: { bpm: 112, u: 4, w: { lead: 'sawtooth', bass: 'triangle' }, bass: 2, chords: 'Cm Ab Eb Bb Cm Ab G Cm',
    lead: 'c4:4 eb4:4 g4:8  ab4:4 g4:4 eb4:8  eb4:4 g4:4 bb4:8  bb3:4 c4:4 eb4:8  c4:4 eb4:4 g4:8  ab4:4 g4:4 f4:8  g4:4 b4:4 d5:8  c5:8 -:8' },
  // Říp / Mount Říp (single): a broad D major march, climbing a step with every bar
  s29: { bpm: 100, u: 4, w: { lead: 'triangle', bass: 'triangle' }, bass: 2, chords: 'D G D A Bm G A D',
    lead: 'd4:4 f#4:4 a4:8  b4:4 a4:4 g4:8  a4:4 d5:4 f#5:8  e5:4 c#5:4 a4:8  b4:4 d5:4 f#5:8  g5:4 f#5:4 d5:8  e5:4 c#5:4 a4:8  d5:8 -:8' },
  // Záplavy / Rising Flood (single): a rolling 6/8-like lilt in E minor, the water coming up under it
  s22: { bpm: 104, u: 4, w: { lead: 'sine', bass: 'triangle' }, bass: 2, chords: 'Em C G D Em C D Em',
    lead: 'e4:8 g4:4 b4:4  c4:8 e4:4 g4:4  g4:8 b4:4 d5:4  d4:8 f#4:4 a4:4  e4:8 g4:4 b4:4  c4:8 e4:4 g4:4  d4:8 f#4:4 a4:4  e4:8 -:8' },
  // Noční Blaník / Blaník at Night (single): a slow, low A minor lullaby with a hollow triangle lead
  s20: { bpm: 76, u: 4, w: { lead: 'triangle', bass: 'sine' }, bass: 2, chords: 'Am Dm E Am Am Dm E Am',
    lead: 'a4:8 c5:4 e5:4  d4:8 f4:4 a4:4  e4:8 g#4:4 b4:4  a3:8 c4:4 e4:4  a4:8 c5:4 e5:4  d4:8 f4:4 a4:4  e4:8 g#4:4 b4:4  a3:8 -:8' },
  // Rusalčí jezero / Rusalka Lake (team): a slow water-hymn in 6/8, rising and falling like the shore
  m5: { bpm: 80, u: 2, bar: 12, harm: -12, chorus: 6, w: { lead: 'triangle', harm: 'sine', bass: 'sine', arp: 'triangle', pad: 'triangle' }, bass: 8, pad: true, arp: { p: [0, 1, 2, 1], e: 2 },
    chords: 'Dm Bb Gm A Dm Bb C Dm',
    lead: 'd4:6 f4:6  a4:6 d5:6  c5:6 bb4:6  a4:6 f4:6  g4:6 bb4:6  d5:6 c5:6  bb4:6 a4:6  d4:12' },
  // Divoký lov / Wild Hunt (raid): a horn call over a fast hunting rhythm in 3/4
  r2: { bpm: 120, u: 2, bar: 12, harm: -12, chorus: 6, w: { lead: 'sawtooth', harm: 'square', bass: 'triangle', arp: 'sawtooth', pad: 'triangle' }, bass: 8, pad: true, arp: { p: [0, 1, 2, 1], e: 2 },
    drums: 'k.hh.s.h.khk', chords: 'Dm Gm Bb A Dm Gm F A',
    lead: 'a4:6 d5:6  f5:6 e5:6  d5:6 c5:6  bb4:6 a4:6  g4:6 bb4:6  a4:6 f4:6  e4:6 g4:6  d4:12' },
  // Čtyři kříže / Four Crosses (raid): an original phrase in E minor, in the spirit of Smetana's Vltava (not the exact theme)
  r3: { bpm: 116, u: 2, bar: 12, harm: -12, chorus: 6, w: { lead: 'sawtooth', harm: 'square', bass: 'triangle', arp: 'sawtooth', pad: 'triangle' }, bass: 8, pad: true, arp: { p: [0, 1, 2, 1], e: 2 },
    drums: 'k.hh.s.h.khk', chords: 'Em C G D Em C D Em',
    lead: 'e5:6 g5:6 b5:6 a5:6  g5:6 f#5:6 e5:6 d5:6  c5:6 e5:6 g5:6 b4:6  a4:6 b4:6 c5:6 d5:6' },
  // Moraniny okovy / Morana's Shackles (raid): an original slow phrase in A minor, heavy like a chain being dragged
  r4: { bpm: 104, u: 2, bar: 12, harm: -12, chorus: 6, w: { lead: 'sawtooth', harm: 'square', bass: 'triangle', arp: 'sawtooth', pad: 'triangle' }, bass: 8, pad: true, arp: { p: [0, 1, 2, 1], e: 2 },
    drums: 'k.hh.s.h.khk', chords: 'Am F Dm E Am F E Am',
    lead: 'a4:6 c5:6 e5:6 d5:6  c5:6 b4:6 a4:6 g#4:6  f4:6 a4:6 c5:6 b4:6  g#4:6 b4:6 e5:6 a4:6' },
  // Dažbogův kruh / Dazhbog's Wheel (raid): a bright march in C, the sun turning
  r5: { bpm: 100, u: 2, bar: 12, harm: -12, chorus: 6, w: { lead: 'square', harm: 'triangle', bass: 'triangle', arp: 'sawtooth', pad: 'triangle' }, bass: 8, pad: true, arp: { p: [0, 1, 2, 1], e: 2 },
    drums: 'k.hh.s.h.khk', chords: 'C G Am F C G F C',
    lead: 'c5:6 e5:6 g5:6 e5:6  g5:6 b4:6 d5:6 b4:6  a4:6 c5:6 e5:6 c5:6  f4:6 a4:6 c5:6 f5:6' },
  // Důl / Mine (team): Grieg, In the Hall of the Mountain King (variation)
  m4: { bpm: 110, u: 2, bar: 12, harm: -12, chorus: 6, w: { lead: 'sawtooth', harm: 'square', bass: 'triangle', arp: 'sawtooth', pad: 'triangle' }, bass: 8, pad: true, arp: { p: [0, 1, 2, 1], e: 2 },
    drums: 'k.hh.s.h.khk', chords: 'Em D Em D Em D Em D',
    lead: 'e4:6 b4:6  e4:6 b4:6  e4:6 b4:6  e4:6 b4:6  e4:6 b4:6  e4:6 b4:6  e4:6 b4:6  e4:6 b4:6' },
  // Navia / the raid (team): Bach, Toccata and Fugue in D minor
  r1: { bpm: 104, u: 2, lo: -12, harm: -12, chorus: 9, w: { lead: 'square', harm: 'sawtooth', bass: 'sawtooth', arp: 'square', pad: 'sawtooth' }, bass: 4, pad: true, arp: { p: [0, 1, 2, 1, 2, 1, 0, 1], e: 2 },
    drums: 'k.hhs.hkk.hks.hh', chords: 'Dm Dm Dm Dm Dm A7',
    lead: 'a5:2 g5:2 a5:12  -:2 g5:2 f5:2 e5:2 d5:2 c#5:2 d5:4  a4:2 g4:2 a4:12  -:2 g4:2 f4:2 e4:2 d4:2 c#4:2 d4:4  a5:2 g5:2 f5:2 e5:2 d5:2 c#5:2 d5:2 e5:2  f5:2 e5:2 d5:2 c#5:2 d5:4 a4:4' },
};

const PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
export function midi(name) {
  const m = /^([a-g])(#|b)?(\d)$/.exec(name); if (!m) throw new Error('bad note ' + name);
  return 12 * (+m[3] + 1) + PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}
export const freq = (m) => 440 * 2 ** ((m - 69) / 12);

export function melody(str, u) {
  const ev = []; let t = 0;
  for (const tok of str.trim().split(/\s+/)) {
    const [n, l] = tok.split(':'), len = l ? +l : u;
    if (n !== '-') ev.push([t, midi(n), len]);
    t += len;
  }
  return { ev, len: t };
}
const TRIAD = { '': [0, 4, 7], m: [0, 3, 7], dim: [0, 3, 6], 7: [0, 4, 7, 10] };
export function chord(name) {
  const m = /^([A-G])(#|b)?(m|dim|7)?$/.exec(name); if (!m) throw new Error('bad chord ' + name);
  return { pc: (PC[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12, iv: TRIAD[m[3] || ''] };
}
const low = (pc) => (pc >= 7 ? pc - 12 : pc);

// -> { len (steps), step (seconds), voices: [{ w, vol, det, sus, ev: Map(step -> [[midi, steps]]) }], drums: 'k.hs…' (one bar), melLen }
export function compile(tr) {
  const bar = tr.bar || 16, cs = tr.chords.split(/\s+/).map(chord), len = cs.length * bar, w = tr.w || {};
  const mel = melody(tr.lead, tr.u || 4), voices = [];
  const add = (name, def, vol, ev, o = {}) => voices.push({ w: w[name] || def, vol, ev: ev.reduce((m, [t, n, l]) => m.set(t, [...(m.get(t) || []), [n, l]]), new Map()), ...o });
  const lead = mel.ev.map(([t, n, l]) => [t, n + (tr.lo || 0), l]);
  add('lead', 'square', 0.3, lead, { det: tr.chorus });
  if (tr.harm) add('harm', 'sawtooth', 0.1, lead.map(([t, n, l]) => [t, n + tr.harm, l]), { det: tr.chorus });
  const bass = [];
  cs.forEach((c, b) => { const n = tr.bass || 2, r = 36 + c.pc + (c.pc < 5 ? 12 : 0); for (let i = 0; i < n; i++) bass.push([b * bar + i * (bar / n), r + (n >= 2 && i % 2 ? 7 : 0), bar / n]); });
  add('bass', 'triangle', 0.5, bass);
  if (tr.pad) add('pad', 'triangle', 0.05, cs.flatMap((c, b) => c.iv.map((i) => [b * bar, 60 + low(c.pc) + i, bar])), { sus: true });
  if (tr.arp) {
    const arp = [];
    cs.forEach((c, b) => { for (let k = 0; k * tr.arp.e < bar; k++) { const i = tr.arp.p[k % tr.arp.p.length], n = c.iv.length; arp.push([b * bar + k * tr.arp.e, 48 + low(c.pc) + c.iv[i % n] + 12 * Math.floor(i / n), tr.arp.e]); } });
    add('arp', 'triangle', 0.1, arp);
  }
  return { len, step: 60 / tr.bpm / (tr.spq || 4), voices, drums: tr.drums || '', melLen: mel.len, bar };
}
