/**
 * Small differences between running as an installed web app and running
 * inside a Claude preview page (where downloads, printing and service
 * workers go through the host instead of the browser).
 */

export const inClaudePreview = (): boolean => typeof window !== 'undefined' && !!window.claude?.use;

export async function saveFile(filename: string, data: string, type: string): Promise<boolean> {
  if (inClaudePreview()) {
    try {
      const downloads = await window.claude!.use('downloads');
      if (!downloads) return false;
      await downloads.save({ filename, data });
      return true;
    } catch {
      return false;
    }
  }
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

export function printHTML(html: string): boolean {
  if (inClaudePreview()) return false;
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.onload = () => w.print();
  setTimeout(() => { try { w.print(); } catch { /* ignore */ } }, 600);
  return true;
}

/** Install prompt (Android Chrome / desktop). */
let deferred: any = null;
const listeners = new Set<() => void>();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferred = e;
    listeners.forEach(f => f());
  });
}
export const canInstall = () => !!deferred;
export const onInstallChange = (f: () => void) => { listeners.add(f); return () => listeners.delete(f); };
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  deferred.prompt();
  const choice = await deferred.userChoice;
  deferred = null;
  listeners.forEach(f => f());
  return choice?.outcome === 'accepted';
}
