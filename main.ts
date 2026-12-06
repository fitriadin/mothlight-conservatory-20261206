// main.ts — the hand-in program for The Mothlight Conservatory
// (best-point-and-click-game-20261206-2000).
//
// The game itself lives in game/: a static point-and-click adventure that a
// desktop browser plays offline from its own files. Wren, junior keeper of a
// storm-battered rooftop glasshouse, has one evening to make the rare Moon
// Orchid bloom: mend the pump so the fountain runs, water the orchid, oil
// the rusty roof-vent crank, open the vent to the moonlight, and light the
// terrace lantern so the night moths find their way in. Four painted rooms
// (Conservatory Hall, Potting Shed, Pump Nook, Roof Terrace), a satchel of
// tools with one two-item combination, a head keeper who remembers what
// Wren has done, and a win screen under the moths.
//
// This program does three things, in order:
//   1. It proves the game on disk is the game described above. It cross-
//      checks the world data, the puzzle code, the dialogue gates and the
//      page markup against each other, refuses any reference that would
//      leave game/ or touch the network, and solves the puzzle graph from
//      the opening state to the bloom, step by step, so a broken chain
//      fails here instead of in front of a player.
//   2. It stages the entry: game/ and screenshots/ are copied into the
//      output directory (the directory itself is never removed — the
//      grader bind-mounts it — only its previous contents are cleared),
//      and every staged byte is hashed against the source it came from.
//   3. It writes dossier.json with the vendored buildDossier and then
//      re-reads what it wrote: schema, cover, image hashes, text size and
//      a byte-for-byte rebuild must all agree before it reports success.
//
// Everything printed is deterministic — sorted names, content hashes, no
// clock, no randomness — so two runs over the same tree produce the same
// output directory and the same report.
//
// Run it the way the grader does (MAKEFUN_OUTPUT_DIR stands in for /output
// outside the grader's container):
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play the game itself with: node serve.ts  (then http://localhost:8080)

import { createHash } from 'node:crypto';
import { cpSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_SCHEMA,
  DossierError,
  buildDossier,
  canonicalJson,
  htmlFacts,
  importMapOf,
  isRelativeRef,
  isRelativeSpecifier,
  readGameTree,
  resolveGamePath,
  sourceImports,
  type DossierCaps,
} from './vendor/makefun-game.ts';

// ---------------------------------------------------------------------------
// 1. The entry, as constants
// ---------------------------------------------------------------------------

const HERE = fileURLToPath(new URL('.', import.meta.url));
const GAME_DIR = join(HERE, 'game');
const SHOTS_DIR = join(HERE, 'screenshots');
const OUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const GAME_TITLE = 'The Mothlight Conservatory';
const COMPETITION_SLUG = 'best-point-and-click-game-20261206-2000';

// The scorer's caps for this bounty. Only text_max_bytes shapes the dossier
// bytes; the rest refuse an entry the scorer would refuse, so the program
// fails locally exactly where the scorer would.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Every file the game is allowed to ship, POSIX paths under game/. The page
// loads index.html, which loads style.css and src/main.js; the eight other
// modules are reached through main.js's static imports. Anything missing
// breaks the game; anything extra is not part of this entry.
const EXPECTED_GAME_FILES: readonly string[] = [
  'index.html',
  'style.css',
  'src/audio.js',
  'src/character.js',
  'src/dialogue.js',
  'src/input.js',
  'src/main.js',
  'src/puzzles.js',
  'src/render.js',
  'src/state.js',
  'src/world.js',
];

// The modules src/main.js imports directly, in the order it imports them.
// Each one must exist and each of its own imports must stay inside game/.
const ENTRY_MODULE = 'src/main.js';
const DIRECT_IMPORTS: readonly string[] = [
  'src/world.js',
  'src/state.js',
  'src/render.js',
  'src/character.js',
  'src/dialogue.js',
  'src/puzzles.js',
  'src/input.js',
  'src/audio.js',
];

// Element ids index.html must carry: the scene, the hotspot layer, Wren,
// the dialogue box, the satchel strip and the two overlays. main.js looks
// every one of these up by id at boot, so a missing id is a dead game.
const REQUIRED_ELEMENT_IDS: readonly string[] = [
  'stage',
  'room-name',
  'hint-btn',
  'sound-btn',
  'restart-btn',
  'scene',
  'hotspots',
  'wren',
  'cursor-label',
  'goal-chip',
  'portrait',
  'speaker',
  'line',
  'continue-btn',
  'inventory',
  'selected-note',
  'win-overlay',
  'win-art',
  'win-title',
  'win-text',
  'win-stats',
  'play-again-btn',
  'intro-overlay',
  'start-btn',
];

// ---------------------------------------------------------------------------
// 2. The world model: rooms, satchel, flags
// ---------------------------------------------------------------------------
//
// A second, independent statement of what game/src/world.js and
// game/src/state.js declare. The cross-checks in section 5 compare the two
// statements; the solver in section 6 plays this model to the win. If the
// game files and this model ever disagree, the hand-in stops.

interface RoomModel {
  /** Display name shown in the page header. */
  name: string;
  /** Hotspot ids a player can click in this room, in world.js order. */
  hotspots: readonly string[];
  /** Rooms reachable from here in one click, by hotspot travel target. */
  exits: readonly string[];
}

const ROOMS: Readonly<Record<string, RoomModel>> = {
  hall: {
    name: 'Conservatory Hall',
    hotspots: ['orchid', 'fountain', 'bench', 'drawer', 'bram', 'to-shed', 'to-pump', 'to-terrace'],
    exits: ['shed', 'pump', 'terrace'],
  },
  shed: {
    name: 'Potting Shed',
    hotspots: ['sacks', 'can-spot', 'pots', 'window', 'to-hall'],
    exits: ['hall'],
  },
  pump: {
    name: 'Pump Nook',
    hotspots: ['pump', 'oil-spot', 'pipes', 'gauge', 'to-hall'],
    exits: ['hall'],
  },
  terrace: {
    name: 'Roof Terrace',
    hotspots: ['winch', 'lantern', 'telescope', 'rail', 'to-hall'],
    exits: ['hall'],
  },
};

const START_ROOM = 'hall';

// Satchel items, by the id world.js gives them. `origin` says how Wren gets
// the item; two ids are transformed states of other items (a filled can, an
// oiled crank) rather than things picked up off the floor.
interface ItemModel {
  name: string;
  origin: string;
}

const ITEMS: Readonly<Record<string, ItemModel>> = {
  wrench: { name: 'Brass wrench', origin: 'picked up at the Hall workbench' },
  crank: { name: 'Crank handle', origin: 'picked up in the Hall bench drawer' },
  crankOiled: { name: 'Oiled crank', origin: 'the crank after the oil can is used on it' },
  can: { name: 'Watering can', origin: 'picked up in the Potting Shed' },
  canFull: { name: 'Full watering can', origin: 'the can after it is filled at the running fountain' },
  wheel: { name: 'Valve wheel', origin: 'found behind the compost sacks in the Potting Shed' },
  oil: { name: 'Oil can', origin: 'picked up on the Pump Nook shelf' },
  matches: { name: 'Matches', origin: 'given by Bram once the orchid has been watered' },
};

// Puzzle flags, exactly the fifteen freshState() declares. The last five
// are the goal ladder the page shows the player; `won` ends the evening.
const FLAGS: readonly string[] = [
  'tookWrench',
  'tookCrank',
  'tookCan',
  'searchedSacks',
  'tookOil',
  'wheelFitted',
  'wheelTight',
  'pumpOn',
  'orchidWatered',
  'crankOiled',
  'ventOpen',
  'lanternLit',
  'bramGaveMatches',
  'metBram',
  'won',
];

const GOAL_FLAGS: readonly string[] = ['pumpOn', 'orchidWatered', 'ventOpen', 'lanternLit', 'won'];

// The one two-item combination in the satchel: oil on the rusty crank.
const COMBINATION = { pair: 'crank+oil', consumes: 'oil', from: 'crank', to: 'crankOiled', flag: 'crankOiled' } as const;

// ---------------------------------------------------------------------------
// 3. The puzzle chain: eight beats, fifteen moves
// ---------------------------------------------------------------------------
//
// The evening has eight beats a player would name — fetch the tools, mend
// the pump, fill the can, water the orchid, earn the matches, oil the
// crank, open the vent, light the lantern — and the bloom that follows.
// Each beat breaks into moves with hard prerequisites: the wheel must be
// fitted before it can be tightened, tightened before the pump will run,
// the pump must run before the fountain gives water, the orchid must be
// watered before Bram parts with his matches, and the vent must stand open
// before the lantern may be lit. The solver proves every prerequisite is
// produced by an earlier move and that no move strands the player.

interface Move {
  id: string;
  beat: string;
  /** Room the move happens in; null for a satchel combination, done anywhere. */
  room: string | null;
  /** Hotspot clicked; null for a satchel combination. */
  hotspot: string | null;
  /** Item used on the hotspot, when the move is an item use. */
  usesItem?: string;
  requiresItems: readonly string[];
  requiresFlags: readonly string[];
  consumesItems: readonly string[];
  /** [from, to] when the move swaps one satchel item for another in place. */
  replacesItem?: readonly [string, string];
  producesItems: readonly string[];
  setsFlags: readonly string[];
  /** What the player sees, in one line. */
  note: string;
}

const MOVES: readonly Move[] = [
  {
    id: 'take-wrench', beat: 'fetch the tools', room: 'hall', hotspot: 'bench',
    requiresItems: [], requiresFlags: [], consumesItems: [],
    producesItems: ['wrench'], setsFlags: ['tookWrench'],
    note: 'the brass wrench comes off the workbench',
  },
  {
    id: 'take-crank', beat: 'fetch the tools', room: 'hall', hotspot: 'drawer',
    requiresItems: [], requiresFlags: [], consumesItems: [],
    producesItems: ['crank'], setsFlags: ['tookCrank'],
    note: 'the rusty vent crank comes out of the bench drawer',
  },
  {
    id: 'meet-bram', beat: 'fetch the tools', room: 'hall', hotspot: 'bram',
    requiresItems: [], requiresFlags: [], consumesItems: [],
    producesItems: [], setsFlags: ['metBram'],
    note: 'Bram explains the evening: water, moonlight, moths',
  },
  {
    id: 'find-wheel', beat: 'fetch the tools', room: 'shed', hotspot: 'sacks',
    requiresItems: [], requiresFlags: [], consumesItems: [],
    producesItems: ['wheel'], setsFlags: ['searchedSacks'],
    note: 'the pump valve wheel hides behind the compost sacks',
  },
  {
    id: 'take-can', beat: 'fetch the tools', room: 'shed', hotspot: 'can-spot',
    requiresItems: [], requiresFlags: [], consumesItems: [],
    producesItems: ['can'], setsFlags: ['tookCan'],
    note: 'the empty watering can comes off its hook',
  },
  {
    id: 'take-oil', beat: 'fetch the tools', room: 'pump', hotspot: 'oil-spot',
    requiresItems: [], requiresFlags: [], consumesItems: [],
    producesItems: ['oil'], setsFlags: ['tookOil'],
    note: 'the oil can comes off the pump-room shelf',
  },
  {
    id: 'fit-wheel', beat: 'mend the pump', room: 'pump', hotspot: 'pump', usesItem: 'wheel',
    requiresItems: ['wheel'], requiresFlags: [], consumesItems: ['wheel'],
    producesItems: [], setsFlags: ['wheelFitted'],
    note: 'the wheel slides onto the bare shaft and wobbles',
  },
  {
    id: 'tighten-wheel', beat: 'mend the pump', room: 'pump', hotspot: 'pump', usesItem: 'wrench',
    requiresItems: ['wrench'], requiresFlags: ['wheelFitted'], consumesItems: [],
    producesItems: [], setsFlags: ['wheelTight'],
    note: 'bolt by bolt, the wrench makes the wheel snug',
  },
  {
    id: 'switch-pump-on', beat: 'mend the pump', room: 'pump', hotspot: 'pump',
    requiresItems: [], requiresFlags: ['wheelTight'], consumesItems: [],
    producesItems: [], setsFlags: ['pumpOn'],
    note: 'the pump hums and the Hall fountain runs again',
  },
  {
    id: 'fill-can', beat: 'fill the can', room: 'hall', hotspot: 'fountain', usesItem: 'can',
    requiresItems: ['can'], requiresFlags: ['pumpOn'], consumesItems: [],
    replacesItem: ['can', 'canFull'], producesItems: [], setsFlags: [],
    note: 'the can fills at the fountain, to the brim',
  },
  {
    id: 'water-orchid', beat: 'water the orchid', room: 'hall', hotspot: 'orchid', usesItem: 'canFull',
    requiresItems: ['canFull'], requiresFlags: [], consumesItems: [],
    replacesItem: ['canFull', 'can'], producesItems: [], setsFlags: ['orchidWatered'],
    note: 'the orchid drinks and the soil darkens',
  },
  {
    id: 'earn-matches', beat: 'earn the matches', room: 'hall', hotspot: 'bram',
    requiresItems: [], requiresFlags: ['metBram', 'orchidWatered'], consumesItems: [],
    producesItems: ['matches'], setsFlags: ['bramGaveMatches'],
    note: 'Bram, who remembers the watering, hands over his matches',
  },
  {
    id: 'oil-crank', beat: 'oil the crank', room: null, hotspot: null,
    requiresItems: ['crank', 'oil'], requiresFlags: [], consumesItems: ['oil'],
    replacesItem: ['crank', 'crankOiled'], producesItems: [], setsFlags: ['crankOiled'],
    note: 'oil on the rusty teeth and the crank turns sweetly',
  },
  {
    id: 'open-vent', beat: 'open the vent', room: 'terrace', hotspot: 'winch', usesItem: 'crankOiled',
    requiresItems: ['crankOiled'], requiresFlags: [], consumesItems: ['crankOiled'],
    producesItems: [], setsFlags: ['ventOpen'],
    note: 'the winch sighs the roof vent open to the moon',
  },
  {
    id: 'light-lantern', beat: 'light the lantern', room: 'terrace', hotspot: 'lantern', usesItem: 'matches',
    requiresItems: ['matches'], requiresFlags: ['ventOpen'], consumesItems: ['matches'],
    producesItems: [], setsFlags: ['lanternLit', 'won'],
    note: 'the lantern calls the moths down and the orchid blooms',
  },
];

const BEATS: readonly string[] = [
  'fetch the tools',
  'mend the pump',
  'fill the can',
  'water the orchid',
  'earn the matches',
  'oil the crank',
  'open the vent',
  'light the lantern',
];

// Ordering gates the game code itself must enforce, as literal snippets of
// puzzles.js and dialogue.js. The model above assumes these refusals; if a
// snippet disappears, the game no longer plays the chain the solver proved
// (a lantern lit before the vent opens would strand the moths at the glass).
const CODE_GATES: readonly { file: string; snippet: string; meaning: string }[] = [
  { file: 'src/puzzles.js', snippet: 'if (!f.wheelFitted) return nope("Nothing to tighten', meaning: 'the wrench is refused until the wheel is fitted' },
  { file: 'src/puzzles.js', snippet: 'if (!f.pumpOn) return nope("The fountain is dry as bone.', meaning: 'the can cannot fill until the pump runs' },
  { file: 'src/puzzles.js', snippet: 'if (!f.ventOpen) return nope("Not yet', meaning: 'the lantern cannot light until the vent is open' },
  { file: 'src/puzzles.js', snippet: 'pair === "crank+oil"', meaning: 'oil and crank are the one satchel combination' },
  { file: 'src/puzzles.js', snippet: 'case "crank->winch":', meaning: 'the rusty crank is refused at the winch' },
  { file: 'src/puzzles.js', snippet: 'setTimeout(() => winGame(hooks), 1600)', meaning: 'lighting the lantern ends in the win screen' },
  { file: 'src/dialogue.js', snippet: 'f.orchidWatered && !f.bramGaveMatches', meaning: 'Bram gives matches only after the watering, once' },
  { file: 'src/dialogue.js', snippet: 'if (!f.metBram)', meaning: 'Bram introduces the evening before he helps' },
];

// The four screenshots, in dossier order: the first by name is the cover.
// Each is a real browser render of the game at 1280x849.
const SCREENSHOTS: readonly { name: string; shows: string }[] = [
  { name: '1-cover.jpg', shows: 'the Hall at dusk: Wren, Bram, the orchid and a two-item satchel' },
  { name: '2-pump.jpg', shows: 'the Pump Nook with the wheel fitted and Wren mid-repair' },
  { name: '3-terrace.jpg', shows: 'the Roof Terrace with the vent open and the lantern lit' },
  { name: '4-bloom.jpg', shows: 'the Moon Orchid in bloom under the moths' },
];

const SCREENSHOT_WIDTH = 1280;
const SCREENSHOT_HEIGHT = 849;

// Wrong tries with a written refusal of their own. A complete point-and-
// click game answers the plausible mistakes, not only the right moves:
// watering with an empty can, forcing the rusty crank, oiling the winch
// instead of the crank, and the three things Wren refuses to do to the
// orchid. Each pair must keep its case in puzzles.js; every other pairing
// falls through to the default refusal, and every other satchel pairing to
// the combination refusal — both checked below, so no click is silent.
const WRONG_TRIES: readonly { item: string; hotspot: string; lesson: string }[] = [
  { item: 'can', hotspot: 'orchid', lesson: 'an empty can waters nothing; the fountain, once the pump runs' },
  { item: 'crank', hotspot: 'winch', lesson: 'the rusty crank screeches; oil the crank first' },
  { item: 'oil', hotspot: 'winch', lesson: 'oil alone turns nothing; the crank does the turning' },
  { item: 'wrench', hotspot: 'winch', lesson: 'the winch wants its crank handle, not a wrench' },
  { item: 'wheel', hotspot: 'orchid', lesson: 'the orchid is not a pump shaft' },
  { item: 'wrench', hotspot: 'orchid', lesson: 'the orchid does not need tightening' },
  { item: 'matches', hotspot: 'orchid', lesson: 'the orchid survived a storm; she does not need fire' },
];

// Hint coverage: dialogue.js hintLine must speak to every stage of the
// goal ladder, naming the next job in the game's own words. A stage with
// no hint is a stage where a stuck player has nowhere to turn.
const HINT_STAGES: readonly { stage: string; snippet: string }[] = [
  { stage: 'pump wheel missing', snippet: "The pump's wheel is missing." },
  { stage: 'wheel unfitted', snippet: 'Fit the valve wheel onto the pump shaft' },
  { stage: 'wheel loose', snippet: 'The wheel wobbles loose.' },
  { stage: 'pump ready', snippet: 'Everything is mended — switch the pump on.' },
  { stage: 'can missing', snippet: 'Fetch the watering can from the Potting Shed.' },
  { stage: 'can empty', snippet: 'Fill the can at the fountain' },
  { stage: 'crank missing', snippet: 'The roof vent needs its crank handle.' },
  { stage: 'crank rusty', snippet: 'That crank is rusty. Oil it' },
  { stage: 'matches missing', snippet: 'Ask Bram in the Hall.' },
  { stage: 'lantern ready', snippet: 'Light the terrace lantern with the matches.' },
];

// Presentation coverage: the painted scenes, the synthesized sound and the
// keyboard path, each pinned to the code that provides it. The screenshots
// claim a painted scene with a character, usable hotspots, a dialogue line
// and a two-object satchel; these checks keep that claim honest.
const PRESENTATION_CHECKS: readonly { file: string; snippet: string; meaning: string }[] = [
  { file: 'src/render.js', snippet: 'function hallScene()', meaning: 'the Hall is painted' },
  { file: 'src/render.js', snippet: 'function shedScene()', meaning: 'the Potting Shed is painted' },
  { file: 'src/render.js', snippet: 'function pumpScene()', meaning: 'the Pump Nook is painted' },
  { file: 'src/render.js', snippet: 'function terraceScene()', meaning: 'the Roof Terrace is painted' },
  { file: 'src/render.js', snippet: 'export function itemIcon(itemId)', meaning: 'satchel items have icons' },
  { file: 'src/render.js', snippet: 'export function portraitSVG(who)', meaning: 'speakers have portraits' },
  { file: 'src/render.js', snippet: 'export function winArtSVG()', meaning: 'the bloom has win art' },
  { file: 'src/character.js', snippet: 'wrenSVG', meaning: 'Wren is drawn and walks the scene' },
  { file: 'src/audio.js', snippet: 'window.AudioContext', meaning: 'sound is synthesized locally, no audio files' },
  { file: 'src/audio.js', snippet: 'createOscillator', meaning: 'tones come from oscillators, not samples' },
  { file: 'src/input.js', snippet: '"ArrowRight"', meaning: 'arrow keys move focus' },
  { file: 'src/input.js', snippet: '"Escape"', meaning: 'Esc lets go of the selected item' },
  { file: 'src/input.js', snippet: 'pickSlot', meaning: 'number keys pick satchel items' },
  { file: 'src/main.js', snippet: 'function applyShotMode(shot)', meaning: 'screenshot poses come from the game code itself' },
  { file: 'src/main.js', snippet: 'shot === "cover"', meaning: 'the cover pose stages Wren, Bram and two satchel items' },
  { file: 'src/main.js', snippet: 'shot === "win"', meaning: 'the bloom pose stages the won state' },
];

// ---------------------------------------------------------------------------
// 4. Small tools: problems, hashes, trees, text extraction
// ---------------------------------------------------------------------------

/** Collects every problem a stage finds, so one run reports them all. */
class Problems {
  readonly list: string[] = [];

  add(message: string): void {
    this.list.push(message);
  }

  get ok(): boolean {
    return this.list.length === 0;
  }

  /** Throws a summary error when anything was recorded. */
  throwIfAny(stage: string): void {
    if (this.ok) return;
    const lines = this.list.map((p) => `  - ${p}`).join('\n');
    throw new Error(`${stage} failed with ${this.list.length} problem(s):\n${lines}`);
  }
}

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const sorted = (values: Iterable<string>): string[] => [...values].sort(byCodeUnit);
const sha256Hex = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');
const fmt = (n: number): string => n.toLocaleString('en-US');

/** Set difference in both directions, for "expected vs found" reports. */
function setDiff(expected: Iterable<string>, found: Iterable<string>): { missing: string[]; extra: string[] } {
  const e = new Set(expected);
  const f = new Set(found);
  return {
    missing: sorted([...e].filter((v) => !f.has(v))),
    extra: sorted([...f].filter((v) => !e.has(v))),
  };
}

function expectSet(problems: Problems, what: string, expected: Iterable<string>, found: Iterable<string>): void {
  const { missing, extra } = setDiff(expected, found);
  if (missing.length > 0) problems.add(`${what}: missing ${missing.join(', ')}`);
  if (extra.length > 0) problems.add(`${what}: unexpected ${extra.join(', ')}`);
}

interface FileEntry {
  /** POSIX path relative to the walked root. */
  path: string;
  bytes: number;
  sha256: string;
}

/**
 * Walks a directory into sorted file entries with content hashes. Symbolic
 * links and special files are problems, not entries: the entry ships plain
 * files only, and a link could point outside the tree it claims to be in.
 */
function walkFiles(root: string, problems: Problems, label: string): FileEntry[] {
  const entries: FileEntry[] = [];
  const stack: string[] = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    let names: string[];
    try {
      names = readdirSync(rel === '' ? root : join(root, rel)).sort(byCodeUnit);
    } catch {
      problems.add(`${label}: cannot read directory ${rel === '' ? label : `${label}/${rel}`}`);
      continue;
    }
    for (const name of names) {
      const path = rel === '' ? name : `${rel}/${name}`;
      const st = lstatSync(join(root, path));
      if (st.isDirectory()) {
        stack.push(path);
      } else if (st.isFile()) {
        const bytes = new Uint8Array(readFileSync(join(root, path)));
        entries.push({ path, bytes: bytes.length, sha256: sha256Hex(bytes) });
      } else {
        problems.add(`${label}/${path}: a symbolic link or special file (plain files only)`);
      }
    }
  }
  return entries.sort((a, b) => byCodeUnit(a.path, b.path));
}

