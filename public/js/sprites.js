// Procedural pixel art: heroes, enemies, items, ground and a tiny 3x5 text font. All sprites are drawn once into small canvases.
import { CLASS, DUNGEON, ARCH, ARM_TYPES, WEAPONS, SKIN as SKIN_BY } from '../shared/data.js';
import { specksOf, tuneHex } from './biome.js';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const OUT = [17, 17, 17];

// adds a 1px dark outline around every opaque pixel (the canvas is padded by 1px for it)
function outline(c, col = OUT) {
  const x = c.getContext('2d'), w = c.width, h = c.height, im = x.getImageData(0, 0, w, h), d = im.data, src = new Uint8ClampedArray(d);
  const a = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? 0 : src[(j * w + i) * 4 + 3]);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (a(i, j)) continue;
    if (a(i - 1, j) || a(i + 1, j) || a(i, j - 1) || a(i, j + 1)) { const o = (j * w + i) * 4; d[o] = col[0]; d[o + 1] = col[1]; d[o + 2] = col[2]; d[o + 3] = 255; }
  }
  x.putImageData(im, 0, 0);
  return c;
}
// "Pixel+": the flat sprite gets a lit rim (top/left, +25 %) and a shaded rim (bottom/right, -25 %),
// worked out from the sprite's own silhouette before the outline is added. Same size, same pixels.
function bevel(c) {
  const x = c.getContext('2d'), w = c.width, h = c.height, im = x.getImageData(0, 0, w, h), d = im.data, src = new Uint8ClampedArray(d);
  const a = (i, j) => (i < 0 || j < 0 || i >= w || j >= h ? 0 : src[(j * w + i) * 4 + 3]);
  const mul = (o, f) => { for (let k = 0; k < 3; k++) d[o + k] = Math.min(255, Math.round(src[o + k] * f)); };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const o = (j * w + i) * 4;
    if (!src[o + 3]) continue;
    if (!a(i, j - 1) || !a(i - 1, j)) mul(o, 1.25);
    else if (!a(i, j + 1) || !a(i + 1, j)) mul(o, 0.75);
  }
  x.putImageData(im, 0, 0);
}
export function make(w, h, fn, noOutline, borderless) {   // borderless: keeps the lit/shaded rim, drops the dark outline (enemies, pickups)
  const c = mk(w + 2, h + 2), x = c.getContext('2d');
  x.translate(1, 1); fn(x, w, h);
  if (!noOutline) bevel(c);
  const r = noOutline || borderless ? c : outline(c);
  r.lw = w; r.lh = h;                               // logical art size, without the outline pad
  return r;
}
const rects = (x, list) => { for (const [px, py, w, h, col] of list) { x.fillStyle = col; x.fillRect(px, py, w, h); } };

function fromArt(rows, pal, borderless) {
  const w = Math.max(...rows.map((r) => r.length)), h = rows.length;
  return make(w, h, (x) => {
    rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) { const ch = r[i]; if (ch === '.') continue; x.fillStyle = pal[ch] || '#f0f'; x.fillRect(i, j, 1, 1); } });
  }, false, borderless === true);
}

