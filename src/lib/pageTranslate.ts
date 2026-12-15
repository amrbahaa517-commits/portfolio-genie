// Translates the rendered page on demand for languages the app has no
// dictionary for. Strings come back in one batch and are applied to the text
// nodes they came from; anything the translator cannot handle keeps its
// original text, so a page never renders blank.

type TranslationMap = Record<string, string>;

const cache = new Map<string, TranslationMap>();
let observer: MutationObserver | null = null;
let pending = false;

const SKIP_TAGS = ['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA', 'OPTION', 'SELECT', 'INPUT'];

function collectNodes(root: Node, out: Text[]) {
  if (root.nodeType === 3) {
    const text = (root as Text).data.trim();
    if (text.length > 1 && /[A-Za-z]/.test(text)) out.push(root as Text);
    return;
  }
  if (root.nodeType !== 1) return;
  const el = root as Element;
  if (SKIP_TAGS.indexOf(el.tagName) !== -1) return;
  if (el.hasAttribute('data-no-translate')) return;
  const kids = el.childNodes;
  for (let i = 0; i < kids.length; i++) collectNodes(kids[i], out);
}

function hashTexts(texts: string[]): string {
  const joined = texts.slice().sort().join('|');
  let hash = 2166136261;
  for (let i = 0; i < joined.length; i++) {
    hash ^= joined.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36) + '-' + joined.length.toString(36);
}

async function fetchMap(texts: string[], target: string, slug: string): Promise<TranslationMap> {
  const cached = cache.get(target);
  const map: TranslationMap = cached ? { ...cached } : {};
  const missing = texts.filter((t) => map[t] === undefined);
  if (missing.length === 0) return map;
  const hash = hashTexts(texts);

  if (slug) {
    try {
      const res = await fetch(
        '/api/public/portfolio/' + encodeURIComponent(slug) + '/translations/' + encodeURIComponent(target) + '?hash=' + encodeURIComponent(hash),
      );
      if (res.ok) {
        const data = await res.json();
        const stored = data && data.map ? data.map : {};
        Object.keys(stored).forEach((key) => {
          if (typeof stored[key] === 'string' && stored[key].trim()) map[key] = stored[key];
        });
        cache.set(target, map);
        return map;
      }
    } catch {
      // Fall through to a live translation.
    }
  }

  try {
    const res = await fetch('/api/translate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ texts: missing, target }),
    });
    if (res.ok) {
      const data = await res.json();
      missing.forEach((text, index) => {
        const value = data && data.translations ? data.translations[index] : '';
        if (typeof value === 'string' && value.trim()) map[text] = value;
      });
    }
  } catch {
    // Keep whatever we already have; untranslated nodes stay as they are.
  }
  cache.set(target, map);
  // No write from the browser: the server stores translations when the owner saves.
  return map;
}

export async function translatePage(target: string, slug?: string): Promise<void> {
  const nodes: Text[] = [];
  collectNodes(document.body, nodes);
  if (nodes.length === 0) return;
  const texts = Array.from(new Set(nodes.map((node) => node.data.trim())));
  const map = await fetchMap(texts, target, slug ?? '');
  nodes.forEach((node) => {
    const key = node.data.trim();
    const value = map[key];
    if (value && value !== key) node.data = node.data.replace(key, value);
  });
}

export function watchPage(target: string, slug?: string) {
  stopWatching();
  observer = new MutationObserver(() => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      translatePage(target, slug).catch(() => undefined);
    });
  });
  observer.observe(document.body, { childList: true, subtree: true });
}

export function stopWatching() {
  if (observer) {
    observer.disconnect();
    observer = null;
  }
}
