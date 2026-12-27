// What kind of browser is this, and how does the app get onto the home screen?

const ua = navigator.userAgent;
export const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isAndroid = /Android/.test(ua);
export const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

/** Browsers inside other apps cannot install anything and forget what was typed into them. */
export const isInAppBrowser = () => !isStandalone() && ((isIOS && !/Safari\//.test(ua)) || (isAndroid && /; wv\)/.test(ua)) || /FBAN|FBAV|Instagram|Line\//.test(ua));

export const canSuggestInstall = () => (isIOS || isAndroid) && !isStandalone();

// Chrome on Android hands over an install prompt that has to be kept for later.
let deferred = null;
const waiting = new Set();
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; waiting.forEach(fn => fn()); });
addEventListener('appinstalled', () => { deferred = null; waiting.forEach(fn => fn()); });
export const hasPrompt = () => Boolean(deferred);
export const onPromptChange = fn => { waiting.add(fn); return () => waiting.delete(fn); };
export async function promptInstall() {
  if (!deferred) return false;
  const e = deferred;
  deferred = null;
  e.prompt();
  return (await e.userChoice).outcome === 'accepted';
}

/** Asks the browser not to clear the data when space runs low. */
export const keepData = () => { navigator.storage?.persist?.().catch(() => {}); };

// ---------- carrying the record into the home-screen app on iPhone ----------
// On iPhone the home-screen app starts with empty storage of its own. While the install page is open the record
// rides in the address after the #, a part that browsers never send to a server. The home-screen icon keeps
// that address, so the app finds the record on its first launch.

const MARK = '#from=';
const b64 = bytes => btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64 = text => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

export async function packRecord(state) {
  const raw = new TextEncoder().encode(JSON.stringify({ at: Date.now(), state }));
  try { return 'z' + b64(await through(raw, new CompressionStream('deflate-raw'))); } catch { return 'p' + b64(raw); }
}

export async function unpackRecord(text) {
  try {
    const bytes = unb64(text.slice(1));
    const raw = text[0] === 'z' ? await through(bytes, new DecompressionStream('deflate-raw')) : bytes;
    return JSON.parse(new TextDecoder().decode(raw));
  } catch { return null; }
}

export const cleanAddress = () => location.pathname + location.search;
export const recordInAddress = () => (location.hash.startsWith(MARK) ? location.hash.slice(MARK.length) : null);
export const addressWith = packed => cleanAddress() + MARK + packed;