// ---------- enemies ----------
// Two hand-drawn frames per enemy (walk / flap / wobble). Keys: a base, b dark, c accent (eyes), h highlight, d deep shade, w white, k black.
const ART = {
  // the slime: a dome with two 2x2 eyes (accent white over black pupil); the squash frame is flatter and wider at the base
  slime: [['...hhhh...', '..hhaaaa..', '.haaaaaaa.', '.accaacca.', 'aakkaakkaa', 'aaaaaaaaaa', 'abbbbbbbba', '.dbbbbbbd.'],
          ['..........', '..........', '.hhhhhhhh.', 'aaccaaccaa', 'aakkaakkaa', 'aaaaaaaaaa', 'abbbbbbbba', 'dbbbbbbbbd']],
  // the bat: wings up with a notched edge, a head with two accent eyes; the wings sweep down on the second frame
  bat: [['bb..d...d..bb', 'bbb.dhhhd.bbb', 'bbbbacacabbbb', 'bbbbbaaabbbbb', '.bbb.aaa.bbb.', '.....baab....', '......bb.....'],
        ['.....d.d.....', '....dhhhd....', '....acaca....', 'bbbbbaaabbbbb', 'bb..baaab..bb', 'bb.b.aab.b.bb', '...b.....b...']],
  // the skeleton: sockets with a glowing accent pixel; the stride alternates between the open and the closed stance
  skel: [['..hhhh..', '.haaaaa.', '.kcaack.', '.aaaaaa.', '..akka..', '...bb...', '.aaddaa.', 'a.abba.a', '..abba..', '..dddd..', '..a..a..', '.aa..aa.'],
         ['..hhhh..', '.haaaaa.', '.kcaack.', '.aaaaaa.', '..akka..', '...bb...', '.aaddaa.', '.aabbaa.', '..abba..', '..dddd..', '...aa...', '..aaaa..']],
  // the wolf: a long body on four legs, a pointed snout with a yellow eye and a dark jaw, a raised tail; the legs stride on the second frame
  wolf: [['.........a.a...', 'a........aaaaa.', 'aa.hhhhhhaaccak', '.hhhhhhhaaaaaaa', '..aaaaaaaaaabb.', '..aaaaaaaaaaa..', '.aa..aa...aa.aa', '.bb..bb...bb.bb'],
         ['.........a.a...', 'a........aaaaa.', 'aa.hhhhhhaaccak', '.hhhhhhhaaaaaaa', '..aaaaaaaaaabb.', '..aaaaaaaaaaa..', 'aa..aa..aa..aa.', 'bb..bb..bb..bb.']],
  // the spider: a round abdomen, a head with two orange eyes, legs bent at the knee; the legs swap on the second frame
  spider: [['b..b.hh.b..b', '.bb.caac.bb.', '..bbaaaabb..', '.bbbaddabbb.', '..bbaaaabb..', '.bb.aaaa.bb.', 'b..b.aa.b..b'],
           ['.b..b..b..b.', 'b.b.caac.b.b', '..bbaaaabb..', '.bbbaddabbb.', '..bbaaaabb..', 'b.b.aaaa.b.b', '.b.b.aa.b.b.']],
  // the ghost: a rounded sheet with two black eyes and a small mouth; the skirt ripples on the second frame
  ghost: [['..hhhhhh..', '.haaaaaah.', 'haaaaaaaah', 'aakkaakkaa', 'aakkaakkaa', 'aaaaaaaaaa', 'aaaabbaaaa', 'aaaaaaaaaa', 'aaaaaaaaaa', 'a.a.aa.a.a', 'a..a..a..a'],
          ['..hhhhhh..', '.haaaaaah.', 'haaaaaaaah', 'aakkaakkaa', 'aakkaakkaa', 'aaaaaaaaaa', 'aaaabbaaaa', 'aaaaaaaaaa', 'aaaaaaaaaa', '.a.aaaa.a.', 'a.a....a.a']],
  // the ogre: a broad brute with a dark brow, two 2-pixel yellow eyes with black pupils and a tusked mouth; the legs stride apart on the second frame
  ogre: [['.....dddddd.....', '....dhhhhaad....', '...dhhaaaaaad...', '...dbbbbbbbbd...', '...daccaaccad...', '...dakkaakkad...', '....daaaaaad....', '..dddbwwwwbddd..', '.ddaabbbbbbaadd.', 'ddaaabaaaabaaadd', 'dhaaabaaaabaaabd', 'daaaabaaaabaaaad', '..dbbbaaaabbbd..', '....baab.baab...', '....bbb.bbb.....', '...bbbb.bbbb....'],
         ['.....dddddd.....', '....dhhhhaad....', '...dhhaaaaaad...', '...dbbbbbbbbd...', '...daccaaccad...', '...dakkaakkad...', '....daaaaaad....', '..dddbwwwwbddd..', '.ddaabbbbbbaadd.', 'ddaaabaaaabaaadd', 'dhaaabaaaabaaabd', 'daaaabaaaabaaaad', '..dbbbaaaabbbd..', '..baab...baab...', '..bbb.....bbb...', '..bbbb.....bbbb.']],
  // the boar: a bristled mane over a round body, a white eye with a black pupil and a white tusk on the snout; the legs trot on the second frame
  boar: [['....bbbbbbbb...', '..bhhaaaaaaaab.', 'bhckaaaaaaaaaab', 'bdwaaaaaaaaaaab', '.baaaaaaaaaaab.', '..baaaaaaaaaab.', '..bbaabbbbaabb.', '..bb.b....b.bb.'],
         ['....bbbbbbbb...', '..bhhaaaaaaaab.', 'bhckaaaaaaaaaab', 'bdwaaaaaaaaaaab', '.baaaaaaaaaaab.', '..baaaaaaaaaab.', '..bbbaabbbbaab.', '..b.bb...b.bb..']],
  // the imp: two curled horns, two 2-pixel yellow eyes over black pupils and a fanged mouth; the wings splay on the second frame
  imp: [['b........b', 'bb.hhhh.bb', '.bhaaaahb.', '..ccaacc..', '..kkaakk..', '..aawwaa..', '...aaaa...', '..bbaabb..', '.bbaaaabb.', '..aa..aa..', '..bb..bb..'],
        ['.b......b.', 'bb.hhhh.bb', '.bhaaaahb.', '..ccaacc..', '..kkaakk..', '..aawwaa..', '.b.aaaa.b.', '..bbaabb..', '.bbaaaabb.', '.aa....aa.', '.bb....bb.']],
  // the mole (burrow): a dome with two 2-pixel eyes (white glint over black), a pink snout; the front claws splay on the second frame
  mole: [['....hhhh....', '...haaaaa...', '..aawkaawkaa', '.aaakkaakkaa', '.aaaaaaaacca', 'bbaaaaaaaabb', 'bbb.bbbb.bbb'],
         ['....hhhh....', '...haaaaa...', '..aawkaawkaa', '.aaakkaakkaa', '.aaaaaaaacca', 'bbaaaaaaaabb', 'bb..bbbb..bb']],
  // the brood (split): a blob with three 2-pixel pale eyes over black pupils and legs; the legs alternate
  brood: [['....hhhh...', '...haaaaa..', '..haaaaaaa.', '.ccaccaccaa', '.kkakkakkaa', '.aaaaaaaaa.', '.b.b..b.b..', 'b.b....b.b'],
          ['....hhhh...', '...haaaaa..', '..haaaaaaa.', '.ccaccaccaa', '.kkakkakkaa', '.aaaaaaaaa.', 'b..b..b..b', '.b.b..b.b.']],
  // the bomber (bomb): a round bomb with two white eyes over black pupils and a fuse spark (c); the spark flickers
  bomb: [['.......cc.', '......bb..', '.....bb...', '...hhhhh..', '..haaaaad.', '.awwawwaa.', '.akkakkaa.', '.aaaaaaadd', '..dddddd..'],
         ['.....c.c..', '......bb..', '.....bb...', '...hhhhh..', '..haaaaad.', '.awwawwaa.', '.akkakkaa.', '.aaaaaaadd', '..dddddd..']],
  // wave A: the caterpillar (split): a segmented green worm with two 2-pixel eyes (white glint over black) and yellow spots on the back; the legs alternate, the spots shift on the second frame
  caterpillar: [['.hhhhhhhh...', 'haawkaawkaah', 'aaakkaakkaaa', 'aacaaaacaaad', '.dddddddddd.', 'b.b.b.b.b.b.'],
                ['.hhhhhhhh...', 'haawkaawkaah', 'aaakkaakkaaa', 'aaacaaaacaad', '.dddddddddd.', '.b.b.b.b.b.b']],
  // the revenant (revive): a pale corpse with red eyes (black socket, red glow) and its arms out; the feet step
  revenant: [['...hhhh...', '..haaaah..', '.akcaaakca', 'aaaaaaaaaa', '.baaaaaab.', '..baaaab..', '..bbaabb..', '..bb..bb..', '.bb....bb.'],
             ['...hhhh...', '..haaaah..', '.akcaaakca', 'aaaaaaaaaa', '.baaaaaab.', '..baaaab..', '..bbaabb..', '...bb.bb..', '..bb..bb..']],
  // the mudman (mud): a dripping blob with one big eye (white glint over black) and orange bubbles; the drips alternate
  mudman: [['....bbbb....', '..bbaaaabb..', '.baawkaaaab.', 'baaakkaaaaab', 'baacaaaaacab', '.bbbbbbbbbb.', '.bb.bb.bb.b.'],
           ['....bbbb....', '..bbaaaabb..', '.baawkaaaab.', 'baaakkaaaaab', 'baacaaaaacab', '.bbbbbbbbbb.', 'b.bb.bb.bb.b']],
  // the werewolf (leap): ears up over a dark mane, two 2-pixel yellow eyes with black pupils; the forelegs and hind legs splay apart on the second frame
  werewolf: [['.........b.b..', '........bbbbb.', '.aaaaaaaaccbh.', '.aaaaaaaakkaa.', '.aaaaaaaaaaaa.', '..aaaaaaaaaa..', '..aa.....aa...', '..bb.....bb...'],
             ['.........b.b..', '........bbbbb.', '.aaaaaaaaccbh.', '.aaaaaaaakkaa.', '.aaaaaaaaaaaa.', '..aaaaaaaaaa..', '.aa......aa...', '.bb......bb...']],
  // the shield knight (shield): a helm with a dark visor and two white-glint eye slits, the round gold shield (c) on his front; the legs alternate
  knight: [['...hhhhh...', '..haaaaah..', '.bkkwkkwkb.', '.bbkkkkkbb.', 'ccaaaaaaaad', 'ccaaaaaaaad', '.caaaaaaad.', '..aa..aa...', '..bb..bb...'],
           ['...hhhhh...', '..haaaaah..', '.bkkwkkwkb.', '.bbkkkkkbb.', 'ccaaaaaaaad', 'ccaaaaaaaad', '.caaaaaaad.', '.aa....aa..', '.bb....bb..']],
  // the frost wolf (volley): a pale ice wolf with frost-tipped ears, two cyan eyes with black pupils and a blue-dark underside; the legs alternate
  frostwolf: [['.......h.h...', '......haaah..', '.aaaaaaaaccah', '.aaaaaaaakkaa', 'aaaaaaaaaaaaa', '.aaaaaaaaaaa.', '..aaaaaaaaa..', '..aa.....aa..', '..bb.....bb..'],
              ['.......h.h...', '......haaah..', '.aaaaaaaaccah', '.aaaaaaaakkaa', 'aaaaaaaaaaaaa', '.aaaaaaaaaaa.', '..aaaaaaaaa..', '.aa.....aa...', '.bb.....bb...']],
  // wave B: the vodyanoy (drown): a dark-capped water goblin, two 2-pixel yellow eyes over black pupils and a dark beard; the arms and legs change on the second frame
  vodyanoy: [['...hhhh....', '..bbbbbbb..', '.bccaaaccb.', '.bkkaaakkb.', 'aaaaaaaaaaa', '.dbbbbbbbd.', '...bbaabb..', '..bb..bb...'],
             ['...hhhh....', '..bbbbbbb..', '.bccaaaccb.', '.bkkaaakkb.', '.aaaaaaaaa.', '.dbbbbbbbd.', '...bbaabb..', '.bb.....bb.']],
  // the strzyga (flit): a thin pale hag with long dark hair, glowing eyes with black pupils and two fangs; the legs tuck up on the hop frame
  strzyga: [['..bbbbbbb..', '.bhaaaaahb.', '.bckaaakcb.', '..baawaab..', '.baaaaaaab.', '..baaaaab..', '..bb.bb....', '.bb...bb...'],
            ['..bbbbbbb..', '.bhaaaaahb.', '.bckaaakcb.', '..baawaab..', '.baaaaaaab.', '..baaaaab..', '...bbbbb...', '..b.....b..']],
  // the leshy spawn (leshy): a sapling with two 2-pixel eyes and roots that flare; the roots flicker
  leshyspawn: [['...hhh.....', '..haaaaah..', '.haccaccah.', '.aakkakkaa.', 'aaaaaaaaaaa', 'ddaaaaaaadd', 'd.bbbbbbb.d', 'd.b.b.b.b.d'],
               ['...hhh.....', '..haaaaah..', '.haccaccah.', '.aakkakkaa.', 'aaaaaaaaaaa', 'ddaaaaaaadd', 'dd.bbbbb.dd', '.d.b.b.b.d.']],
  // the rusalka (lure): a pale maiden with long hair, glowing eyes and her arms out; the tail sways
  rusalka: [['...hhhh....', '..bhaaahb..', '.bbacaacab.', '.bbakaakab.', 'bbaaaaaaabb', '..aaaaaaa..', '..baaaaab..', '..bb.bb....'],
            ['...hhhh....', '..bhaaahb..', '.bbacaacab.', '.bbakaakab.', '.baaaaaaab.', '..aaaaaaa..', '..baaaaab..', '..b.b.b....']],
  // wave C: the rakev (coffin, turret): an upright coffin with its eyes in the lid; frame 2 is the lid open, the eyes glowing
  rakev: [['....bbb....', '...baaab...', '..baaaaab..', '.baaaaaaab.', '.bwkaaakwb.', '.bbbbbbbbb.', '.baaaaaaab.', '..baaaaab..', '..baaaaab..', '..baaaaab..', '...baaab...', '....bbb....'],
          ['....bbb....', '...baaab...', '..baaaaab..', '.baaaaaaab.', '.bckaaakcb.', '.bkkkkkkkb.', '.baaaaaaab.', '..baaaaab..', '..baaaaab..', '..baaaaab..', '...baaab...', '....bbb....']],
  // hrobnik (gravedigger): a stout man in a cap with a shovel (left) and a lamp (right); the legs alternate
  hrobnik: [['....bbbb....', '...bhhhhb...', '..bbbbbbbb..', '..bakakab...', 'd.baaaaaab..', 'd.baaaaaabc.', 'd.baaaaaabk.', 'd.baaaaaab..', 'hhbaaaaab...', '..bbaaaab...', '..bb..bb....', '..kk..kk....'],
            ['....bbbb....', '...bhhhhb...', '..bbbbbbbb..', '..bakakab...', 'd.baaaaaab..', 'd.baaaaaabc.', 'd.baaaaaabk.', 'd.baaaaaab..', 'hhbaaaaab...', '..bbaaaab...', '...bb.bb....', '...kk.kk....']],
  // bludicka (will-o-wisp): a blue flame with two eyes and a tiny lantern; frame 2 is the flame flickering
  bludicka: [['.....h.....', '....hch....', '...bahab...', '..baaaaab..', '..bwkawkb..', '..baaaaab..', '...baaab...', '....bbb..c.', '.......kck.'],
             ['....h.h....', '...hhch....', '...bahab...', '..baaaaab..', '..bwkawkb..', '..baaaaab..', '...baaab...', '....bbb..c.', '......kck..']],
  // wave C, batch 2. hejkal: a tall thin shadow with antlers and glowing eyes; the legs step
  hejkal: [['h.h.....h.h', '.h.h...h.h.', '..hh.h.hh..', '...baaab...', '...bcacb...', '...baaab...', '..baaaaab..', '..baaaaab..', '...baaab...', '...baaab...', '...bd.db...', '...bb.bb...'],
           ['h.h.....h.h', '.h.h...h.h.', '..hh.h.hh..', '...baaab...', '...bwawb...', '...baaab...', '..baaaaab..', '..baaaaab..', '...baaab...', '...baaab...', '..bd...db..', '..bb...bb..']],
  // divozenka (polednice): a green-haired forest woman, dark eyes, a bundle of thorns at her hips; the skirt sways
  polednice_m: [['...aaaaa...', '..aahhhaa..', '..ahkhkha..', '...bhhhb...', '..baaaaab..', '.kbaaaaabk.', '..baaaaab..', '...baaab...', '..baaaaaab.', '...bb.bb...', '...bb.bb...'],
                ['...aaaaa...', '..aahhhaa..', '..ahkhkha..', '...bhhhb...', '..baaaaab..', 'kbaaaaaabk.', '..baaaaab..', '...baaab...', '...baaaab...', '..bb...bb..', '..bb...bb..']],
  // kikimora: a hunched bog hag with a net on her shoulder; yellow-green eyes, the legs step
  kikimora: [['....bbb....', '...bhhhb...', '..baaaaab..', '..bcakacb..', '.baaaaaaab.', 'kbaaaaaaabk', '.kbaaaaabk.', '..baaaaab..', '..bd...db..', '.bb.....bb.'],
             ['....bbb....', '...bhhhb...', '..baaaaab..', '..bcakacb..', '.baaaaaaab.', 'kbaaaaaaabk', '..kbaaabk..', '..baaaaab..', '..bd...db..', '..bb...bb..']],
  // wave C, batch 3. ohnivy_muz (fire): a walking torch, dark body and a flame on the head that flips; the legs step
  ohnivy_muz: [['.....c.....', '....cac....', '...chahc...', '...bahab...', '..bwkawkb..', '..baaaaab..', '.baaaaaaab.', '.baaaaaaab.', '..baaaaab..', '...baaab...', '..bb...bb..', '..bb...bb..'], ['....c.c....', '...cahac...', '...chahc...', '...bahab...', '..bwkawkb..', '..baaaaab..', '.baaaaaaab.', '.baaaaaaab.', '..baaaaab..', '...baaab...', '.bb.....bb.', '.bb.....bb.']],
  // lesni_pani (archer): a pale archer in a leaf cloak with a bow at her side; the arrow nocks on the second frame
  lesni_pani: [['...bbbbb...', '..bhhhhhb..', '..bwkhkwb..', '..baaaaab..', '.caaaaaaab.', '.caaaaaaab.', '..baaaaab..', '..baaaaab..', '...baaab...', '..bb...bb..', '..bb...bb..'], ['...bbbbb...', '..bhhhhhb..', '..bwkhkwb..', '..baaaaab..', '.caaaaaaab.', '.caaaaaaab.', '..baaaaab..', '.baaaaaab..', '...baaab...', '.bb.....bb.', '.bb.....bb.']],
  // zmok: a brown fuzzy ball with two white eyes and two short legs; the legs step
  zmok: [['....bbb....', '..bbaaabb..', '.baaaaaaab.', '.baacwkcab.', '.baaaaaaab.', '.baaaaaaab.', '..baaaaab..', '...bbbbb...', '...bb.bb...'], ['....bbb....', '..bbaaabb..', '.baaaaaaab.', '.baacwkcab.', '.baaaaaaab.', '.baaaaaaab.', '..baaaaab..', '...bbbbb...', '..bb...bb..']],
  // wave C, batch 4: a vlčí mládě (grey cub, ears, the legs step), a bahňák (mud blob with reeds, no legs), a hastrman starý (fish-man, the pot of souls at the belly)
  vlkodlak_pup: [['..b.....b..', '..bb...bb..', '.bbaaaaabb.', '.bwkaaawkb.', '.baahhhaab.', '..baacaab..', '.baaaaaaab.', '..baaaaab..', '..bb...bb..'],
    ['..b.....b..', '..bb...bb..', '.bbaaaaabb.', '.bwkaaawkb.', '.baahhhaab.', '..baacaab..', '.baaaaaaab.', '..baaaaab..', '.b.bb.bb.b.']],
  bahnak: [['.c.c.c.c...', '..cccccc...', '.bhhhhhhhb.', '.bhwkahwkb.', '.baaaaaaab.', 'baaaaaaaaab', 'bbaaaaaaabb', '.bbaaaaabb.', '.bb.....bb.'],
    ['..c.c.c.c..', '.c.cccccc..', '.bhhhhhhhb.', '.bhwkahwkb.', '.baaaaaaab.', 'baaaaaaaaab', 'bbaaaaaaabb', '..bbaaabb..', '..bb...bb..']],
  hastrman_elder: [['..bhhhhhb..', '.bahhhhhab.', '.bawkaawkb.', '.bbaaaaabb.', '.baaaaaaab.', '.baaaaaaab.', '.bbbbbbbbb.', '..bcccccb..', '..ddddddd..', '..b.....b..'],
    ['..bhhhhhb..', '.bahhhhhab.', '.bawkaawkb.', '.bbaaaaabb.', '.baaaaaaab.', '.baaaaaaab.', '.bbbbbbbbb.', '..bcbcbcb..', '..ddddddd..', '.bb.....bb.']],
  // wave D, batch 1: a kostlivec lučištník (a skeleton with a bow, the stave on the right, the legs step); an umrlec (grey shroud, arms forward, the stride); an upír (a pale noble in a cape, bat wings spread on frame 2)
  kostlivec_lucistnik: [['..hhhh.....', '.haaaaa....', '.kcaack.d..', '.aaaaaa..d.', '..akka...d.', '...bb....d.', '.aaddaa..d.', 'a.abba.a.d.', '..abba...d.', '..dddd.....', '..a..a.....', '.aa..aa....'],
    ['..hhhh.....', '.haaaaa....', '.kcaack.d..', '.aaaaaa..d.', '..akka...d.', '...bb....d.', '.aaddaa..d.', 'a.abba.a.d.', '..abba...d.', '..dddd.....', '.a....a....', '.aa...aa...']],
  umrlec: [['...bbbbb...', '..baaaaab..', '..kcaaakc..', '..baaaaab..', 'aaaaaaaaaaa', '...baaab...', '...baaab...', '..bbaaabb..', '..bb...bb..', '.bb.....bb.'],
    ['...bbbbb...', '..baaaaab..', '..kcaaakc..', '..baaaaab..', 'aaaaaaaaaaa', '...baaab...', '...baaab...', '..bbaaabb..', '..bb.bb....', '.bb...bb...']],
  vampyr_maly: [['...kkkkk...', '..kaaaaak..', '..acaaaca..', '...aawaa...', '..bbbbbbb..', '.bbbbbbbbb.', '.bbbbbbbbb.', 'bbbbbbbbbbb', '.bb.....bb.', '.b.......b.'],
    ['...kkkkk...', '..kaaaaak..', '..acaaaca..', 'bb.aawaa.bb', 'bbbbbbbbbbb', 'bbhbbbbbhbb', '.bbbbbbbbb.', '..bbbbbbb..', '.bb.bbb.bb.', '.b.......b.']],
  // wave D, batch 2: a strasidlo (an empty armour with a floating helmet, its visor eyes; frame 2 the helmet bobs); a morous (a dark hood, two red eyes, the cloak flares on frame 2); a kostějův sluha (a tall skeleton with a golden crown, the arms swing); a létající lebka (a floating skull, the jaw opens on frame 2)
  strasidlo_helma: [['...bbbbb...', '..bhhhhhb..', '..bcbcbcb..', '...bbbbb...', '...........', '..aaaaaaa..', '.aaaaaaaaa.', '.abbbbbbba.', '.aaaaaaaaa.', '..a.....a..', '.aa.....aa.'],
    ['...........', '...bbbbb...', '..bhhhhhb..', '..bcbcbcb..', '...bbbbb...', '..aaaaaaa..', '.aaaaaaaaa.', '.abbbbbbba.', '.aaaaaaaaa.', '..a.....a..', '.aa.....aa.']],
  morous: [['...bbbbb...', '..baaaaab..', '..bcaaacb..', '..baaaaab..', '...baaab...', '..baaaaab..', '.baaaaaaab.', 'baaaaaaaaab', 'baaaaaaaaab', 'bbbbbbbbbbb'],
    ['...bbbbb...', '..baaaaab..', '..bcaaacb..', '..baaaaab..', '...baaab...', '.baaaaaaab.', 'baaaaaaaaab', 'baaaaaaaaab', 'bbaaaaaaabb', 'bbbbbbbbbbb']],
  kostej_pul: [['..c.c.c.c..', '..ccccccc..', '...aaaaa...', '...akaka...', '....a.a....', '..bbbbbbb..', '..baabaab..', '...bbbbb...', '....bab....', '...b...b...', '..b.....b..', '..bb...bb..'],
    ['..c.c.c.c..', '..ccccccc..', '...aaaaa...', '...akaka...', '....a.a....', '.bbbbbbbbb.', '..baabaab..', '...bbbbb...', '...bab.....', '..b...b....', '.b.....b...', '.bb...bb...']],
  lebka_leta: [['...aaaaa...', '..aaaaaaa..', '.aaaaaaaaa.', '.akkaaakka.', '.aaaaaaaaa.', '..aaaaaaa..', '...a.a.a...', '....bbb....'],
    ['...aaaaa...', '..aaaaaaa..', '.aaaaaaaaa.', '.akkaaakka.', '.aaaaaaaaa.', '..aaaaaaa..', '..b.b.b.b..', '...bbbbb...']],
  // wave D, batch 3: a bílá paní (a long dress, its hem wisps on frame 2); a sněžný muž (huge arms, they drop on frame 2); a mrazík (a staff in the hand, the other side on frame 2); a ledová panna (shards float at her sides, they swap)
  duch_dama: [['...aaa.....', '..aaaaa....', '..akaka....', '..aaaaa....', '...aaa.....', '..aaaaaaa..', '.aaaaaaaaa.', '.aaaaaaaaa.', 'aaaaaaaaaaa', 'abbbbbbbbba', '.b.b.b.b.b.'],
    ['...aaa.....', '..aaaaa....', '..akaka....', '..aaaaa....', '...aaa.....', '..aaaaaaa..', '.aaaaaaaaa.', '.aaaaaaaaa.', 'aaaaaaaaaaa', 'abbbbbbbbba', 'b.b.b.b.b.b']],
  snezny_muz: [['....aaaaa....', '...aaaaaaa...', '..aakaaakaa..', '..aaaaaaaaa..', '.aaaaaaaaaaa.', 'aaaaaaaaaaaaa', 'aahaaaaaaahaa', '.aaaaaaaaaaa.', '..aaaaaaaaa..', '...aaa.aaa...', '...bbb.bbb...', '..bbb...bbb..'],
    ['....aaaaa....', '...aaaaaaa...', '..aakaaakaa..', '..aaaaaaaaa..', '.aaaaaaaaaaa.', '.aaaaaaaaaaa.', 'aaaaaaaaaaaaa', '.aaaaaaaaaaa.', '..aaaaaaaaa..', '...aaa.aaa...', '...bbb.bbb...', '..bbb...bbb..']],
  mrazik: [['...ccc...', '..ccccc..', '..aaaaa..', '..akaka..', '..awwwa..', '..wwwww..', '.bbbbbbb.', '.bbbbbbb.', '.bbbbbbb.', '.bbbbbbb.', '.b.....b.'],
    ['...ccc...', '..ccccc..', '..aaaaa..', '..akaka..', '..awwwa..', '..wwwww..', '.bbbbbbb.', '.bbbbbbb.', '.bbbbbbb.', '.bbbbbbb.', 'b.......b']],
  ledova_panna: [['c..aaa..c', '...aaa...', '..aaaaa..', '..akaka..', '...aaa...', '..bbbbb..', '.bbbbbbb.', '.bbbbbbb.', 'bbbbbbbbb', 'bbbbbbbbb', '.wbbbbbw.'],
    ['.c.aaa.c.', '...aaa...', '..aaaaa..', '..akaka..', '...aaa...', '..bbbbb..', '.bbbbbbb.', '.bbbbbbb.', 'bbbbbbbbb', 'bbbbbbbbb', 'w.w.w.w.w']],
  // wave E, batch 1: a jeskynní netopýr (the wings flap, the ears twitch), a zlý trpaslík (the pick swings on frame 2), a kamenný obr (the cracks shift), a salamandr (its mouth opens and spits)
  jeskynni_netopyr: [['bb.a.....a.bb', 'bbbaaaaaaabbb', 'bbaakaaakaabb', 'bbaaaaaaaaabb', '.bbaaaaaaabb.', '..bbaaaaabb..', '...bbaaabb...', '....bb.bb....'],
    ['b.a.......a.b', 'bbbaaaaaaabbb', 'bbaakaaakaabb', 'bbaaaaaaaaabb', 'bbbaaaaaaabbb', '.bb.aaaaa.bb.', '..bb.aaa.bb..', '.....b.b.....']],
  trpaslik_zly: [['...hhhhh...', '..haaaaah..', '..akkaakk..', '..aaaaaaa..', '.aaaaaaaaa.', '.aabbbbbaa.', 'ddbbbbbbbdd', '..bbbbbbb..', '..bb...bb..', '..bb...bb..', '..aaaaaaac.'],
    ['...hhhhh...', '..haaaaah..', '..akkaakk..', '..aaaaaaa..', '.aaaaaaaaa.', '.aabbbbbaa.', 'ddbbbbbbbdd', '..bbbbbbb..', '.bbb...bbb.', '.bb.....bb.', 'c.aaaaaaa..']],
  kamenny_obr: [['....ddddd....', '..ddhhhhhdd..', '.ddhaaaaahdd.', '.daccaaaccad.', '.dakkaaakkad.', '..daaaaaaad..', '.ddbbbbbbbdd.', 'ddaabbbbbaadd', 'daaabbbbbaaad', '.dddd...dddd.', '.bbbb...bbbb.'],
    ['....ddddd....', '..ddhhhhhdd..', '.ddhaaaaahdd.', '.daccaaaccad.', '.dakkaaakkad.', '..daaaaaaad..', '.ddbbbbbbbdd.', 'ddaabbbbbaadd', 'daaabbbbbaaad', '.ddd.....ddd.', '.bbb.....bbb.']],
  salamandr: [['..hhhh.......', '.kcaaaaaaaaaa', '..aaaaaaaaaaa', '.bbaaaaaaaaab', 'bb.aaaaaaaabb', 'bb.b.bbb.b.bb', '.dd.dddd.dd.d'],
    ['..hhhhh.c....', '.kcaaaaaaaaaa', '..aaaaaaaaaaa', '.bbaaaaaaaaab', 'bb.aaaaaaaabb', 'b.bb.b.bbb.bb', '.dd.dddd.dd.d']],
  // wave E, batch 2: a mostní troll (a hulking green brute, the club swings on frame 2), a vichřice (a whirl of leaves and snow with two faces, the leaves turn), a dráček (a little dragon, the wings flap)
  troll_most: [['....hhhhhh....', '...haaaaaah...', '..haaaaaaaaah.', '..haccaaaccah.', '..aakaaaakaa..', '.baaaaaaaaaab.', '.baaaaaaaaaab.', 'bbaaaaaaaaaabb', 'bbaaddddddaabb', '.baaaaaaaaaab.', '..bbaaaaaabb..', '..bb.bbbb.bb..', '..bb.bbbb.bb..', '.kkk.kkkk.kkk.'],
    ['....hhhhhh....', '...haaaaaah...', '..haaaaaaaaah.', '..haccaaaccah.', '..aakaaaakaa..', '.baaaaaaaaaab.', '.baaaaaaaaaab.', 'bbaaaaaaaaaabb', 'bbaaddddddaabb', '.baaaaaaaaaab.', '..bbaaaaaabb..', '.bbb.bbbb.bbb.', '.kk..bbbb..kk.', 'kkk.........kk']],
  vichrice: [['....hhhhh....', '..hhaaaaahh..', '.caawkaaakwa.', '.cbaaaaaaabc.', '..cbwkaabc...', '...baaaaab...', '..hahhhhhah..', '.ca.baaab.ac.', 'cc.baaaaab.cc', '.c.bb...bb.c.'],
    ['.....hhhhh...', '...hhaaaaahh.', '.cwkaaaakawac', '.cbaaaaaaabc.', '...cbaawkbc..', '....baaaab...', '..ha.hhhh.ha.', 'c..bbaaaaab.c', '.cc.baaaab.cc', '..c..bb.bb..c']],
  drak_maly: [['.........hh...', '...hhh..hhhh..', '..haaaahhaaca.', '.haaaaaaaaaaah', '.wkaaaaaaaaaaa', '.baaaaaaaaaaab', '..bbbaaaaabb..', '.dbbbbbbbbbd..', '..ddbcbcbdd...', '..b.b...b.b...'],
    ['.........hh...', '...hhh..hhhh..', '..haaaahhaaca.', '.haaaaaaaaaaah', '.wkaaaaaaaaaaa', '.baaaaaaaaaaab', '..bbbaaaaabb..', '.dbbbbbbbbbd..', '..ddbcbcbdd...', '..bb.....bb...']],
  // wave F, batch 1: a dark mage (a book, the orbs swap sides on frame 2), a čert (horns, sack-belt, the legs step), a firefly (the wings open on frame 2, the glow pulses)
  cernoknaznik: [['....ddddd....', '...daaaaad...', '..daaaaaaad..', '..dwkadkwad..', '..daaaaaaad..', '.dbbaaaaabbd.', '.dbaaaaaaabd.', '.dbbaccaabbd.', '.dbbaaaaabbd.', '..bbaaaaabb..', '...bbb.bbb...', '...kk...kk...'],
    ['....ddddd....', '...daaaaad...', '..daaaaaaad..', '..dwkadkwad..', '..daaaaaaad..', '.cbbaaaaabbc.', '.dbaaaaaaabd.', '.dbbaccaabbd.', '.dbbaaaaabbd.', '..bbaaaaabb..', '..bbb...bbb..', '..kk.....kk..']],
  cert_pekelnik: [['..d.......d..', '.dd.hhhhh.dd.', '..daaaaaaad..', '..dwkaakwad..', '..daaaaaaad..', '..dakwwwkad..', '.dbbaaaaabbd.', 'bbbaaaaaaabbb', '.bbcccccccbb.', '..bbbbbbbbb..', '..bb.bbb.bb..', '..kk.....kk..'],
    ['..d.......d..', '.dd.hhhhh.dd.', '..daaaaaaad..', '..dwkaakwad..', '..daaaaaaad..', '..dakkkkkad..', '.dbbaaaaabbd.', 'bbbaaaaaaabbb', '.bbcccccccbb.', '..bbbbbbbbb..', '..bbb...bbb..', '..kkk...kkk..']],
  svatojansky_brouk: [['.d.........d.', '..hhh...hhh..', '.hhhhhhhhhhh.', '..bwkaaakwb..', '...bbaaabb...', '....ccccc....', '.....ccc.....', '......c......'],
    ['.d.........d.', '.hhh.....hhh.', 'hhhhhhhhhhhhh', '..bwkaaakwb..', '...bbaaabb...', '...ccccccc...', '....ccccc....', '.....ccc.....']],
  // wave G, batch 1: baba jaga's hut on two chicken legs (the windows glow, the legs step on frame 2)
  baba_jaga_hut: [['......ddd......', '.....ddhdd.....', '....ddhhhdd....', '...ddddddddd...', '..ddddddddddd..', '.aaaaaaaaaaaaa.', '.aaccaaaaaccaa.', '.aaaaaakaaaaaa.', '.aaaaakkkaaaaa.', '.bbbbbbbbbbbbb.', '..b.b...b.b....', '..b..b.b...b...'],
    ['......ddd......', '.....ddhdd.....', '....ddhhhdd....', '...ddddddddd...', '..ddddddddddd..', '.aaaaaaaaaaaaa.', '.aaccaaaaaccaa.', '.aaaaaakaaaaaa.', '.aaaaakkkaaaaa.', '.bbbbbbbbbbbbb.', '...b.b...b.b...', '.b...b.b...b...']],
  // wave G, batch 2: a green giant (the bolts crackle on frame 2), a bandaged mummy (the wrap trails on frame 2), a shambler (its arm falls off on frame 2)
  frankenstein: [['..ddddddddd..', '..daaaaaaad..', '..dwkaaakwd..', '..daawwwaad..', '..daaaaaaad..', '.cdbbaaabbdc.', '..dbaaaaabd..', '.bbbaaaaabbb.', '.bbbbaaabbbb.', '..kk.....kk..', '..kk.....kk..', '.kkk.....kkk.'],
    ['..ddddddddd..', '..daaaaaaad..', '..dwkaaakwd..', '..daawwwaad..', '..daaaaaaad..', '.wdbbaaabbdw.', '..dbaaaaabd..', '.bbbaaaaabbb.', '.bbbbaaabbbb.', '.kk.......kk.', '.kk.......kk.', 'kkk.......kkk']],
  mumie: [['...ddddddd...', '..daaaaaaad..', '..dwkaaakwd..', '..daabbbaad..', '..daaaaaaad..', '.waabbbbbaaw.', '.waaaaaaaaaw.', '..aabaaabaa..', '..aaa...aaa..', '.a.aa.....aa.', '.a.aa.....aa.', '..a..........'],
    ['...ddddddd...', '..daaaaaaad..', '..dwkaaakwd..', '..daabbbaad..', '..daaaaaaad..', '.waabbbbbaaw.', '.waaaaaaaaaw.', '..aabaaabaa..', '...aaa.aaa...', '..aa.....aa..', '..a.......a..', '.............']],
  // wave G, batch 3: a bubák, a long dark sack-man with glowing eyes (the glow stays, the legs step on frame 2)
  bubak: [['.....ddd.....', '....daaad....', '...daaaaad...', '..dacaaacad..', '..daaaaaaad..', '.daaaaaaaaad.', '.daaaaaaaaad.', '.daaaaaaaaad.', '..daaaaaaad..', '...dbbbbbd...', '...bb...bb...', '..b.......b..'],
    ['.....ddd.....', '....daaad....', '...daaaaad...', '..dacaaacad..', '..daaaaaaad..', '.daaaaaaaaad.', '.daaaaaaaaad.', '.daaaaaaaaad.', '..daaaaaaad..', '...dbbbbbd...', '..bb.....bb..', '.b.........b.']],
  // wave G, batch 4: a clay giant, a glowing word on its forehead (the legs step on frame 2)
  golem: [['....ddddd....', '...daaaaad...', '..dacccaaad..', '..daaaaaaad..', '.daakaaakaad.', '.dbaaaaaaabd.', 'daaaaaaaaaaad', 'daaaaaaaaaaad', '.daaaaaaaaad.', '..dbbbbbbbd..', '..kk.....kk..', '.kkk.....kkk.'],
    ['....ddddd....', '...daaaaad...', '..dacccaaad..', '..daaaaaaad..', '.daakaaakaad.', '.dbaaaaaaabd.', 'daaaaaaaaaaad', 'daaaaaaaaaaad', '.daaaaaaaaad.', '..dbbbbbbbd..', '.kk.......kk.', 'kkk.......kkk']],
  // wave G, batch 4: doktor faust, a thin man in a black coat with a red scroll (the legs step on frame 2)
  cernokneznik_faust: [['...ddddd...', '..dhhhhhd..', '..dhkhkhd..', '...dhhhd...', '..daaaaad..', '.daaaaaacd.', '.daaaaaacd.', '.daaaaaacd.', '..daaaaad..', '..bb...bb..', '..kk...kk..'],
    ['...ddddd...', '..dhhhhhd..', '..dhkhkhd..', '...dhhhd...', '..daaaaad..', '.daaaaaacd.', '.daaaaaacd.', '.daaaaaacd.', '..daaaaad..', '.bb.....bb.', '.kk.....kk.']],
  // wave G, batch 4: a scarecrow on its pole, the straw on its arms (the hem and the straw change on frame 2)
  strasak: [['...ddddddd...', '.ddddddddddd.', '..dakaaakd...', '..dbaaaaabd..', '..dkaakaad...', '.aaaaaaaaaaa.', '..dbbbbbbbd..', '..bbbbbbbbb..', '......b......', '......b......', '......b......', '.....bbb.....'],
    ['...ddddddd...', '.ddddddddddd.', '..dakaaakd...', '..dbaaaaabd..', '..dkaakaad...', '.aaaaaaaaaaa.', '..dbbbbbbbd..', '..bbbbbbbbb..', '......b......', '......b......', '......b......', '.....bbb.....']],
  // wave G, batch 4: a bear with a golden collar (the legs spread on frame 2)
  medved_kouzelny: [['.dd........dd.', 'dbbd......dbbd', '.daaaaaaaaaad.', '.daakaaaakaad.', '.daaaaaakaaad.', 'dccccccccccccd', 'daaaaaaaaaaad.', 'daaaaaaaaaaaad', 'daaaaaaaaaaad.', '.daaaaaaaaaad.', '..dbb....bbd..', '..bbb....bbb..'],
    ['.dd........dd.', 'dbbd......dbbd', '.daaaaaaaaaad.', '.daakaaaakaad.', '.daaaaaakaaad.', 'dccccccccccccd', 'daaaaaaaaaaad.', 'daaaaaaaaaaaad', 'daaaaaaaaaaaad', '.daaaaaaaaaad.', '.dbb....bbbd..', '..bbb...bbb...']],
  // wave G, batch 5: a ghostly hag on a sleeper's chest (the sleeper's blanket stays; the hem drifts on frame 2)
  mara: [['....ddddd....', '...dhhhhhd...', '...dhcahcd...', '...daaaaad...', '..daakkkaad..', '..daaaaaaad..', '.daaaaaaaaad.', '.daaaaaaaaad.', 'bbbbbbbbbbbbb', 'bbbbbbbbbbbbb', 'bbbbbbbbbbbbb', '.bbbbbbbbbbb.'],
    ['....ddddd....', '...dhhhhhd...', '...dhcahcd...', '...daaaaad...', '..daakkkaad..', '..daaaaaaad..', '..daaaaaaad..', '.daaaaaaaaad.', 'bbbbbbbbbbbbb', 'bbbbbbbbbbbbb', 'bbbbbbbbbbbbb', '..bbbbbbbbb..']],
  zombie_horda: [['....ddddd....', '...daaaaad...', '..dwkaaakwd..', '..dbaaaaabd..', '.aabbaaabbaa.', '.aabbaaabbaa.', '...dbbbbbd...', '...abb.bba...', '...bb...bb...', '..kk.....kk..', '..kk.....kk..', '.............'],
    ['....ddddd....', '...daaaaad...', '..dwkaaakwd..', '..dbaaaaabd..', '.aabbaaabbaa.', '..dbbbbbd....', '...dbbbbbd...', '...abb.bba...', '...bb...bb...', '..kk.....kk..', '.kk.......kk.', '.............']],
  // wave E5 (prelud): a night apparition that sits on sleepers; a dark hood, pale glowing eyes, long arms out (frame 1) then down (frame 2)
  prelud: [['...bbbbb...', '..baaaaab..', '..bcaaacb..', '..baaaaab..', '.bbaaaaabb.', 'bbbaaaabbb.', '...baaab...', '..bb.bb....', '.bb...bb...', '.b.....b...'],
         ['...bbbbb...', '..baaaaab..', '..bcaaacb..', '..baaaaab..', '...baaab...', '..baaaaab..', '...baaab...', '..bb.bb....', '..bb.bb....', '.bb...bb...']],
  // wave E8 (fext): an old soldier with a morion helmet, pale glassy eyes, the legs step on frame 2 (no outline)
  fext: [['....ccc....', '...bbbbb...', '.bbbbbbbbb.', '...akaka...', '...aaaaa...', '.bbbbcbbbb.', 'a.bbbcbbb.a', 'a.bbbcbbb.a', '...bb.bb...', '...bb.bb...', '..kk...kk..'],
         ['....ccc....', '...bbbbb...', '.bbbbbbbbb.', '...akaka...', '...aaaaa...', '.bbbbcbbbb.', 'a.bbbcbbb.a', 'a.bbbcbbb.a', '...bbbbb...', '..bb...bb..', '.kk.....kk.']],
  // wave E9 (shubin): a mine spirit in a fur cap and a long sheepskin coat, a lamp in one hand; the lamp arm swings and the legs step on frame 2 (no outline)
  shubin: [['...hhhhh...', '..hhhhhhh..', '...akaka...', '...wwwww...', '..bbwwwbb..', '.bbbbwbbbb.', '.abbbbbbbac', '..bbbbbbbcc', '..hhhhhhh..', '...bb.bb...', '..kk...kk..'],
           ['...hhhhh...', '..hhhhhhh..', '...akaka...', '...wwwww...', '..bbwwwbbac', '.bbbbwbbbcc', '.abbbbbbb..', '..bbbbbbb..', '..hhhhhhh..', '..bb...bb..', '.kk.....kk.']],
  // wave E10 (lesovik): a short old man of the woods: twigs on his head, a long mossy beard, arms like branches; the arms and legs move on frame 2 (no outline)
  lesovik: [['.c.....c.', '..cbbbc..', '..bbbbb..', '..akaka..', '..bbbbb..', 'c.bbbbb.c', 'ccbbbbbcc', '...bbb...', '...c.c...', '..cc.cc..'],
            ['c.......c', '.ccbbbcc.', '..bbbbb..', '..akaka..', 'c.bbbbb.c', 'ccbbbbbcc', '..bbbbb..', '...bbb...', '..c...c..', '.cc...cc.']],
  // wave E12 (navka): a drowned girl: long green hair, a pale face and gown that ends in drips; the hair and hem sway on frame 2 (no outline)
  navka: [['...bbbbb...', '..bbbbbbb..', '..bakakab..', '..baaaaab..', '.bbaaaaabb.', '.ba.aaa.ab.', '.b.aaaaa.b.', '...aaaaa...', '..aaaaaaa..', '..a.a.a.a..'],
          ['...bbbbb...', '..bbbbbbb..', '..bakakab..', '..baaaaab..', '..baaaaab..', 'bba.aaa.abb', '...aaaaa...', '...aaaaa...', '..aaaaaaa..', '...a.a.a...']],
  // wave E13 (ohnivy_pes): a lean hound with pointed ears, a flame mane and a flame tail; the legs stride on frame 2 (no outline)
  ohnivy_pes: [['c........b.b..', 'cc......cbbb..', '.cc..c.caacaa.', '..ahhchcaaaakk', '..aaaaaaaaabb.', '..aaaaaaaaa...', '..aa.....aa...', '.bb.......bb..', '.b.........b..'],
               ['.c.......b.b..', 'cc.....c.bbb..', 'cc..c.ccaacaa.', '..ahchhcaaaakk', '..aaaaaaaaabb.', '..aaaaaaaaa...', '...aa...aa....', '...bb...bb....', '...b....b.....']],
  // wave E14 (bazilisek): a low lizard with a red cockscomb and a curled tail; the legs shift on frame 2 (no outline)
  bazilisek: [['.........c.c..', '.........cccc.', '........aaaaa.', '........aakaaa', 'b.......aaabcc', 'bb.....aaab...', '.bb..aaaaab...', '..bbaaaaaaa...', '...aabbbbaa...', '...b.b...b.b..'],
              ['..........c.c.', '.........cccc.', '........aaaaa.', '........aakaaa', '........aaabcc', 'b......aaab...', 'bb...aaaaab...', '.bbbaaaaaaa...', '...aabbbbaa...', '....bb...bb...']],
  // wave E15 (cerveny_kohout): a rooster with a yellow comb and a flame tail; he struts on frame 2 (no outline)
  cerveny_kohout: [['.........c.c..', 'c........ccc..', 'cc.......aaaa.', '.cc......aakac', 'ccaa.....aaab.', '.aaaaaaaaaab..', '..aaabbbaaa...', '...aabbbaa....', '....c...c.....', '...cc..cc.....'],
                   ['..........c.c.', '.........ccc..', 'c........aaaa.', 'cc.......aakac', '.ccaa....aaab.', 'ccaaaaaaaaab..', '..aaabbbaaa...', '...aabbbaa....', '.....c.c......', '....cc.cc.....']],
  // wave E11 (sotek): a tiny sprite with a floppy pointed cap and big ears, grinning; he hops with the legs tucked on frame 2 (no outline)
  sotek: [['.......cc', '.....ccc.', '..cccccc.', 'b.bbbbb.b', 'bbakbkabb', '..bbbbb..', '..bwwwb..', '...ccc...', '..ccccc..', '..b...b..', '.bb...bb.'],
          ['......cc.', '.....ccc.', '..cccccc.', '..bbbbb..', 'bbakbkabb', 'b.bbbbb.b', '..bwwwb..', '.b.ccc.b.', '..ccccc..', '.bb...bb.', '.........']],
  // wave E7 (skrat): a small goblin with a red cap, eyes open wide on frame 2 (no outline)
  skrat: [['...ccccc...', '..ccccccc..', '..bbbbbbb..', '.baaaaaaab.', '.baakaakab.', '.baaaaaaab.', '..baaaaab..', '..bb.bb....', '.bb...bb...', '.b.....b...'],
          ['...ccccc...', '..ccccccc..', '..bbbbbbb..', '.bawaaawab.', '.baaaaaaab.', '..baaaaab..', '.bb.....bb.', '.b.......b.', 'bb.......bb', '...........']],
  // wave E6 (plivnik): a squat imp with a hen's comb and a yellow beak; the beak opens on frame 2
  plivnik: [['....cc.....', '...hhhh....', '..haaaaa...', '..akaaka...', '..aaccaa...', '.baaaaaab..', 'bbaaaaaabb.', '.baaaaaab..', '..aaaaaa...', '...b..b....', '..bb..bb...'],
            ['....cc.....', '...hhhh....', '..haaaaa...', '..akaaka...', '..acccca...', '.baakkaab..', '.baaccaab..', 'bbaaaaaabb.', '..aaaaaa...', '...b..b....', '.bb....bb..']],
};
const enemyCache = new Map();
export function enemySprite(arch, pal) {
  const key = arch + pal.join('');
  let s = enemyCache.get(key);
  if (!s) {
    const mix = (c, t, k) => '#' + [1, 3, 5].map((o) => Math.round(parseInt(c.substr(o, 2), 16) * (1 - k) + t * k).toString(16).padStart(2, '0')).join('');
    const p = { a: pal[0], b: pal[1], c: pal[2], w: '#fff', k: '#111', h: mix(pal[0], 255, 0.3), d: mix(pal[1], 0, 0.35) };
    s = ART[arch].map((rows) => fromArt(rows, p, true));
    enemyCache.set(key, s);
  }
  return s;
}
export const hasEnemyArt = (arch) => Object.hasOwn(ART, arch);   // a monster has a sprite (boss archetypes do not; the bestiary grid skips them)
// radius of an enemy of this dungeon type, as the sim computes it
export function enemyRadius(d, type) {
  if (type === HUT_IMP) return ARCH.imp.r;                                    // a hut's imp (wave G)
  if (type >= 10) return ARCH[helperArch(d, type)].r * 1.5;                 // a boss helper (type 10 + stage)
  if (type >= 6) return ARCH[d.boss.arch].r * (d.boss.scale || 2.6) * d.stages[type - 6].size;
  if (type === 5) return ARCH[d.elite[0]].r * 1.5;
  return ARCH[d.roster[type][0]].r;
}
const HUT_IMP = 13;   // = shared/sim.js HUT_IMP: a baba jaga hut's imp
const helperArch = (d, type) => d.roster[Math.min(d.roster.length - 1, 2 + type - 10)][0];
export function enemyFor(d, type) {
  if (type === HUT_IMP) return ['imp', ['#e8502a', '#7a1a0a', '#ff0']];      // a hut's imp (wave G): the imp's own palette
  if (type >= 10) return [helperArch(d, type), d.boss.pal];
  if (type >= 6) return [d.boss.arch, d.boss.pal];
  if (type === 5) return [d.elite[0], d.elite[1]];
  return [d.roster[type][0], d.roster[type][1]];
}