function readGameText(rel: string, problems: Problems): string {
  try {
    return readFileSync(join(GAME_DIR, rel), 'utf8');
  } catch {
    problems.add(`game/${rel}: cannot be read as text`);
    return '';
  }
}

/** All capture-group-1 matches of a global pattern, in source order. */
function captures(text: string, pattern: RegExp): string[] {
  return [...text.matchAll(pattern)].map((m) => m[1]!);
}

/** The slice of `text` between two markers; empty (and a problem) if absent. */
function section(text: string, from: string, to: string, what: string, problems: Problems): string {
  const start = text.indexOf(from);
  const end = text.indexOf(to, start + from.length);
  if (start < 0 || end < 0) {
    problems.add(`${what}: cannot find the section between "${from}" and "${to}"`);
    return '';
  }
  return text.slice(start, end);
}

/** JPEG frame dimensions from the first start-of-frame segment, or null. */
function jpegDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < bytes.length) {
    if (bytes[i] !== 0xff) {
      i++;
      continue;
    }
    const marker = bytes[i + 1]!;
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      const height = (bytes[i + 5]! << 8) | bytes[i + 6]!;
      const width = (bytes[i + 7]! << 8) | bytes[i + 8]!;
      return { width, height };
    }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2;
      continue;
    }
    const length = (bytes[i + 2]! << 8) | bytes[i + 3]!;
    if (length < 2) return null;
    i += 2 + length;
  }
  return null;
}

