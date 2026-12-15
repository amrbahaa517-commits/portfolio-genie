import { AR, AR_PATTERNS } from './i18nAr';

type Lang = 'en' | 'ar';

const compiled = AR_PATTERNS.map(function (pair) {
  return [new RegExp(pair[0]), pair[1]] as [RegExp, string];
});

const reverse: Record<string, string> = {};
Object.keys(AR).forEach(function (key) {
  reverse[AR[key]] = key;
});

const originals = new WeakMap<Node, string>();
const ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
let current: Lang = 'en';

function toArabic(text: string): string | null {
  const key = text.trim();
  if (!key) return null;
  const direct = AR[key];
  if (direct) return text.replace(key, direct);
  for (let i = 0; i < compiled.length; i++) {
    const re = compiled[i][0];
    if (re.test(key)) {
      const swapped = key.replace(re, compiled[i][1]);
      if (swapped !== key) return text.replace(key, swapped);
    }
  }
  return null;
}

function toEnglish(text: string): string | null {
  const key = text.trim();
  if (!key) return null;
  const direct = reverse[key];
  if (direct) return text.replace(key, direct);
  return null;
}

function translateTextNode(node: Text, lang: Lang) {
  if (lang === 'ar') {
    const next = toArabic(node.data);
    if (next !== null && next !== node.data) {
      if (!originals.has(node)) originals.set(node, node.data);
      node.data = next;
    }
    return;
  }
  const saved = originals.get(node);
  if (saved !== undefined) {
    node.data = saved;
    originals.delete(node);
    return;
  }
  const back = toEnglish(node.data);
  if (back !== null && back !== node.data) node.data = back;
}

const SKIP = ['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA'];

const joinedOriginals = new WeakMap<Element, string>();

// React splits JSX like "Certifications ({count}) - Attach ..." into several
// text nodes, so a single node never matches. Try the joined text first.
function translateJoined(el: Element, lang: Lang): boolean {
  const kids = el.childNodes;
  if (kids.length < 2) return false;
  let joined = '';
  for (let i = 0; i < kids.length; i++) {
    if (kids[i].nodeType !== 3) return false;
    joined += (kids[i] as Text).data;
  }
  if (lang === 'ar') {
    const ar = toArabic(joined);
    if (ar === null || ar === joined) return false;
    if (!joinedOriginals.has(el)) joinedOriginals.set(el, joined);
    (kids[0] as Text).data = ar;
    for (let i = 1; i < kids.length; i++) (kids[i] as Text).data = '';
    return true;
  }
  const saved = joinedOriginals.get(el);
  if (saved !== undefined) {
    (kids[0] as Text).data = saved;
    for (let i = 1; i < kids.length; i++) (kids[i] as Text).data = '';
    joinedOriginals.delete(el);
    return true;
  }
  return false;
}

function walk(node: Node, lang: Lang) {
  if (node.nodeType === 3) {
    translateTextNode(node as Text, lang);
    return;
  }
  if (node.nodeType !== 1) return;
  const el = node as Element;
  // A block that renders its own language (an English portfolio in an Arabic app) opts out.
  if (el.hasAttribute('data-no-translate')) return;
  // Attributes first: a textarea is skipped below because its child text is the
  // value the user typed, but its placeholder is still interface copy.
  for (let i = 0; i < ATTRS.length; i++) {
    const value = el.getAttribute(ATTRS[i]);
    if (!value) continue;
    const next = lang === 'ar' ? toArabic(value) : toEnglish(value);
    if (next !== null && next !== value) el.setAttribute(ATTRS[i], next);
  }
  if (SKIP.indexOf(el.tagName) !== -1) return;
  if (translateJoined(el, lang)) return;
  const kids = el.childNodes;
  for (let i = 0; i < kids.length; i++) walk(kids[i], lang);
}

export function applyLanguage(lang: Lang) {
  current = lang;
  if (!document.body) return;
  walk(document.body, lang);
}

let observer: MutationObserver | null = null;
let scheduled = false;

export function startAutoTranslate() {
  stopAutoTranslate();
  observer = new MutationObserver(function () {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(function () {
      scheduled = false;
      if (current !== 'ar' || !document.body) return;
      walk(document.body, 'ar');
    });
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  return stopAutoTranslate;
}

export function stopAutoTranslate() {
  if (observer) {
    observer.disconnect();
    observer = null;
  }
}