// ---------- readability outlines (POLISH-PLAN.md A4) ----------
// WCAG-style relative luminance of an RGB 0..255 colour
const relLum = (r, g, b) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const avgCol = new WeakMap();        // sprite -> its average opaque colour (0..255), once per sprite
const tintedCache = new WeakMap(); // sprite -> ground key -> recoloured copy (or the sprite itself)
// An enemy sprite whose average opaque colour has WCAG ratio < 2.0 against the dungeon ground is
// recoloured instead of outlined: lightened on a dark ground, darkened on a light one, in the
// smallest steps that reach 2.0 (hue is kept). Bosses are never touched, so render.js only hands
// this the rest.
export function contrasted(spr, ground) {   // ground: the dungeon ground average as RGB 0..1
  let per = tintedCache.get(spr);
  if (!per) tintedCache.set(spr, per = new Map());
  const key = ground.map((v) => Math.round(v * 4096)).join('.');   // dungeons differ by far more than 1/4096
  if (per.has(key)) return per.get(key);
  let out = spr;
  let a = avgCol.get(spr);
  if (a === undefined) {
    const d = spr.getContext('2d').getImageData(0, 0, spr.width, spr.height).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    a = n ? [r / n, g / n, b / n] : null;
    avgCol.set(spr, a);
  }
  if (a) {
    const ga = ground.map((v) => v * 255), lg = relLum(ga[0], ga[1], ga[2]);
    const ratio = (c) => { const [l1, l2] = [relLum(c[0], c[1], c[2]), lg].sort((x, y) => y - x); return (l1 + 0.05) / (l2 + 0.05); };
    if (ratio(a) < 2.0) {
      const to = lg < 0.3 ? 255 : 0, mix = (c, k) => c.map((v) => v + (to - v) * k);
      let k = 0.1; while (k < 0.9 && ratio(mix(a, k)) < 2.0) k += 0.05;
      out = mk(spr.width, spr.height);
      const x = out.getContext('2d'); x.drawImage(spr, 0, 0);
      const im = x.getImageData(0, 0, spr.width, spr.height), d = im.data;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3]) for (let c = 0; c < 3; c++) d[i + c] = d[i + c] + (to - d[i + c]) * k;
      x.putImageData(im, 0, 0);
      out.lw = spr.lw; out.lh = spr.lh;
    }
  }
  per.set(key, out);
  return out;
}