// ---------------------------------------------------------------------------
// 5. Cross-checks: the game files against the world model
// ---------------------------------------------------------------------------

/**
 * The file inventory: game/ holds exactly the expected files, within the
 * scorer's caps, as readGameTree (the dossier's own walk) measures them.
 */
function checkInventory(problems: Problems): FileEntry[] {
  const entries = walkFiles(GAME_DIR, problems, 'game');
  expectSet(problems, 'game/ files', EXPECTED_GAME_FILES, entries.map((e) => e.path));
  try {
    const tree = readGameTree(GAME_DIR, CAPS);
    if (tree.count > CAPS.game_max_files!) {
      problems.add(`game/: ${fmt(tree.count)} entries over the ${fmt(CAPS.game_max_files!)} allowed`);
    }
    if (tree.totalBytes > CAPS.game_max_bytes!) {
      problems.add(`game/: ${fmt(tree.totalBytes)} bytes over the ${fmt(CAPS.game_max_bytes!)} allowed`);
    }
    for (const f of tree.files) {
      if (Buffer.byteLength(f.path, 'utf8') > CAPS.game_path_max_bytes!) {
        problems.add(`game/${f.path}: path over ${fmt(CAPS.game_path_max_bytes!)} bytes`);
      }
    }
  } catch (err) {
    problems.add(`game/: readGameTree refuses the tree (${(err as Error).message})`);
  }
  return entries;
}

