// Sharing: the receipt PNG through the Web Share API (with files) or a download, and the
// Wordle-style text copied to the clipboard (with a fallback for http:// on the LAN).
//
// Important for the caller (ReceiptScene): browsers, Safari above all, only open the share sheet
// while the tap that asked for it is still "active". Encoding a PNG takes time, so render the blob
// as soon as the receipt is shown (renderReceiptPng) and call shareImage() with the ready blob
// directly from the button handler, without awaiting anything before it.

export type ShareImageResult = 'shared' | 'downloaded' | 'cancelled';

export interface ShareImageOptions {
  /** Shown by some share sheets; also used as the text attached to the image where supported. */
  title?: string;
  text?: string;
}

/** True when this browser can share PNG files (mobile Safari/Chrome, some desktops). */
export function canShareFiles(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.canShare !== 'function' || typeof File === 'undefined') {
    return false;
  }
  try {
    return navigator.canShare({ files: [new File([new Uint8Array(1)], 'x.png', { type: 'image/png' })] });
  } catch {
    return false;
  }
}

/**
 * Opens the share sheet with the PNG when possible, otherwise downloads it.
 * Returns 'cancelled' when the player closes the share sheet.
 */
export async function shareImage(blob: Blob, fileName: string, opts: ShareImageOptions = {}): Promise<ShareImageResult> {
  const file = new File([blob], fileName, { type: 'image/png' });
  const data: ShareData = { files: [file] };
  if (opts.title) data.title = opts.title;
  if (opts.text) data.text = opts.text;
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && navigator.canShare?.(data)) {
    try {
      await navigator.share(data);
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
      // NotAllowedError (gesture expired) or any other failure: fall back to the download.
    }
  }
  downloadBlob(blob, fileName);
  return 'downloaded';
}

/** Saves a blob as a file through a temporary <a download>. */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Give the browser time to start the download before freeing the URL.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Copies text to the clipboard. Uses the async Clipboard API when available (https or localhost),
 * otherwise a hidden textarea + execCommand('copy') (plain http on the LAN, older browsers).
 * Returns false when both fail.
 */
export async function copyText(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText && globalThis.isSecureContext !== false) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      /* permission denied or not focused: try the fallback */
    }
  }
  return legacyCopy(text);
}

function legacyCopy(text: string): boolean {
  if (typeof document === 'undefined') return false;
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  // Off-screen but still selectable; font-size 16px stops iOS from zooming in.
  ta.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0;font-size:16px;';
  document.body.appendChild(ta);
  const selection = document.getSelection();
  const previous = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
  ta.select();
  ta.setSelectionRange(0, text.length); // iOS
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  if (previous && selection) {
    selection.removeAllRanges();
    selection.addRange(previous);
  }
  return ok;
}