// ---------- heroes (12x16) ----------
const SKIN = '#f2c38f';
const HERO = {
  krakonos: { hat: [[4, 0, 4, 1, '#5a3a1a'], [3, 1, 6, 2, '#5a3a1a']], extra: [[3, 6, 6, 3, '#dfe8d0']] },
  zbojnik: { hat: [[3, 1, 6, 2, '#222'], [2, 2, 8, 1, '#222'], [8, 0, 1, 2, '#e33']], extra: [[3, 10, 6, 1, '#c9a14a']] },
  perun: { hat: [[3, 1, 6, 2, '#f0d040'], [2, 2, 1, 4, '#f0d040'], [9, 2, 1, 4, '#f0d040']], extra: [[3, 11, 6, 1, '#ff0']] },
  cert: { skin: '#c0392b', hat: [[3, 0, 1, 2, '#222'], [8, 0, 1, 2, '#222'], [3, 2, 6, 1, '#3a1010']], extra: [[10, 12, 2, 1, '#c0392b'], [11, 11, 1, 1, '#c0392b']] },
  bohatyr: { hat: [[3, 1, 6, 2, '#bbb'], [5, 0, 2, 1, '#bbb'], [3, 3, 1, 2, '#bbb'], [8, 3, 1, 2, '#bbb']], extra: [[0, 7, 3, 5, '#8a5a2a'], [1, 8, 1, 3, '#d4a017'], [5, 6, 2, 1, '#7a4a1a']] },
  vedma: { hat: [[3, 1, 6, 3, '#7d3c98'], [2, 3, 1, 5, '#7d3c98'], [9, 3, 1, 5, '#7d3c98']], extra: [[3, 11, 6, 1, '#3a8a3a']] },
  hastrman: { skin: '#5ac08a', hat: [[3, 1, 6, 2, '#1a5a5a'], [4, 0, 4, 1, '#c9a05a']], extra: [[3, 11, 6, 1, '#2a8a8a']] },
  polednice: { hat: [[3, 1, 6, 2, '#ffe060'], [2, 2, 1, 5, '#ffe060'], [9, 2, 1, 5, '#ffe060']], extra: [[3, 11, 6, 1, '#fff']] },
  golem: { skin: '#9a9a86', big: true, hat: [], extra: [[5, 9, 2, 2, '#ee5']] },
  rarasek: { hat: [[3, 1, 6, 2, '#c0392b'], [5, 0, 2, 1, '#c0392b'], [6, -1, 1, 1, '#c0392b']], extra: [[10, 11, 2, 1, '#c0392b'], [11, 10, 1, 1, '#c0392b'], [3, 6, 6, 1, '#7a3a1a']] },
  morana: { hat: [[3, 1, 6, 3, '#fff'], [3, 0, 1, 1, '#aee'], [5, 0, 1, 1, '#aee'], [8, 0, 1, 1, '#aee'], [2, 3, 1, 5, '#fff'], [9, 3, 1, 5, '#fff']], extra: [[3, 11, 6, 1, '#cff']] },
  baba: { hat: [[3, 1, 6, 2, '#bbb'], [2, 3, 1, 3, '#bbb'], [9, 3, 1, 3, '#bbb']], extra: [[6, 5, 2, 1, '#b08060'], [3, 11, 6, 1, '#c9a05a']] },
  vodyanoy: { skin: '#8fd8c8', hat: [[3, 1, 6, 2, '#155e70'], [4, 0, 4, 1, '#2e8b9a']], extra: [[3, 11, 6, 1, '#4fc3d8'], [10, 10, 2, 1, '#9ff'], [11, 9, 1, 1, '#9ff']] },
  licho: { skin: '#b9c79a', hat: [[3, 1, 6, 1, '#3b4a1e'], [4, 0, 4, 1, '#3b4a1e']], extra: [[4, 5, 1, 1, '#000'], [3, 11, 6, 1, '#556b2f']] },
  strzyga: { skin: '#e0e0e0', hat: [], extra: [[3, 11, 6, 1, '#a0a0a0']] },
  utopenec: { skin: '#9fb7bd', hat: [[3, 1, 6, 2, '#2c3e4a'], [2, 3, 1, 3, '#2c3e4a'], [9, 3, 1, 3, '#2c3e4a']], extra: [[3, 11, 6, 1, '#5a6f86'], [4, 6, 1, 2, '#7fd0e0'], [8, 9, 1, 2, '#7fd0e0']] },
  hejkal: { skin: '#c8b48a', hat: [[3, 1, 6, 2, '#2f6b4f'], [4, 0, 4, 1, '#8a5a2a'], [2, 2, 1, 2, '#3c6e47'], [9, 2, 1, 2, '#3c6e47']], extra: [[4, 5, 1, 1, '#ffd23f'], [7, 5, 1, 1, '#ffd23f'], [3, 11, 6, 1, '#3c6e47']] },
  // the Šumař is drawn without the dark outline (plain: true, see heroSprite): a red folk cap with a feather, a fiddle under his right arm
  sumar: { skin: '#e3b98a', plain: true, hat: [[3, 1, 6, 2, '#8b1e3f'], [4, 0, 4, 1, '#8b1e3f'], [8, -1, 1, 3, '#f2c230']], extra: [[3, 11, 6, 1, '#3a1a0a'], [10, 7, 2, 6, '#9a5a2a'], [10, 9, 2, 1, '#c9a05a'], [11, 5, 1, 3, '#5a3a1a']] },
  // the Svarožič is drawn without the dark outline: a dark smith's cap, a leather apron and a hammer on his right
  svarozic: { skin: '#d9a27a', plain: true, hat: [[3, 1, 6, 2, '#2b2b2b'], [2, 2, 8, 1, '#2b2b2b']], extra: [[3, 11, 6, 1, '#5a3a1a'], [9, 6, 1, 5, '#6a4a2a'], [8, 5, 3, 2, '#9aa0a8']] },
  // the Leší is drawn without the dark outline: a green hood, a bow on his left
  lesij: { skin: '#b9c9a0', plain: true, hat: [[3, 0, 6, 3, '#3f6e3a'], [2, 2, 1, 2, '#2f5a2a'], [9, 2, 1, 2, '#2f5a2a']], extra: [[3, 11, 6, 1, '#2a4a24'], [1, 5, 1, 7, '#6a4a2a'], [0, 6, 1, 1, '#6a4a2a']] },
  // Mokoš is drawn without the dark outline: a violet kerchief, a spindle with a gold whorl held on her right
  mokos: { skin: '#e8c8a8', plain: true, hat: [[3, 1, 6, 2, '#8a6fb0'], [2, 2, 8, 1, '#5e4a7a']], extra: [[3, 11, 6, 1, '#5e4a7a'], [9, 5, 1, 6, '#c8b8d8'], [8, 3, 3, 2, '#f2c94c']] },
  // Ježibaba is drawn without the dark outline: a pointed green-black hat and a little cauldron at her side
  jezibaba: { skin: '#9ab88a', plain: true, hat: [[3, 0, 6, 2, '#2b2b3a'], [2, 1, 8, 1, '#2b2b3a'], [1, 2, 10, 1, '#2b2b3a']], extra: [[3, 11, 6, 1, '#3a2a1a'], [8, 8, 3, 3, '#3b3b3b'], [9, 7, 1, 1, '#7fd96a']] },
};
const shade = (hex, k) => '#' + [1, 3, 5].map((i) => Math.max(0, Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * k))).toString(16).padStart(2, '0')).join('');
export const heroSkin = (cls) => HERO[cls].skin || SKIN;
// a skin id from the server (room members, run players): only a known id counts, anything else is the class colours ('')
export const wornSkin = (raw) => (typeof raw === 'string' && Object.hasOwn(SKIN_BY, raw) ? raw : '');
const heroCache = new Map();
export function heroSprite(cls, frame, skin = '') {     // skin: a hero skin id (shared/data.js SKINS); '' = the class colours
  const key = cls + frame + skin;
  let s = heroCache.get(key);
  if (s) return s;
  const h = HERO[cls], col = (SKIN_BY[skin]?.tint) || CLASS[cls].col, face = h.skin || SKIN, bob = frame ? 1 : 0;
  s = make(12, 17, (x) => {
    if (h.big) {
      rects(x, [[2, 2 + bob, 8, 6, face], [1, 8 + bob, 10, 5, skin ? col : shade(face, 0.85)], [3, 4 + bob, 2, 1, '#ee5'], [7, 4 + bob, 2, 1, '#ee5'], [0, 8 + bob, 1, 4, face], [11, 8 + bob, 1, 4, face],
        [2, 13, 3, 3 - (frame ? 1 : 0), shade(face, 0.7)], [7, 13, 3, 3 - (frame ? 0 : 1), shade(face, 0.7)]]);
      rects(x, h.extra.map(([a, b, c, d, e]) => [a, b + bob, c, d, e]));
      return;
    }
    rects(x, [[3, 2 + bob, 6, 5, face], [4, 4 + bob, 1, 1, '#111'], [7, 4 + bob, 1, 1, '#111'], [3, 7 + bob, 6, 5, col], [2, 7 + bob, 1, 4, shade(col, 0.75)], [9, 7 + bob, 1, 4, shade(col, 0.75)],
      [3, 12, 2, 4 - (frame ? 1 : 0), '#3a2a20'], [7, 12, 2, 4 - (frame ? 0 : 1), '#3a2a20']]);
    rects(x, h.hat.map(([a, b, c, d, e]) => [a, b + bob, c, d, e]));
    rects(x, h.extra.map(([a, b, c, d, e]) => [a, b + bob, c, d, e]));
  }, !!h.plain);   // plain heroes (the Šumař) skip the outline and the bevel
  heroCache.set(key, s);
  return s;
}