/**
 * The page and its references: index.html carries every element main.js
 * looks up, every file it names exists inside game/, and nothing it names
 * leaves the tree. The same rule is then applied to the stylesheet's url()
 * references and to every module's static imports, and the whole source is
 * scanned for network calls — the game plays offline or it does not ship.
 */
function checkReferences(problems: Problems, entries: FileEntry[]): void {
  const present = new Set(entries.map((e) => e.path));
  const html = readGameText('index.html', problems);

  if (!html.includes(`<title>${GAME_TITLE}`)) {
    problems.add(`game/index.html: title does not name ${GAME_TITLE}`);
  }
  for (const id of REQUIRED_ELEMENT_IDS) {
    if (!html.includes(`id="${id}"`)) problems.add(`game/index.html: missing element id "${id}"`);
  }

  const facts = htmlFacts(html);
  const pageRefs: { kind: string; ref: string }[] = [
    ...facts.links.map((l) => ({ kind: 'link', ref: l.href })),
    ...facts.scripts.filter((s) => s.src !== null).map((s) => ({ kind: 'script', ref: s.src! })),
    ...facts.resources.map((r) => ({ kind: r.tag, ref: r.src })),
  ];
  for (const { kind, ref } of pageRefs) {
    if (!isRelativeRef(ref)) {
      problems.add(`game/index.html: ${kind} reference "${ref}" is not relative (the game loads nothing from outside game/)`);
      continue;
    }
    const target = resolveGamePath(ref, 'index.html');
    if (target === null) problems.add(`game/index.html: ${kind} reference "${ref}" climbs out of game/`);
    else if (!present.has(target)) problems.add(`game/index.html: ${kind} reference "${ref}" names game/${target}, which does not exist`);
  }

  const importMap = importMapOf(facts);
  if (importMap.error !== null) problems.add(`game/index.html: import map cannot be used (${importMap.error})`);
  if (importMap.map !== null) {
    for (const [specifier, value] of Object.entries(importMap.map.imports)) {
      if (value === null) continue;
      if (!isRelativeRef(value)) {
        problems.add(`game/index.html: import map sends "${specifier}" outside game/ ("${value}")`);
        continue;
      }
      const target = resolveGamePath(value, 'index.html');
      if (target === null || !present.has(target)) {
        problems.add(`game/index.html: import map sends "${specifier}" to "${value}", which is not a game file`);
      }
    }
  }

  // The entry module the page loads must be the one the model expects, and
  // its direct imports must be the eight sibling modules.
  const moduleScripts = facts.scripts.filter((s) => s.type === 'module' && s.src !== null);
  if (moduleScripts.length !== 1) {
    problems.add(`game/index.html: expected exactly one module script, found ${moduleScripts.length}`);
  } else {
    const entry = resolveGamePath(moduleScripts[0]!.src!, 'index.html');
    if (entry !== ENTRY_MODULE) problems.add(`game/index.html: module script loads ${entry ?? moduleScripts[0]!.src}, expected ${ENTRY_MODULE}`);
  }

  // Every module's static imports: relative, inside game/, and present.
  const modulePaths = entries.map((e) => e.path).filter((p) => p.endsWith('.js'));
  const importGraph = new Map<string, string[]>();
  for (const path of modulePaths) {
    const text = readGameText(path, problems);
    const targets: string[] = [];
    for (const specifier of sourceImports(text)) {
      if (!isRelativeSpecifier(specifier)) {
        problems.add(`game/${path}: bare import "${specifier}" (modules import siblings by relative path only)`);
        continue;
      }
      const target = resolveGamePath(specifier, path);
      if (target === null) problems.add(`game/${path}: import "${specifier}" climbs out of game/`);
      else if (!present.has(target)) problems.add(`game/${path}: import "${specifier}" names game/${target}, which does not exist`);
      else targets.push(target);
    }
    importGraph.set(path, targets);
  }
  expectSet(problems, `game/${ENTRY_MODULE} direct imports`, DIRECT_IMPORTS, importGraph.get(ENTRY_MODULE) ?? []);

  // Every module must be reachable from the entry module: a module nothing
  // imports is dead weight the dossier would still have to carry.
  const reached = new Set<string>([ENTRY_MODULE]);
  const queue = [ENTRY_MODULE];
  while (queue.length > 0) {
    const at = queue.shift()!;
    for (const next of importGraph.get(at) ?? []) {
      if (!reached.has(next)) {
        reached.add(next);
        queue.push(next);
      }
    }
  }
  expectSet(problems, 'modules reachable from the entry module', modulePaths, reached);

  // The stylesheet: url() may name an SVG fragment (#...) or a sibling file.
  const css = readGameText('style.css', problems);
  for (const ref of captures(css, /url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
    if (ref.startsWith('#')) continue;
    if (!isRelativeRef(ref)) {
      problems.add(`game/style.css: url(${ref}) is not relative`);
      continue;
    }
    const target = resolveGamePath(ref, 'style.css');
    if (target === null || !present.has(target)) {
      problems.add(`game/style.css: url(${ref}) does not name an existing game file`);
    }
  }

  // No network, anywhere: no absolute URLs, no fetch/XHR/socket calls. SVG
  // paint references (url(#brass)) are fragments, not requests, and pass.
  const networkTokens = ['http://', 'https://', 'fetch(', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'sendBeacon'];
  for (const entry of entries) {
    const text = readGameText(entry.path, problems);
    for (const token of networkTokens) {
      if (text.includes(token)) problems.add(`game/${entry.path}: contains "${token}" (the game makes no network requests)`);
    }
  }
}

/**
 * The world data against the model: items, rooms, hotspots, exits and goal
 * flags in world.js; the fifteen flags in state.js; and every item, flag
 * and hotspot the puzzle and dialogue code touches must exist in the model.
 */
function checkWorldData(problems: Problems): void {
  const world = readGameText('src/world.js', problems);
  const itemsBlock = section(world, 'export const ITEMS', 'export const ROOMS', 'game/src/world.js ITEMS', problems);
  expectSet(problems, 'world.js ITEMS', Object.keys(ITEMS), captures(itemsBlock, /(\w+):\s*\{\s*name:\s*"/g));
  for (const [id, item] of Object.entries(ITEMS)) {
    if (!itemsBlock.includes(`name: "${item.name}"`)) {
      problems.add(`world.js ITEMS.${id}: display name is not "${item.name}"`);
    }
  }

  const roomsBlock = section(world, 'export const ROOMS', 'export const GOALS', 'game/src/world.js ROOMS', problems);
  expectSet(problems, 'world.js ROOMS', Object.keys(ROOMS), captures(roomsBlock, /^\s{2}(\w+):\s*\{$/gm));
  expectSet(
    problems,
    'world.js room display names',
    Object.values(ROOMS).map((r) => r.name),
    captures(roomsBlock, /name:\s*"([^"]+)"/g),
  );
  const modelHotspots = Object.values(ROOMS).flatMap((r) => [...r.hotspots]);
  expectSet(problems, 'world.js hotspot ids', modelHotspots, captures(roomsBlock, /id:\s*"([^"]+)"/g));
  const modelExits = Object.values(ROOMS).flatMap((r) => [...r.exits]);
  expectSet(problems, 'world.js travel targets', modelExits, captures(roomsBlock, /travel:\s*"([^"]+)"/g));
  for (const target of captures(roomsBlock, /travel:\s*"([^"]+)"/g)) {
    if (!(target in ROOMS)) problems.add(`world.js: a hotspot travels to unknown room "${target}"`);
  }
  // Hotspot coordinates stay on the painted scene (percentages of it).
  for (const m of roomsBlock.matchAll(/x:\s*(\d+),\s*y:\s*(\d+),\s*walkX:\s*(\d+)/g)) {
    const [x, y, walkX] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (x < 0 || x > 100 || y < 0 || y > 100 || walkX < 0 || walkX > 100) {
      problems.add(`world.js: hotspot at x=${x} y=${y} walkX=${walkX} is off the scene`);
    }
  }

  const goalsBlock = world.slice(world.indexOf('export const GOALS'));
  const goalFlags = captures(goalsBlock, /flag:\s*"(\w+)"/g);
  if (goalFlags.join(',') !== GOAL_FLAGS.join(',')) {
    problems.add(`world.js GOALS ladder is [${goalFlags.join(', ')}], expected [${GOAL_FLAGS.join(', ')}]`);
  }

  const state = readGameText('src/state.js', problems);
  const flagsBlock = section(state, 'flags: {', '},', 'game/src/state.js flags', problems);
  expectSet(problems, 'state.js flags', FLAGS, captures(flagsBlock, /(\w+):\s*false/g));
  if (!state.includes(`room: "${START_ROOM}"`)) {
    problems.add(`state.js: a fresh game does not start in "${START_ROOM}"`);
  }

  // Everything puzzles.js and dialogue.js touch must exist in the model.
  const puzzles = readGameText('src/puzzles.js', problems);
  const dialogue = readGameText('src/dialogue.js', problems);
  const knownHotspots = new Set(modelHotspots);
  const knownItems = new Set(Object.keys(ITEMS));
  const knownFlags = new Set(FLAGS);

  for (const m of puzzles.matchAll(/case\s+"(\w+)->([\w-]+)":/g)) {
    if (!knownItems.has(m[1]!)) problems.add(`puzzles.js: item use names unknown item "${m[1]}"`);
    if (!knownHotspots.has(m[2]!)) problems.add(`puzzles.js: item use names unknown hotspot "${m[2]}"`);
  }
  const handlerBlock = puzzles.slice(puzzles.indexOf('export function handleHotspot'));
  for (const id of captures(handlerBlock, /case\s+"([\w-]+)":/g)) {
    if (!knownHotspots.has(id)) problems.add(`puzzles.js: hotspot handler names unknown hotspot "${id}"`);
  }
  for (const [label, text] of [['puzzles.js', puzzles], ['dialogue.js', dialogue]] as const) {
    for (const id of captures(text, /(?:give|take|has)\("(\w+)"\)/g)) {
      if (!knownItems.has(id)) problems.add(`${label}: names unknown item "${id}"`);
    }
    for (const m of text.matchAll(/replaceItem\("(\w+)",\s*"(\w+)"\)/g)) {
      if (!knownItems.has(m[1]!) || !knownItems.has(m[2]!)) {
        problems.add(`${label}: replaceItem("${m[1]}", "${m[2]}") names an unknown item`);
      }
    }
    for (const flag of captures(text, /(?:\bf|state\.flags)\.(\w+)\s*=\s*true/g)) {
      if (!knownFlags.has(flag)) problems.add(`${label}: sets unknown flag "${flag}"`);
    }
    for (const flag of captures(text, /\bf\.(\w+)/g)) {
      if (!knownFlags.has(flag)) problems.add(`${label}: reads unknown flag "${flag}"`);
    }
  }

  // Every move in the chain must be playable in the code: its item use (or
  // hotspot click, or the combination) has a case waiting for it.
  for (const move of MOVES) {
    if (move.usesItem !== undefined) {
      const key = `case "${move.usesItem}->${move.hotspot}":`;
      if (!puzzles.includes(key)) problems.add(`puzzles.js: move "${move.id}" needs ${key}, which is absent`);
    } else if (move.hotspot !== null) {
      if (!handlerBlock.includes(`case "${move.hotspot}":`)) {
        problems.add(`puzzles.js: move "${move.id}" clicks "${move.hotspot}", which has no handler`);
      }
    }
  }
  if (!puzzles.includes(`pair === "${COMBINATION.pair}"`)) {
    problems.add(`puzzles.js: the ${COMBINATION.pair} combination is absent`);
  }

  for (const gate of CODE_GATES) {
    const text = gate.file === 'src/puzzles.js' ? puzzles : dialogue;
    if (!text.includes(gate.snippet)) {
      problems.add(`${gate.file}: ordering gate missing — ${gate.meaning} (looked for: ${gate.snippet})`);
    }
  }
}

/**
 * Completeness beyond the winning path: the wrong tries a player will
 * plausibly attempt, a hint for every stage, and the presentation layer
 * (painted rooms, synthesized sound, keyboard play) the screenshots show.
 * Returns the counts the report quotes, measured from the code.
 */
function checkCompleteness(problems: Problems): { wrongTries: number; hintStages: number; presentation: number } {
  const puzzles = readGameText('src/puzzles.js', problems);
  const dialogue = readGameText('src/dialogue.js', problems);

  for (const wrong of WRONG_TRIES) {
    if (!puzzles.includes(`case "${wrong.item}->${wrong.hotspot}":`)) {
      problems.add(`puzzles.js: wrong try ${wrong.item}->${wrong.hotspot} lost its refusal (${wrong.lesson})`);
    }
  }
  // The fall-throughs: an unlisted item use and an unlisted combination
  // must still answer, in words, rather than doing nothing.
  if (!puzzles.includes('default:\n      return nope(')) {
    problems.add('puzzles.js: unlisted item uses no longer fall through to a spoken refusal');
  }
  if (!puzzles.includes('have nothing to say to each other')) {
    problems.add('puzzles.js: unlisted satchel combinations no longer answer');
  }
  if (!puzzles.includes('return say("wren", "Nothing to do there.");')) {
    problems.add('puzzles.js: an unhandled hotspot click would be silent');
  }
  // Refusals must be spoken lines, so the dialogue box always reacts.
  const refusalLines = captures(puzzles, /nope\("([^"]+)"/g).length;
  if (refusalLines < 10) {
    problems.add(`puzzles.js: only ${refusalLines} written refusal lines (expected at least 10)`);
  }

  for (const hint of HINT_STAGES) {
    if (!dialogue.includes(hint.snippet)) {
      problems.add(`dialogue.js: no hint for stage "${hint.stage}" (looked for: ${hint.snippet})`);
    }
  }
  // Bram's memory: he must react to the pump running and to the open vent,
  // not only hand over the matches.
  for (const [stage, snippet] of [
    ['pump running', "The fountain's singing again"],
    ['vent open', "Moonlight's pouring in."],
    ['wheel tight', 'Wheel\'s tight? Then throw the pump switch'],
    ['evening won', "she never bloomed like that"],
  ] as const) {
    if (!dialogue.includes(snippet)) {
      problems.add(`dialogue.js: Bram no longer remembers stage "${stage}" (looked for: ${snippet})`);
    }
  }

  const byFile = new Map<string, string>();
  for (const check of PRESENTATION_CHECKS) {
    let text = byFile.get(check.file);
    if (text === undefined) {
      text = readGameText(check.file, problems);
      byFile.set(check.file, text);
    }
    if (!text.includes(check.snippet)) {
      problems.add(`${check.file}: presentation missing — ${check.meaning} (looked for: ${check.snippet})`);
    }
  }
  // Every satchel item needs an icon case, or the strip renders a blank.
  const render = byFile.get('src/render.js') ?? readGameText('src/render.js', problems);
  for (const id of Object.keys(ITEMS)) {
    if (!render.includes(`${id}:`)) problems.add(`render.js: satchel item "${id}" has no icon`);
  }
  // No sampled audio or image files sneak in: scenes are SVG strings and
  // sound is oscillators, so game/ ships text only.
  for (const ext of ['.mp3', '.wav', '.ogg', '.png', '.jpg', '.gif', '.webp']) {
    if (render.includes(ext)) problems.add(`render.js: references a ${ext} asset (scenes are inline SVG)`);
  }

  return { wrongTries: WRONG_TRIES.length, hintStages: HINT_STAGES.length, presentation: PRESENTATION_CHECKS.length };
}

// ---------------------------------------------------------------------------
// 6. The solver: play the model from the opening state to the bloom
// ---------------------------------------------------------------------------

/** Rooms reachable from `from` by clicking travel hotspots (breadth-first). */
function reachableRooms(from: string): Set<string> {
  const seen = new Set<string>([from]);
  const queue = [from];
  while (queue.length > 0) {
    const at = queue.shift()!;
    for (const next of ROOMS[at]?.exits ?? []) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

interface SolveResult {
  trace: string[];
  finalInventory: string[];
  finalFlags: string[];
}

/**
 * Simulates MOVES in order against a satchel and a flag set, travelling
 * between rooms the way a player does. A move fails the proof when its
 * room cannot be reached, its hotspot is not in that room, an item or flag
 * it needs has not been produced yet, or it produces something twice. The
 * proof ends only when the goal ladder is fully lit and `won` is set.
 */
function solveChain(problems: Problems): SolveResult {
  const trace: string[] = [];

  // The glasshouse must be walkable: every room reachable from the Hall,
  // and the Hall reachable back from every room (no one-way doors).
  const fromStart = reachableRooms(START_ROOM);
  expectSet(problems, `rooms reachable from ${START_ROOM}`, Object.keys(ROOMS), fromStart);
  for (const room of Object.keys(ROOMS)) {
    if (!reachableRooms(room).has(START_ROOM)) {
      problems.add(`rooms: ${START_ROOM} cannot be reached back from ${room}`);
    }
  }

  // Every beat named in the chain is one of the eight, and all eight occur.
  expectSet(problems, 'puzzle beats', BEATS, new Set(MOVES.map((m) => m.beat)));

  const inventory = new Set<string>();
  const flags = new Set<string>();
  let room = START_ROOM;

  // Producer map first: a prerequisite nothing produces is a broken chain
  // even before simulation order is considered.
  const itemProducers = new Map<string, string>();
  const flagProducers = new Map<string, string>();
  for (const move of MOVES) {
    for (const item of move.producesItems) itemProducers.set(item, move.id);
    if (move.replacesItem !== undefined) itemProducers.set(move.replacesItem[1], move.id);
    for (const flag of move.setsFlags) flagProducers.set(flag, move.id);
  }
  for (const move of MOVES) {
    for (const item of move.requiresItems) {
      if (!itemProducers.has(item)) problems.add(`move "${move.id}": requires item "${item}", which no move produces`);
    }
    for (const flag of move.requiresFlags) {
      if (!flagProducers.has(flag)) problems.add(`move "${move.id}": requires flag "${flag}", which no move sets`);
    }
    for (const item of [...move.producesItems, ...(move.replacesItem ? [move.replacesItem[1]] : [])]) {
      if (!(item in ITEMS)) problems.add(`move "${move.id}": produces unknown item "${item}"`);
    }
    for (const flag of move.setsFlags) {
      if (!FLAGS.includes(flag)) problems.add(`move "${move.id}": sets unknown flag "${flag}"`);
    }
  }

  for (const move of MOVES) {
    if (move.room !== null) {
      if (!reachableRooms(room).has(move.room)) {
        problems.add(`move "${move.id}": room "${move.room}" is not reachable from "${room}"`);
        continue;
      }
      room = move.room;
      if (move.hotspot === null || !ROOMS[room]!.hotspots.includes(move.hotspot)) {
        problems.add(`move "${move.id}": hotspot "${move.hotspot}" is not in ${ROOMS[room]!.name}`);
        continue;
      }
    }
    let blocked = false;
    for (const item of move.requiresItems) {
      if (!inventory.has(item)) {
        problems.add(`move "${move.id}": needs "${item}" in the satchel (produced by "${itemProducers.get(item) ?? 'nothing'}")`);
        blocked = true;
      }
    }
    for (const flag of move.requiresFlags) {
      if (!flags.has(flag)) {
        problems.add(`move "${move.id}": needs flag "${flag}" first (set by "${flagProducers.get(flag) ?? 'nothing'}")`);
        blocked = true;
      }
    }
    if (blocked) continue;

    for (const item of move.consumesItems) inventory.delete(item);
    if (move.replacesItem !== undefined) {
      inventory.delete(move.replacesItem[0]);
      inventory.add(move.replacesItem[1]);
    }
    for (const item of move.producesItems) {
      if (inventory.has(item)) problems.add(`move "${move.id}": produces "${item}", which is already in the satchel`);
      inventory.add(item);
    }
    for (const flag of move.setsFlags) {
      if (flags.has(flag)) problems.add(`move "${move.id}": sets flag "${flag}", which is already set`);
      flags.add(flag);
    }
    const where = move.room === null ? 'satchel' : `${ROOMS[room]!.name} · ${move.hotspot}`;
    trace.push(`${move.id} (${where}): ${move.note}`);
  }

  for (const flag of GOAL_FLAGS) {
    if (!flags.has(flag)) problems.add(`solver: the chain ends without goal flag "${flag}" — the orchid never blooms`);
  }
  if (!flags.has('won')) problems.add('solver: the chain ends without "won"');

  return { trace, finalInventory: sorted(inventory), finalFlags: sorted(flags) };
}

// ---------------------------------------------------------------------------
// 7. Screenshots: four real renders, in cover order
// ---------------------------------------------------------------------------

function checkScreenshots(problems: Problems): FileEntry[] {
  const entries = walkFiles(SHOTS_DIR, problems, 'screenshots');
  const names = entries.map((e) => e.path);
  const expected = SCREENSHOTS.map((s) => s.name);
  if (names.join(',') !== expected.join(',')) {
    problems.add(`screenshots/: expected [${expected.join(', ')}] in cover order, found [${names.join(', ')}]`);
  }
  const maxBytes = CAPS.screenshots!.max_bytes;
  for (const entry of entries) {
    if (entry.bytes === 0) problems.add(`screenshots/${entry.path}: empty file`);
    if (entry.bytes > maxBytes) {
      problems.add(`screenshots/${entry.path}: ${fmt(entry.bytes)} bytes over the ${fmt(maxBytes)} allowed`);
    }
    const bytes = new Uint8Array(readFileSync(join(SHOTS_DIR, entry.path)));
    const dims = jpegDimensions(bytes);
    if (dims === null) {
      problems.add(`screenshots/${entry.path}: not a readable JPEG (no start-of-frame segment)`);
    } else if (dims.width !== SCREENSHOT_WIDTH || dims.height !== SCREENSHOT_HEIGHT) {
      problems.add(`screenshots/${entry.path}: renders at ${dims.width}x${dims.height}, expected ${SCREENSHOT_WIDTH}x${SCREENSHOT_HEIGHT}`);
    }
  }
  return entries;
}

// ---------------------------------------------------------------------------
// 8. Staging: copy into the output directory, hash for hash
// ---------------------------------------------------------------------------

/**
 * Clears the output directory's contents without removing the directory
 * itself. The grader bind-mounts /output; removing a mount point throws
 * EBUSY and the run fails, while removing its entries is always safe.
 */
function clearOutputContents(): void {
  mkdirSync(OUT_DIR, { recursive: true });
  const st = lstatSync(OUT_DIR);
  if (!st.isDirectory()) throw new Error(`output path ${OUT_DIR} exists and is not a directory`);
  for (const name of readdirSync(OUT_DIR)) {
    rmSync(join(OUT_DIR, name), { recursive: true, force: true });
  }
}

/** Refuses output locations that would copy the entry into itself. */
function guardOutputLocation(): void {
  const gameAbs = resolve(GAME_DIR);
  const shotsAbs = resolve(SHOTS_DIR);
  const inside = (child: string, parent: string): boolean => child === parent || child.startsWith(parent + sep);
  if (inside(OUT_DIR, gameAbs) || inside(OUT_DIR, shotsAbs)) {
    throw new Error(`output directory ${OUT_DIR} is inside the game it would copy`);
  }
  if (inside(gameAbs, OUT_DIR) || inside(shotsAbs, OUT_DIR)) {
    throw new Error(`output directory ${OUT_DIR} contains the game sources; clearing it would delete them`);
  }
}

function stageOutput(problems: Problems, gameEntries: FileEntry[], shotEntries: FileEntry[]): void {
  guardOutputLocation();
  clearOutputContents();
  cpSync(GAME_DIR, join(OUT_DIR, 'game'), { recursive: true });
  cpSync(SHOTS_DIR, join(OUT_DIR, 'screenshots'), { recursive: true });

  // The staged copy must be the source, byte for byte: same paths, same
  // hashes. A copy that silently dropped or altered a file fails here.
  const stagedGame = walkFiles(join(OUT_DIR, 'game'), problems, 'output game');
  const stagedShots = walkFiles(join(OUT_DIR, 'screenshots'), problems, 'output screenshots');
  const compare = (label: string, source: FileEntry[], staged: FileEntry[]): void => {
    const stagedByPath = new Map(staged.map((e) => [e.path, e]));
    expectSet(problems, `${label} staged paths`, source.map((e) => e.path), staged.map((e) => e.path));
    for (const entry of source) {
      const copy = stagedByPath.get(entry.path);
      if (copy !== undefined && copy.sha256 !== entry.sha256) {
        problems.add(`${label}/${entry.path}: staged copy hashes to ${copy.sha256}, source to ${entry.sha256}`);
      }
    }
  };
  compare('game', gameEntries, stagedGame);
  compare('screenshots', shotEntries, stagedShots);

  // The output entry budget, counted the platform's way (files and
  // directories alike): game/ itself, every entry under it as readGameTree
  // counts them (the src/ directory included), screenshots/ and its files,
  // and dossier.json. All of it must stay within the 1000-entry cap — which
  // is exactly why the bounty caps game/ at 993.
  let stagedTreeCount = stagedGame.length;
  try {
    stagedTreeCount = readGameTree(join(OUT_DIR, 'game'), CAPS).count;
  } catch (err) {
    problems.add(`output game/: readGameTree refuses the staged tree (${(err as Error).message})`);
  }
  const totalEntries = 1 + stagedTreeCount + 1 + stagedShots.length + 1;
  if (totalEntries > 1000) {
    problems.add(`output: ${fmt(totalEntries)} entries over the 1,000 the platform holds`);
  }
}

// ---------------------------------------------------------------------------
// 9. The dossier: build it, then read it back and rebuild it
// ---------------------------------------------------------------------------

interface DossierSummary {
  bytes: number;
  sha256: string;
  textBytes: number;
  sourceSections: number;
  cut: boolean;
}

function buildAndVerifyDossier(problems: Problems, shotEntries: FileEntry[]): DossierSummary {
  let bytes: Uint8Array;
  try {
    bytes = buildDossier(OUT_DIR, CAPS);
  } catch (err) {
    if (err instanceof DossierError) {
      problems.add(`dossier: buildDossier refuses this entry (${err.message})`);
      return { bytes: 0, sha256: '', textBytes: 0, sourceSections: 0, cut: false };
    }
    throw err;
  }
  writeFileSync(join(OUT_DIR, 'dossier.json'), bytes);

  // Read back exactly what was written and hold it to the contract: the
  // schema this bounty scores, cover first, image hashes matching the
  // staged screenshots, text within its cap, and a canonical re-encode
  // that reproduces the file byte for byte.
  const written = new Uint8Array(readFileSync(join(OUT_DIR, 'dossier.json')));
  if (sha256Hex(written) !== sha256Hex(bytes)) {
    problems.add('dossier: dossier.json on disk differs from the bytes buildDossier returned');
  }
  if (written.length > DOSSIER_MAX_BYTES) {
    problems.add(`dossier: ${fmt(written.length)} bytes over the ${fmt(DOSSIER_MAX_BYTES)} a dossier holds`);
  }

  let doc: { schema?: unknown; cover?: unknown; text?: unknown; images?: unknown };
  try {
    doc = JSON.parse(new TextDecoder('utf-8').decode(written)) as typeof doc;
  } catch {
    problems.add('dossier: dossier.json is not valid JSON');
    return { bytes: written.length, sha256: sha256Hex(written), textBytes: 0, sourceSections: 0, cut: false };
  }
  if (doc.schema !== DOSSIER_SCHEMA) problems.add(`dossier: schema is ${JSON.stringify(doc.schema)}, expected ${DOSSIER_SCHEMA}`);
  if (doc.cover !== 0) problems.add(`dossier: cover index is ${JSON.stringify(doc.cover)}, expected 0 (the first screenshot by name)`);

  const images = Array.isArray(doc.images) ? (doc.images as { name?: unknown; media_type?: unknown; sha256?: unknown }[]) : [];
  if (images.length !== shotEntries.length) {
    problems.add(`dossier: holds ${images.length} images for ${shotEntries.length} screenshots`);
  }
  const shotByName = new Map(shotEntries.map((e) => [e.path, e]));
  for (const image of images) {
    const shot = typeof image.name === 'string' ? shotByName.get(image.name) : undefined;
    if (shot === undefined) {
      problems.add(`dossier: image ${JSON.stringify(image.name)} matches no staged screenshot`);
      continue;
    }
    if (image.sha256 !== shot.sha256) problems.add(`dossier: image ${shot.path} hash does not match the staged file`);
    if (image.media_type !== 'image/jpeg') problems.add(`dossier: image ${shot.path} media type is ${JSON.stringify(image.media_type)}, expected image/jpeg`);
  }

  const text = typeof doc.text === 'string' ? doc.text : '';
  const textBytes = Buffer.byteLength(text, 'utf8');
  if (textBytes > CAPS.text_max_bytes) {
    problems.add(`dossier: text is ${fmt(textBytes)} bytes over the ${fmt(CAPS.text_max_bytes)} allowed`);
  }
  if (!text.includes('## Game')) problems.add('dossier: text has no "## Game" block');
  // The Game block's totals must describe the staged tree it was built
  // from: entry count (files and directories) and summed file bytes.
  const totals = /Totals: (\d+) files and directories \((\d+) bytes\)/.exec(text);
  if (totals === null) {
    problems.add('dossier: text has no Game-block totals line');
  } else {
    try {
      const tree = readGameTree(join(OUT_DIR, 'game'), CAPS);
      if (Number(totals[1]) !== tree.count || Number(totals[2]) !== tree.totalBytes) {
        problems.add(
          `dossier: Game block totals ${totals[1]} entries / ${totals[2]} bytes, staged tree measures ${tree.count} / ${tree.totalBytes}`,
        );
      }
    } catch (err) {
      problems.add(`dossier: staged tree cannot be re-measured (${(err as Error).message})`);
    }
  }
  const sourceSections = captures(text, /^### game\/(.+?) \(/gm).length;
  for (const path of EXPECTED_GAME_FILES) {
    if (!text.includes(`### game/${path} (`)) {
      problems.add(`dossier: text shows no section for game/${path} (the source was cut or dropped)`);
    }
  }

  // Determinism, proven rather than assumed: a second build over the same
  // staged tree must return identical bytes, and the canonical encoding of
  // the parsed document must reproduce the file.
  const rebuilt = buildDossier(OUT_DIR, CAPS);
  if (sha256Hex(rebuilt) !== sha256Hex(written)) {
    problems.add('dossier: rebuilding over the same tree gives different bytes');
  }
  if (canonicalJson(doc) !== new TextDecoder('utf-8').decode(written)) {
    problems.add('dossier: the file is not the canonical encoding of its document');
  }

  return {
    bytes: written.length,
    sha256: sha256Hex(written),
    textBytes,
    sourceSections,
    cut: text.includes('[Cut at '),
  };
}

// ---------------------------------------------------------------------------
// 10. The run
// ---------------------------------------------------------------------------

function main(): void {
  const report: string[] = [
    `${GAME_TITLE} — hand-in for ${COMPETITION_SLUG}`,
    `output: ${OUT_DIR}`,
  ];

  // Stage 1: prove the game on disk before anything is copied.
  const proof = new Problems();
  const gameEntries = checkInventory(proof);
  checkReferences(proof, gameEntries);
  checkWorldData(proof);
  const completeness = checkCompleteness(proof);
  const solved = solveChain(proof);
  const shotEntries = checkScreenshots(proof);
  proof.throwIfAny('game proof');

  const gameBytes = gameEntries.reduce((sum, e) => sum + e.bytes, 0);
  const hotspotCount = Object.values(ROOMS).reduce((sum, r) => sum + r.hotspots.length, 0);
  report.push(
    `game: ${gameEntries.length} files, ${fmt(gameBytes)} bytes; ` +
      `${Object.keys(ROOMS).length} rooms, ${hotspotCount} hotspots, ${Object.keys(ITEMS).length} satchel items, ${FLAGS.length} flags`,
    `chain: ${MOVES.length} moves across ${BEATS.length} beats solve to the bloom ` +
      `(final satchel: ${solved.finalInventory.join(', ') || 'empty'})`,
    `completeness: ${completeness.wrongTries} written wrong-try refusals, ` +
      `${completeness.hintStages} hint stages, ${completeness.presentation} presentation checks`,
    `screenshots: ${shotEntries.length} renders at ${SCREENSHOT_WIDTH}x${SCREENSHOT_HEIGHT}, cover ${SCREENSHOTS[0]!.name}`,
  );
  for (const line of solved.trace) report.push(`  ${line}`);

  // Stage 2: stage the entry and prove the copy.
  const staging = new Problems();
  stageOutput(staging, gameEntries, shotEntries);
  staging.throwIfAny('staging');
  report.push('staging: game/ and screenshots/ copied hash-for-hash; output contents cleared, directory kept');

  // Stage 3: the dossier, built and verified.
  const dossierProblems = new Problems();
  const dossier = buildAndVerifyDossier(dossierProblems, shotEntries);
  dossierProblems.throwIfAny('dossier');
  report.push(
    `dossier: ${fmt(dossier.bytes)} bytes, sha256 ${dossier.sha256}`,
    `dossier text: ${fmt(dossier.textBytes)} of ${fmt(CAPS.text_max_bytes)} bytes, ` +
      `${dossier.sourceSections} source sections, ${dossier.cut ? 'cut at the cap' : 'nothing cut'}`,
    'OK: entry staged and dossier verified',
  );

  console.log(report.join('\n'));
}

try {
  main();
} catch (err) {
  console.error(`main.ts: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
