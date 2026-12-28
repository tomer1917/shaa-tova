// Handing a finished file to the person: the share sheet on phones, a download everywhere else.
import { h, toast } from './ui.js';
import { isIOS, isAndroid } from './platform.js';

/** Whether this browser can pass a file of this type to other apps. */
export function canShareFile(name, type) {
  if (!isIOS && !isAndroid) return false;
  try { return Boolean(navigator.share && navigator.canShare?.({ files: [new File(['.'], name, { type })] })); } catch { return false; }
}

export function download(bytes, name, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type })), a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Opens the share sheet. Falls back to a second tap, or to a download, when the browser refuses. */
export async function share(bytes, name, type) {
  const file = new File([bytes], name, { type });
  try { await navigator.share({ files: [file] }); return true; } catch (e) {
    if (e?.name === 'AbortError') return false;               // closed by the person
    if (e?.name === 'NotAllowedError') { toast('הקובץ מוכן.', { action: 'שיתוף', ms: 15000, onAction: () => navigator.share({ files: [file] }).catch(() => {}) }); return false; }
    download(bytes, name, type);
    return true;
  }
}

/** Letters that no phone or computer allows in a file name are left out, and no part pushes out the ones after it. */
export const fileName = (...parts) => parts.map(p => [...String(p ?? '')].slice(0, 40).join('').replace(/[\\/:*?"<>|\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim()).filter(Boolean).join(' ').replace(/\s+/g, '-');