// ---------- held weapons: 17 kinds x 4 tiers (blade up, pivot = the grip) ----------
// art letters: b blade/head, e edge/highlight, g guard/fitting, h handle, k grip end, j gem
// art is either one grid (the same shape for every tier) or four grids, tier 1..4, so a higher tier
// can grow a wider guard, a gem and more fittings on top of the better material colours.
const ARM_ART = {
  sword: { pv: [2.5, 9.5], art: ['..e..', '..e..', '.ebb.', '.ebb.', '.ebb.', '.ebb.', '.ebb.', '.ebb.', 'ggjgg', '..h..', '..h..', '..k..'] },
  dagger: { pv: [2.5, 5.5], art: ['..e..', '.ebb.', '.ebb.', '.ebb.', 'ggjgg', '..h..', '..k..'] },
  axe: { pv: [5.5, 8.5], art: ['..bbbh.', '.bbbeh.', 'bbbbeh.', '.bbeeh.', '..bb.h.', '.....j.', '.....h.', '.....h.', '.....h.', '.....h.', '.....k.'] },
  hammer: { pv: [3, 8.5], art: ['gggggg', 'gbbebg', 'gbbebg', 'gggggg', '..hh..', '..hh..', '..hj..', '..hh..', '..hh..', '..hh..', '..kk..'] },
  mace: { pv: [2.5, 7.5], art: ['..g..', '.gbg.', 'gbjbg', '.gbg.', '..g..', '..h..', '..h..', '..h..', '..h..', '..h..', '..k..'] },
  spear: { pv: [2.5, 9.5], art: ['..e..', '.ebb.', '.ebb.', '..b..', '.ggg.', '..h..', '..h..', '..j..', '..h..', '..h..', '..h..', '..h..', '..h..', '..k..'] },
  staff: { pv: [2.5, 8.5], art: ['.ggg.', 'gjjjg', 'gjjjg', '.ggg.', '..h..', '..h..', '..h..', '..h..', '..h..', '..h..', '..h..', '..k..'] },
  wand: { pv: [1.5, 5.5], art: ['.j.', 'jej', '.j.', '.h.', '.h.', '.h.', '.h.', '.k.'] },
  scythe: { pv: [6.5, 8.5], art: ['..eeebh.', '.ebb..h.', 'eb....h.', 'b.....h.', '......h.', '......g.', '......h.', '......h.', '......h.', '......h.', '......h.', '......k.'] },
  club: { pv: [2.5, 7.5], art: ['.bbb.', 'bbebb', 'bgegb', 'bbebb', '.bbb.', '..h..', '..h..', '..h..', '..h..', '..h..', '..k..'] },
  bow: { pv: [0.5, 4.5], art: ['..hhe', '.h..e', 'h...e', 'h...e', 'g...e', 'h...e', 'h...e', '.h..e', '..hhe'] },
  flail: { pv: [2.5, 11.5], art: ['..g..', '.gbg.', 'gbjbg', '.gbg.', '..g..', '..e..', '.e...', '..e..', '.e...', '..e..', '..h..', '..h..', '..h..', '..k..'] },
  sabre: { pv: [2.5, 9.5], art: [
    ['...bb..', '..bbb..', '..bbb..', '..bbb..', '.bbb...', '.bbb...', '.bbb...', '..bgg..', '..h....', '..h....', '..k....'],
    ['..ebb..', '.ebbb..', '.ebbb..', '.ebbb..', '.ebbb..', '.ebbb..', '.ebbb..', '.ebb...', 'ggggg..', '..hh...', '..hh...', '..kk...'],
    ['..ebb..', '.ebbb..', '.ebbb..', '.ebbb..', '.ebbb..', '.ebbb..', '.ebbb..', '.ebb...', 'ggjgg..', '..hh...', '..hh...', '..kk...'],
    ['...e...', '.ebbb..', '.ebbb..', '.ebbb..', '.ebbb..', '.ebbb..', '.ebbb..', '.ebbb..', '.gjjg..', '.ggggg.', '..hhh..', '..hjh..', '..kkk..'],
  ] },
  halberd: { pv: [3, 10.5], art: [
    ['..e....', '..bbb..', '..bbb..', '..bbb..', '..bbbb.', '..bbbbb', '...bbbb', '....bb.', '...h...', '...h...', '...h...', '...h...', '...h...', '...k...'],
    ['..e....', '.ebbb..', '.ebbb..', '.ebbb..', '.ebbbb.', '.ebbbbb', '..ebbbb', '...ebb.', '...g...', '...hh..', '...hh..', '...hh..', '...hh..', '...kk..'],
    ['..ej...', '.ebbb..', '.ebbb..', '.ebbb..', '.ebbbb.', '.ebbbbb', '..ebbbb', '...ebbj', '..jjj..', '...hh..', '...hh..', '...hh..', '...hh..', '...kk..'],
    ['..ej...', '.ebbb..', '.ebbbb.', '.ebbbbb', 'ebbbbbb', '.ebbbbb', '..ebbbb', '..ebbj.', '.jjjj..', '..j.j..', '...hh..', '...hh..', '...hh..', '...kk..'],
  ] },
  gusle: { pv: [2, 3.5], art: [
    ['...g...', '...h...', '...h...', '..ggg..', '.bbbbb.', '.bbeeb.', '.bbebb.', '.bbbbb.', '..b.k..', '...k...'],
    ['...g...', '...h...', '...h...', '..ggg..', '.bbbbb.', '.bbeebh', '.bbebbh', '.bbebb.', '..bkk..', '...k...'],
    ['...j...', '...hh..', '...hh..', '.ggjgg.', '.bbbbb.', '.bbeeb.', '.bbebbh', '.bbebb.', '..bkk..', '...j...'],
    ['.jj....', '...j...', '...h...', '..ggg..', '.gbbbg.', '.bbeebh', '.bbebbh', '.gbbbg.', '.jjbkkj', '...k...'],
  ] },
  whip: { pv: [1.5, 8.5], art: [
    ['....k..', '...h...', '..h....', '.h.....', '..h....', '...h...', '...h...', '....h..', '.hhgh..', '.kk....'],
    ['....k..', '...e...', '..e....', '.e.....', '..e....', '...e...', '...e...', '....e..', '.hhgh..', '.hkkh..'],
    ['....jk.', '...e...', '..e....', '.e.....', '..e....', '...e...', '...e...', '....e..', '.hgjgh.', '.kjkkj.'],
    ['...jjj.', '...e...', '..e....', '.e.....', '..e....', '...e...', '...e...', '....e..', '.jgjgj.', 'jkkkkkj'],
  ] },
  pick: { pv: [4.5, 9.5], art: ['..eeb..', '.eebbb.', 'ebbbbbh', '...bb.h', '.....gh', '.....h.', '.....h.', '.....j.', '.....h.', '.....h.', '.....k.'] },
  glaive: { pv: [3, 10.5], art: ['...e...', '..ebb..', '.ebbb..', '.ebbbb.', '..ebbb.', '...ebb.', '...ggg.', '...h...', '...h...', '...h...', '...h...', '...h...', '...k...'] },
  javelin: { pv: [3, 9], art: ['....b..', '...ebe.', '...ebe.', '....h..', '....h..', '....h..', '....h..', '....j..', '....h..', '....k..', '....k..'] },
  trident: { pv: [3, 9], art: ['..b.b..', '..b.b..', '..b.b..', '.ebebe.', 'eeeeeee', 'ggggggg', '...g...', '...h...', '...h...', '...j...', '...h...', '...k...'] },
};
const ARM_METAL = [
  { b: '#8d949a', e: '#cfd5da', g: '#6b4a2a', h: '#8a5a2a', k: '#3a2a1a', j: '#6b4a2a' },
  { b: '#b8c4d0', e: '#eaf2fa', g: '#c9a05a', h: '#6b4420', k: '#2a1a10', j: '#c9a05a' },
  { b: '#d6dce4', e: '#ffffff', g: '#e8b830', h: '#7a2a2a', k: '#3a1010', j: '#e03030' },
  { b: '#7ad8f0', e: '#e8feff', g: '#b070f0', h: '#2a2a5a', k: '#10102a', j: '#ff5adf' },
  { b: '#ffcf3a', e: '#fff6c0', g: '#d8281e', h: '#5a1010', k: '#2a0606', j: '#6cf0ff' },      // legendary
];
const ARM_WOOD = [
  { b: '#a0702e', e: '#c99a54', g: '#6b4a2a', h: '#8a5a2a', k: '#4a3018', j: '#c9a05a' },
  { b: '#7a4a22', e: '#a06a38', g: '#8d949a', h: '#6b4420', k: '#2a1a10', j: '#8d949a' },
  { b: '#4a2a14', e: '#7a5030', g: '#e8b830', h: '#7a2a2a', k: '#3a1010', j: '#e03030' },
  { b: '#4a3a8a', e: '#8a70e0', g: '#7ad8f0', h: '#2a2a5a', k: '#10102a', j: '#ff5adf' },
  { b: '#ffcf3a', e: '#fff6c0', g: '#d8281e', h: '#5a1010', k: '#2a0606', j: '#6cf0ff' },      // legendary
];
const armCache = new Map();
export function armSprite(id) {                 // id like 'sword3' = type + tier
  let s = armCache.get(id);
  if (s) return s;
  const type = id.slice(0, -1), tier = +id.slice(-1), a = ARM_ART[type];
  if (!a) return null;
  const mat = ARM_TYPES[type].mat === 'wood' ? ARM_WOOD : ARM_METAL;   // a second legend of a type (id digit 6) takes the legendary palette
  const art = Array.isArray(a.art[0]) ? a.art[Math.min(tier, a.art.length) - 1] || a.art[a.art.length - 1] : a.art;
  s = fromArt(art, mat[Math.min(tier, mat.length) - 1]);
  s.px = a.pv[0] + 1; s.py = a.pv[1] + 1;             // +1: the outline pad
  armCache.set(id, s);
  return s;
}
// upgrade glow: +3..+5 green, +6..+8 blue, +9 gold
export const armGlow = (plus) => plus >= 9 ? '#ffd23f' : plus >= 6 ? '#6cf' : plus >= 3 ? '#7dff7d' : null;

