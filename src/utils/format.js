/**
 * Formatting, date, clipboard, and HTML escaping helpers.
 */

/**
 * Returns today's date in YYYY-MM-DD (UTC ISO date) format.
 * Matches original index1.html behavior.
 */
export function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Escapes user-supplied text before injecting into HTML strings
 * to prevent accidental markup injection or XSS.
 */
export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Copies text to clipboard using the modern Clipboard API
 * with an automatic textarea fallback for older browsers.
 */
export async function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  return ok;
}
