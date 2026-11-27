// SOUTHLINE UI: the two leads' display names (Settings > Game > Characters).
//   names                  { male, female }, also game.names (the same object, updated in place)
//   nameText(str)          the string with whole-word "Nico" / "Mari" swapped for the chosen names
//   cleanName(v, fallback) the validated name: 1-16 letters, spaces, apostrophes, hyphens; empty -> fallback
//   installNames(game)     publishes game.names / game.nameText and starts the on-screen text watcher
//   setNames({ male, female })
// The story data, voice lookups, save files and asset keys keep the original names: only what is drawn on screen
// changes. Explicit hooks (story subtitles, the switch wheel, map labels) call nameText() and mark their element
// with data-nt; every other DOM text on screen goes through the watcher below, so the hundreds of mission strings
// stay as written.

export const DEFAULT_NAMES = Object.freeze({ male: 'Nico', female: 'Mari' });
export const NAME_MAX = 16;

export const names = { male: DEFAULT_NAMES.male, female: DEFAULT_NAMES.female };

// word boundaries keep Marisol, Maria, Nicolas and nico_house untouched; "Nico's" matches on "Nico"
const NAME_RE = /\b(nico|mari)\b/gi;
const QUICK_RE = /nico|mari/i;
const BAD_CHARS_RE = /[^\p{L}' \-’]/gu;

const listeners = new Set();
let gameRef = null;

/** Strips everything that is not a letter, space, apostrophe or hyphen; trims; cuts to 16 characters. */
export function sanitizeName(v) {
  return String(v ?? '')
    .replace(BAD_CHARS_RE, '')
    .replace(/’/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, NAME_MAX)
    .trim();
}

/** While typing: drops characters a name cannot hold, keeps spaces where the caret is. */
export function filterNameTyping(v) {
  return String(v ?? '')
    .replace(BAD_CHARS_RE, '')
    .replace(/\s{2,}/g, ' ');
}

/** The validated name, or the fallback when nothing usable is left. */
export function cleanName(v, fallback) {
  const s = sanitizeName(v);
  if (!s || !/\p{L}/u.test(s)) return fallback;
  return s;
}

function isDefault() {
  return (
    names.male === DEFAULT_NAMES.male && names.female === DEFAULT_NAMES.female
  );
}

// NICO -> TONY, Nico -> Tony, nico -> tony
function matchCase(word, name) {
  if (word.length > 1 && word === word.toUpperCase()) return name.toUpperCase();
  if (word === word.toLowerCase()) return name.toLowerCase();
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Replaces the leads' original names in display text. Returns the input unchanged for non-strings. */
export function nameText(str) {
  if (typeof str !== 'string' || isDefault() || !QUICK_RE.test(str)) return str;
  return str.replace(NAME_RE, (word) => {
    const male = word.toLowerCase() === 'nico';
    return matchCase(word, male ? names.male : names.female);
  });
}

/** Sets either or both names (validated), re-renders the on-screen text and tells listeners. */
export function setNames(next = {}) {
  const male = cleanName(next.male ?? names.male, DEFAULT_NAMES.male);
  const female = cleanName(next.female ?? names.female, DEFAULT_NAMES.female);
  if (male === names.male && female === names.female) return false;
  names.male = male;
  names.female = female;
  refreshWatcher();
  for (const fn of listeners) {
    try {
      fn(names);
    } catch (e) {
      console.error('[names]', e);
    }
  }
  try {
    gameRef?.emit?.('names:changed', { ...names });
  } catch (e) {
    /* */
  }
  return true;
}

export function onNames(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ---------------------------------------------------------------- on-screen text watcher
// Rewrites DOM text nodes that contain the original names. Each rewritten node remembers its original text, so a
// later name change (or Reset) re-renders it from the original and our own writes are recognized and skipped.
const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEXTAREA',
  'INPUT',
  'TITLE',
]);
const seen = new WeakMap(); // text node -> { raw, shown }
let observer = null;

function skipNode(node) {
  const p = node.parentElement;
  if (!p || SKIP_TAGS.has(p.tagName)) return true;
  if (p.isContentEditable) return true;
  return !!p.closest('[data-nt]');
}

function fixTextNode(node) {
  const cur = node.data;
  const rec = seen.get(node);
  const raw = rec && rec.shown === cur ? rec.raw : cur;
  if (!rec && !QUICK_RE.test(cur)) return;
  if (skipNode(node)) return;
  const out = nameText(raw);
  if (out === raw && raw === cur) {
    seen.delete(node);
    return;
  }
  seen.set(node, { raw, shown: out });
  if (out !== cur) node.data = out;
}

function fixTree(root) {
  if (!root) return;
  if (root.nodeType === 3) {
    fixTextNode(root);
    return;
  }
  if (root.nodeType !== 1 && root.nodeType !== 11) return;
  if (root.nodeType === 1 && SKIP_TAGS.has(root.tagName)) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) fixTextNode(n);
}

function onMutations(records) {
  for (const r of records) {
    if (r.type === 'characterData') fixTextNode(r.target);
    else for (const n of r.addedNodes) fixTree(n);
  }
}

// The observer only runs while a custom name is set; switching back to the defaults restores the originals first.
function refreshWatcher() {
  if (typeof document === 'undefined' || !document.body) return;
  fixTree(document.body);
  if (isDefault()) {
    observer?.disconnect();
    observer = null;
    return;
  }
  if (!observer) {
    observer = new MutationObserver(onMutations);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  }
}

/** Publishes game.names / game.nameText and applies the saved names. */
export function installNames(game, initial = {}) {
  gameRef = game || null;
  if (game) {
    game.names = names;
    game.nameText = nameText;
  }
  globalThis.__southlineNames = { names, nameText, setNames };
  setNames(initial);
  refreshWatcher();
  return names;
}