// ---------- passive icons (14x14-ish) ----------
const PASSIVE_ART = {
  srdce: { pal: { r: '#e33', w: '#fcc' }, art: ['.rr...rr.', 'rrrr.rrrr', 'rwrrrrrrr', 'rrrrrrrrr', '.rrrrrrr.', '..rrrrr..', '...rrr...', '....r....'] },
  boty: { pal: { b: '#c9742a', w: '#e8a050', k: '#4a2a10' }, art: ['..bbbb...', '..bbbb...', '..bwbb...', '..bbbb...', '..bbbb...', '.bbbbbbb.', 'bbbbbbbbb', 'kkkkkkkkk'] },
  sila: { pal: { y: '#f2c38f', o: '#d89a60', c: '#c0392b' }, art: ['..yyyyy..', '.yyyyyyy.', 'yyoyoyoyy', 'yyyyyyyyy', 'yyyyyyyyy', '.yyyyyyy.', '.ccccccc.', '.ccccccc.'] },
  spech: { pal: { f: '#b0743a', c: '#cff', s: '#ffd23f' }, art: ['fffffff', 'fcccccf', '.fcscf.', '..fsf..', '...f...', '..fsf..', '.fsssf.', 'fsssssf', 'fffffff'] },
  magnet: { pal: { r: '#e33', b: '#38f', w: '#eee' }, art: ['www...www', 'rrr...bbb', 'rrr...bbb', 'rrr...bbb', 'rrrr.bbbb', '.rrrbbbb.', '..rrbbb..', '...rbb...'] },
  moudrost: { pal: { b: '#5a3aa8', w: '#f4ecd8', k: '#a09070' }, art: ['.bbbbb.bbbbb.', 'bwwwwwbwwwwwb', 'bwkkwwbwwkkwb', 'bwwwwwbwwwwwb', 'bwkkkwbwkkwwb', 'bwwwwwbwwwwwb', '.bbbbbbbbbbb.'] },
  rytina: { pal: { s: '#9aa6b2', l: '#d8e0e8', d: '#5b6670' }, art: ['sssssssss', 'sllllllls', 'sllsllsls', 'sllllllls', 'sslllllss', '.sslllss.', '..sssss..', '...sss...'] },
  klic: { pal: { g: '#e0b030', d: '#8a6418', w: '#fff0a0' }, art: ['..ggg..', '.gwwwg.', '.gw.wg.', '..ggg..', '...g...', '...gg..', '...g...', '...gg..'] },
  plast: { pal: { p: '#6a4fa0', l: '#b9a6e0', d: '#3c2a66' }, art: ['..ppppp..', '.pplllpp.', 'pplllllpp', 'ppldddlpp', 'pdddddddp', 'pdddddddp', '.pdddddp.', '..ppp....'] },
  jitr: { pal: { y: '#ffd23f', r: '#e33', w: '#fff3c0' }, art: ['....w....', '...wyw...', '..wyyyw..', 'wwyyyyyww', '.yyyyyyy.', '..yyryy..', '...yyy...', '....y....'] },
};
const passCache = new Map();
export function passiveSprite(id) {
  let s = passCache.get(id);
  if (!s && PASSIVE_ART[id]) { s = fromArt(PASSIVE_ART[id].art, PASSIVE_ART[id].pal, { thickness: 1, shadow: false }); passCache.set(id, s); }
  return s;
}

// companions: small pets drawn beside the hero (7 px tall, same outline and bevel as the rest)
const COMP_ART = {
  domovoj: { pal: { h: '#7a4a22', f: '#f0c8a0', w: '#e9e4d8', k: '#1a1a1a' }, art: ['.hhhhh.', 'hhhhhhh', '.fkfkf.', '.wwwww.', 'wwwwwww', 'wwwwwww', '.wwwww.'] },
  cerna_kocka: { pal: { k: '#202028', e: '#ffd23f' }, art: ['k.....k', 'kk...kk', 'kkkkkkk', 'kekkkek', 'kkkkkkk', '.kkkkk.', '.k...k.'] },
  bludicka: { pal: { c: '#6fd8ff', w: '#ffffff' }, art: ['..ccc..', '.cwwwc.', 'cwwwwwc', 'cwwwwwc', 'cwwwwwc', '.cwwwc.', '..ccc..'] },
  topik: { pal: { h: '#3d5a6a', f: '#b8d8d0', w: '#6fb6c8', k: '#102a34' }, art: ['.hhhhh.', 'hhhhhhh', '.fkfkf.', '.fffff.', 'wwwwwww', '.wwwww.', '..w.w..'] },   // Utopenec's minion: a drowned boy in weed-green water
};
const compCache = new Map();
export function companionSprite(id) {
  let s = compCache.get(id);
  if (!s && COMP_ART[id]) { s = fromArt(COMP_ART[id].art, COMP_ART[id].pal); compCache.set(id, s); }
  return s;
}

// ---------- weapons, items ----------
const objCache = new Map();
const O = {
  2: () => make(7, 10, (x) => rects(x, [[3, 0, 3, 2, '#ffe94a'], [2, 2, 3, 2, '#ffe94a'], [1, 4, 5, 2, '#ffe94a'], [3, 6, 2, 2, '#ffe94a'], [2, 8, 2, 2, '#ffe94a']]), false),   // lightning icon
  4: () => make(5, 11, (x) => rects(x, [[1, 0, 3, 3, '#8a5a2a'], [0, 1, 5, 2, '#6b4420'], [2, 3, 1, 8, '#a0702e']]), false),             // club icon
  5: () => make(10, 7, (x) => rects(x, [[1, 2, 4, 4, '#7ee05a'], [4, 0, 4, 5, '#5ec040'], [6, 3, 4, 4, '#7ee05a'], [3, 4, 4, 3, '#5ec040']]), false), // poison cloud icon
  6: () => make(7, 9, (x) => rects(x, [[3, 0, 1, 2, '#6cf'], [2, 2, 3, 2, '#6cf'], [1, 4, 5, 4, '#4aa8e8'], [2, 8, 3, 1, '#4aa8e8'], [2, 5, 1, 1, '#cff']]), false),   // puddle icon
  7: () => make(11, 11, (x) => rects(x, [[4, 0, 3, 1, '#ffe060'], [2, 1, 2, 1, '#ffe060'], [7, 1, 2, 1, '#ffe060'], [1, 2, 1, 2, '#ffe060'], [9, 2, 1, 2, '#ffe060'], [0, 4, 1, 3, '#ffe060'], [10, 4, 1, 3, '#ffe060'], [1, 7, 1, 2, '#ffe060'], [9, 7, 1, 2, '#ffe060'], [2, 9, 2, 1, '#ffe060'], [7, 9, 2, 1, '#ffe060'], [4, 10, 3, 1, '#ffe060'], [4, 4, 3, 3, '#ffb020']]), false), // noon ring icon
  8: () => make(9, 9, (x) => rects(x, [[1, 2, 7, 6, '#9a9a86'], [2, 0, 5, 3, '#b0b09c'], [1, 7, 2, 2, '#6a6a5a'], [6, 7, 2, 2, '#6a6a5a'], [3, 4, 3, 1, '#6a6a5a']]), false), // fist icon
  0: () => make(3, 11, (x) => rects(x, [[1, 0, 1, 11, '#8a5a2a'], [0, 0, 3, 2, '#c9a05a']]), false),           // staff
  1: () => make(7, 7, (x) => rects(x, [[3, 0, 1, 7, '#8a5a2a'], [0, 0, 4, 3, '#ccd'], [1, 1, 2, 1, '#fff']]), false), // hatchet
  3: () => make(6, 6, (x) => rects(x, [[1, 1, 4, 4, '#222'], [0, 2, 6, 2, '#222'], [2, 2, 1, 1, '#777'], [4, 0, 1, 1, '#fd0'], [5, 0, 1, 1, '#f60']]), false), // bomb
  9: () => make(6, 5, (x) => rects(x, [[1, 1, 4, 3, '#c0392b'], [0, 4, 6, 1, '#7a1a10'], [2, 0, 2, 1, '#c0392b']]), false), // cap
  10: () => make(5, 5, (x) => rects(x, [[2, 0, 1, 5, '#cff'], [1, 1, 3, 3, '#8de'], [2, 2, 1, 1, '#fff']]), false),   // ice shard
  11: () => make(14, 13, (x) => rects(x, [[1, 0, 12, 2, '#a0522d'], [2, 2, 10, 6, '#c9a05a'], [4, 3, 2, 2, '#fd0'], [8, 3, 2, 2, '#fd0'], [6, 6, 2, 2, '#5a3a1a'], [3, 8, 1, 4, '#e8c030'], [10, 8, 1, 4, '#e8c030'], [2, 12, 3, 1, '#e8c030'], [9, 12, 3, 1, '#e8c030']]), false), // hut
  // the six new in-run weapons (12..17): the thrown / placed object, drawn pointing up (the renderer turns it toward the flight)
  12: () => fromArt(['....bbbb...', '..eeeeeeee.', '.bb....bbb.', '.b......bb.', 'hhb......bb', 'hh.........', 'hh.........', 'hh.........', 'kk.........'],
    { b: '#b8c4d0', e: '#eaf2fa', h: '#8a5a2a', k: '#3a2a1a' }),                                                                                            // kosa: a curved blade on a shaft
  13: () => fromArt(['..e..', '.eee.', '..s..', '..s..', '..s..', 'f.s.f', '.f.f.'], { e: '#eaf2fa', s: '#8a5a2a', f: '#c0392b' }),                            // luk: an arrow
  14: () => fromArt(['..aaa..', '.abbba.', 'aabbbaa', 'abwwwba', 'aabbbaa', '.abbba.', '..aaa..'], { a: '#4a8ad0', b: '#cfe8ff', w: '#ffffff' }),              // duch: a glowing wisp
  15: () => fromArt(['..ee..', '.ebbe.', 'ebbbbe', '.ebbe.', '.gggg.', '..ss..', '..ss..', '..ss..', '..ss..', '..ss..', '..kk..'],
    { e: '#eaf2fa', b: '#b8c4d0', g: '#8d949a', s: '#8a5a2a', k: '#3a2a1a' }),                                                                             // kopi: a long spear tip
  16: () => fromArt(['...c...', '..ccc..', '.ccccc..', '.ccccccc.', '.ccccc..', '.ccccc..', 'gccccccg', 'ggggggggg', '...c...'], { c: '#ffd23f', g: '#c98a1a' }), // zvon: a golden bell
  17: () => fromArt(['.www.', 'wwwwg', 'wwwwg', 'gwwgg', '.ggg.'], { w: '#a8a89c', g: '#7a7a72' }),                                                        // prak: a small stone
  18: () => fromArt(['.bbbbb.', '.bwwwbb', 'bwwbbbb', 'bbbbbbb', 'bbababb', 'bbbbbbb', '.bbbbb.', '..bbb..'], { b: '#4aa8d8', w: '#cfeeff', a: '#eaf8ff' }), // boure: a water orb with a foam fleck
  19: () => fromArt(['..rr...', '.rrrr..', 'rrrrr..', '.rrrrr.', '..rrrr.', '...rr..', '..gg...', '.ggg...', 'ggg....'], { r: '#a01818', g: '#4a7a2a' }), // krvavylist: a blood leaf on a stem
  // the Chaloupka's shot: an egg from the hut on hen's legs (no outline)
  egg: () => make(3, 4, (x) => rects(x, [[1, 0, 1, 1, '#fff6dc'], [0, 1, 3, 2, '#f2e2b8'], [1, 3, 1, 1, '#c9a05a'], [0, 1, 1, 1, '#fffdf4']]), false, true),
  // index 40: the Šumař's song, a folded eighth note
  40: () => fromArt(['...nn', '...nn', '...n.', '...n.', '...n.', 'nnnn.', 'nnnnn'], { n: '#e8b84a' }),   // pisen: a music note
  // index 41 (Svarožič's first spell): the anvil; index 42 (Leší's first spell): a green tracking arrow
  41: () => fromArt(['.wwwwww.', 'wwwwwwww', '.wwwwww.', '..wwww..', '..wwww..', '.wwwwww.', 'wwwwwwww', 'dddddddd'], { w: '#9aa0a8', d: '#4a4f58' }),   // kovadlo: an anvil
  42: () => fromArt(['...g....', '..gg....', '.gggggg.', 'gggggggg', '.gggggg.', '..gg....', '...g....'], { g: '#7fbf5a' }),
  // index 43 (Mokoš's first spell): a spindle with a whorl; index 44 (Ježibaba's first spell): a cauldron with a green brew
  43: () => fromArt(['...www..', '..wwwww.', '...www..', '....s...', '....s...', '....s...', '...sss..', '..sssss.'], { w: '#f2c94c', s: '#c8b8d8' }),
  44: () => fromArt(['.f.f.f..', '..ffff..', '.dddddd.', 'dddddddd', 'dddddddd', 'dddddddd', '.dddddd.', '..d..d..'], { d: '#3b3b3b', f: '#7fd96a' }),   // stopa: a tracking arrow
};
// main-hand attacks (held weapons): thrown ones reuse a flying sprite, the rest show the armory weapon itself
const HELD_FLIES = { bow: 13, javelin: 15, spear: 15, trident: 15, staff: 14, wand: 14 };
export function objSprite(wix) {
  let s = objCache.get(wix);
  if (!s && O[wix]) { s = O[wix](); objCache.set(wix, s); }
  if (!s && WEAPONS[wix]?.held) { const type = WEAPONS[wix].id.slice(2); s = HELD_FLIES[type] ? objSprite(HELD_FLIES[type]) : armSprite(type + '1'); objCache.set(wix, s); }
  return s;
}
const pickCache = [];
// base colours of the seven pickups; tiers 0..3 are the gems. The readability test
// (test/readability.test.js) keeps every one of them in contrast with every ground.
export const PICK_COLS = ['#5ff0ff', '#7dff8a', '#e0a6ff', '#fff04a', '#e33', '#bbb', '#c8803a', '#8ff0d0'];   // 7: the amulet chest (mint)
// the colour-blind palettes recolour the same art: K maps a base colour to the palette's (null = normal colours)
let RC = null;
const K = (h) => (RC && RC[h]) || h;
const P = [
  () => make(3, 4, (x) => rects(x, [[1, 0, 1, 4, K('#5ff0ff')], [0, 1, 3, 2, K('#5ff0ff')], [1, 1, 1, 1, K('#e6ffff')]]), false, true),
  () => make(4, 5, (x) => rects(x, [[1, 0, 2, 5, K('#7dff8a')], [0, 1, 4, 3, K('#7dff8a')], [1, 1, 1, 1, K('#eaffee')]]), false, true),
  () => make(5, 6, (x) => rects(x, [[2, 0, 1, 6, K('#e0a6ff')], [1, 1, 3, 4, K('#e0a6ff')], [0, 2, 5, 2, K('#e0a6ff')], [1, 2, 1, 1, K('#f0d8ff')]]), false, true),
  () => fromArt(['.oooo.', 'oyhyyo', 'oyyyyo', 'oyyydo', 'oyyddo', '.oooo.'], { o: K('#e0a010'), y: K('#fff04a'), h: K('#ffffe6'), d: K('#ffb820') }, true),
  () => make(7, 6, (x) => rects(x, [[0, 0, 3, 3, K('#e33')], [4, 0, 3, 3, K('#e33')], [1, 2, 5, 2, K('#e33')], [2, 4, 3, 1, K('#e33')], [3, 5, 1, 1, K('#e33')], [1, 1, 1, 1, K('#fcc')]]), false, true),
  () => make(7, 7, (x) => rects(x, [[0, 0, 2, 5, K('#bbb')], [5, 0, 2, 5, K('#bbb')], [0, 5, 7, 2, K('#bbb')], [0, 0, 2, 2, K('#e33')], [5, 0, 2, 2, K('#38f')]]), false, true),
  () => make(9, 8, (x) => rects(x, [[0, 2, 9, 6, K('#c8803a')], [0, 0, 9, 3, K('#e09a4a')], [4, 3, 1, 3, K('#fff04a')], [3, 3, 3, 1, K('#fff04a')]]), false, true),
  // 7: the amulet chest (mint): 13x11 now (was 9x9), a lit lid over a darker body, a gold clasp and the mint stone; no outline
  () => make(13, 11, (x) => rects(x, [[0, 0, 13, 4, K('#8ff0d0')], [1, 1, 11, 1, K('#f4fff9')], [0, 4, 13, 1, K('#2d7a66')], [0, 5, 13, 6, K('#5fb89c')], [1, 6, 11, 4, K('#8ff0d0')], [5, 4, 3, 4, K('#fff04a')], [6, 6, 1, 2, K('#f4fff9')]]), false, true),
];
const pickCaches = new Map();   // palette object -> sprites (null palette = pickCache)
export function pickSprite(tier, pal = null) {
  if (!pal) return pickCache[tier] || (pickCache[tier] = P[tier]());
  let c = pickCaches.get(pal);
  if (!c) { c = {}; pickCaches.set(pal, c); }
  if (!c[tier]) {
    RC = {}; PICK_COLS.forEach((h, i) => { RC[h] = pal.pick[i]; });
    try { c[tier] = P[tier](); } finally { RC = null; }
  }
  return c[tier];
}
const bulletCache = {};
// one enemy bullet per colour: a flat cross with a hot centre inside a 1px white ring, so it stays
// readable on every ground (POLISH-PLAN.md A2)
export const bulletSprite = (col = '#ff5a3a') => bulletCache[col] || (bulletCache[col] = outline(make(3, 3, (x) => {
  rects(x, [[0, 1, 3, 1, col], [1, 0, 1, 3, col], [1, 1, 1, 1, '#ffffff']]);
}, true), [255, 255, 255]));

// ---------- ground ----------
const groundCache = new Map();
// Pixel ground: a 128x128 tile of the base colour with scattered 1-2 px specks, plus small
// hand-drawn decorations per dungeon. Glacier's icy palette is darkened in shared/data.js itself
// (POLISH-PLAN.md A5), so the readability test checks every dungeon as drawn.
export function ground(ctx, d) {
  let p = groundCache.get(d.id);
  if (p) return p;
  const S = 128, c = mk(S, S), x = c.getContext('2d');
  let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const [base, dark, light, deep] = d.bg.map((c) => tuneHex(c));   // colour pass: a more saturated, slightly dimmer floor (biome.js GROUND_TUNE)
  x.fillStyle = base; x.fillRect(0, 0, S, S);
  for (let i = 0; i < 700; i++) { x.fillStyle = [dark, light, deep][Math.floor(rnd() * 3)]; x.fillRect(Math.floor(rnd() * S), Math.floor(rnd() * S), 1 + (rnd() < 0.3 ? 1 : 0), 1); }
  const sp = specksOf(d.id);                           // the biome's own speck pattern (biome.js), on a separate seed so the decorations stay where they were
  if (sp) { let s2 = 777; const r2 = () => ((s2 = (s2 * 1664525 + 1013904223) >>> 0) / 4294967296); x.fillStyle = sp; for (let i = 0; i < 90; i++) x.fillRect(Math.floor(r2() * S), Math.floor(r2() * S), 1, 1); }
  const deco = {
    grass: (px, py) => { x.fillStyle = '#5fae52'; x.fillRect(px, py, 1, 3); x.fillRect(px + 2, py + 1, 1, 2); x.fillStyle = '#2d5e2b'; x.fillRect(px + 1, py + 2, 1, 1); },
    bones: (px, py) => { x.fillStyle = '#cfcab8'; x.fillRect(px, py, 5, 1); x.fillRect(px - 1, py - 1, 1, 3); x.fillRect(px + 5, py - 1, 1, 3); },
    lava: (px, py) => { x.fillStyle = '#e8601a'; x.fillRect(px, py, 4, 1); x.fillRect(px + 3, py + 1, 3, 1); x.fillStyle = '#ffb030'; x.fillRect(px + 1, py, 2, 1); },
    rocks: (px, py) => { x.fillStyle = '#6a6058'; x.fillRect(px, py, 4, 3); x.fillStyle = '#847a70'; x.fillRect(px, py, 4, 1); },
    reeds: (px, py) => { x.fillStyle = '#6a8a3a'; x.fillRect(px, py, 1, 5); x.fillRect(px + 2, py + 1, 1, 4); x.fillStyle = '#8a6a3a'; x.fillRect(px, py - 1, 1, 2); },
    ice: (px, py) => { x.fillStyle = '#e8f6ff'; x.fillRect(px, py, 1, 4); x.fillRect(px - 1, py + 1, 3, 1); },
    forest: (px, py) => { x.fillStyle = '#1a3a1a'; x.fillRect(px, py, 3, 5); x.fillStyle = '#0a2a0a'; x.fillRect(px + 1, py + 5, 1, 3); x.fillStyle = '#e33'; x.fillRect(px + 4, py + 2, 2, 1); x.fillRect(px + 3, py + 1, 3, 1); x.fillStyle = '#2d5e2b'; x.fillRect(px + 5, py + 4, 2, 2); x.fillRect(px + 1, py + 6, 2, 1); },
    ruins: (px, py) => { x.fillStyle = '#5a5a5a'; x.fillRect(px, py, 2, 6); x.fillRect(px + 4, py, 2, 5); x.fillStyle = '#4a4a4a'; x.fillRect(px + 1, py + 6, 4, 2); x.fillRect(px + 2, py + 3, 1, 3); x.fillStyle = '#c0392b'; x.fillRect(px + 6, py + 1, 1, 4); x.fillRect(px + 6, py + 1, 2, 1); x.fillRect(px + 7, py + 2, 1, 2); },
    crystals: (px, py) => { x.fillStyle = '#6cf'; x.fillRect(px, py, 2, 4); x.fillRect(px + 3, py + 1, 2, 3); x.fillStyle = '#a8f'; x.fillRect(px + 1, py, 1, 2); x.fillRect(px + 4, py + 1, 1, 2); x.fillStyle = '#fff'; x.fillRect(px, py, 1, 1); x.fillRect(px + 4, py + 1, 1, 1); x.fillStyle = '#5a8'; x.fillRect(px + 6, py + 2, 3, 1); x.fillRect(px + 6, py + 3, 1, 1); },
    wheat: (px, py) => { x.fillStyle = '#b89a38'; x.fillRect(px, py + 2, 1, 5); x.fillRect(px + 3, py + 3, 1, 4); x.fillStyle = '#f0d060'; x.fillRect(px, py - 2, 1, 4); x.fillRect(px - 1, py - 1, 1, 1); x.fillRect(px + 1, py, 1, 1); x.fillRect(px + 3, py - 1, 1, 4); x.fillRect(px + 2, py, 1, 1); x.fillRect(px + 4, py + 1, 1, 1); x.fillStyle = '#d03a2a'; x.fillRect(px + 6, py + 4, 2, 2); x.fillStyle = '#1a1a1a'; x.fillRect(px + 7, py + 5, 1, 1); },
    graves: (px, py) => { x.fillStyle = '#6a6878'; x.fillRect(px, py + 1, 4, 5); x.fillRect(px + 1, py, 2, 1); x.fillStyle = '#8a889a'; x.fillRect(px + 1, py + 1, 1, 3); x.fillStyle = '#3a3a46'; x.fillRect(px - 1, py + 6, 6, 1); x.fillStyle = '#c8c0d8'; x.fillRect(px + 6, py + 2, 1, 3); x.fillRect(px + 5, py + 3, 3, 1); },
    peaks: (px, py) => { x.fillStyle = '#7a8a9a'; x.fillRect(px, py + 3, 6, 3); x.fillRect(px + 1, py + 1, 4, 2); x.fillStyle = '#e8f4ff'; x.fillRect(px + 2, py, 2, 2); x.fillRect(px + 1, py + 2, 1, 1); x.fillRect(px + 4, py + 2, 1, 1); x.fillStyle = '#5a6a7a'; x.fillRect(px + 3, py + 4, 3, 2); },
    peat: (px, py) => { x.fillStyle = '#1e2a0e'; x.fillRect(px, py + 2, 6, 2); x.fillStyle = '#5a7a3a'; x.fillRect(px + 1, py, 1, 2); x.fillRect(px + 4, py + 1, 1, 2); x.fillStyle = '#7a7a3a'; x.fillRect(px + 2, py + 4, 2, 1); },
    skulls: (px, py) => { x.fillStyle = '#d8d2c0'; x.fillRect(px + 1, py, 3, 2); x.fillRect(px, py + 1, 5, 2); x.fillStyle = '#2a2418'; x.fillRect(px + 1, py + 1, 1, 1); x.fillRect(px + 3, py + 1, 1, 1); x.fillStyle = '#8a8270'; x.fillRect(px - 2, py + 4, 9, 1); x.fillRect(px + 1, py + 3, 1, 3); },
    snow: (px, py) => { x.fillStyle = '#f4fbff'; x.fillRect(px, py, 2, 2); x.fillStyle = '#c8e0f0'; x.fillRect(px + 3, py + 2, 1, 1); x.fillRect(px - 1, py + 3, 1, 1); x.fillStyle = '#8aa8c0'; x.fillRect(px + 4, py - 1, 2, 1); },
    castle: (px, py) => { x.fillStyle = '#5a3030'; x.fillRect(px, py, 3, 6); x.fillRect(px + 4, py + 2, 2, 4); x.fillStyle = '#3a1a1a'; x.fillRect(px + 1, py + 1, 1, 1); x.fillStyle = '#ff7a20'; x.fillRect(px + 1, py + 3, 1, 1); x.fillRect(px + 5, py + 3, 1, 1); },
    lake: (px, py) => { x.fillStyle = '#4a8aa8'; x.fillRect(px, py + 2, 5, 1); x.fillRect(px + 1, py + 4, 4, 1); x.fillStyle = '#8ad0e8'; x.fillRect(px + 2, py + 1, 2, 1); x.fillStyle = '#a0a880'; x.fillRect(px + 6, py, 1, 3); },
    hunt: (px, py) => { x.fillStyle = '#4a4a5a'; x.fillRect(px, py + 1, 2, 2); x.fillRect(px + 3, py, 2, 2); x.fillStyle = '#8a8aa0'; x.fillRect(px + 1, py + 1, 1, 1); x.fillRect(px + 4, py, 1, 1); x.fillStyle = '#e8e0a0'; x.fillRect(px + 6, py + 4, 1, 1); },
    storm: (px, py) => { x.fillStyle = '#566080'; x.fillRect(px, py + 2, 4, 4); x.fillStyle = '#6a7498'; x.fillRect(px + 1, py, 2, 3); x.fillStyle = '#7a86a8'; x.fillRect(px + 1, py, 1, 2); x.fillStyle = '#ffe94a'; x.fillRect(px + 6, py, 1, 2); x.fillRect(px + 5, py + 2, 1, 2); x.fillRect(px + 6, py + 4, 1, 2); },
  }[d.deco];
  for (let i = 0; i < 26; i++) deco(4 + Math.floor(rnd() * (S - 10)), 4 + Math.floor(rnd() * (S - 10)));
  p = ctx.createPattern(c, 'repeat'); p.size = S; p.img = c;   // a real CanvasPattern does not expose its source
  groundCache.set(d.id, p);
  return p;
}

// ---------- 3x5 text ----------
const GL = {
  A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010', P: '110101110100100', Q: '010101101111011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111',
  0: '111101101101111', 1: '010110010010111', 2: '110001010100111', 3: '110001010001110', 4: '101101111001001', 5: '111100110001110', 6: '011100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001110', '-': '000000111000000', '.': '000000000000010', '!': '010010010000010',
};
const textCache = new Map();
export function text(ctx, str, x, y, col = '#fff') {
  const s = String(str).normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
  if (ctx.globalAlpha === 1 && s) {      // a label is painted once and then copied; a faded one is still painted pixel by pixel (the shadow shows through it)
    const key = col + s;
    let c = textCache.get(key);
    if (!c) {
      if (textCache.size >= 128) textCache.delete(textCache.keys().next().value);
      c = document.createElement('canvas'); c.width = s.length * 4; c.height = 6;
      glyphs(c.getContext('2d'), s, 0, 0, col); textCache.set(key, c);
    }
    ctx.drawImage(c, x, y);
  } else glyphs(ctx, s, x, y, col);
}
function glyphs(ctx, s, x, y, col) {
  let cx = x;
  for (const ch of s) {
    const g = GL[ch];
    if (g) { ctx.fillStyle = '#000'; for (let i = 0; i < 15; i++) if (g[i] === '1') ctx.fillRect(cx + (i % 3) + 1, y + ((i / 3) | 0) + 1, 1, 1); ctx.fillStyle = col; for (let i = 0; i < 15; i++) if (g[i] === '1') ctx.fillRect(cx + (i % 3), y + ((i / 3) | 0), 1, 1); }
    cx += 4;
  }
}
export const textWidth = (s) => String(s).length * 4 - 1;
