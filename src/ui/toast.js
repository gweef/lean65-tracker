/**
 * Floating Toast Notification UI component.
 */

const TOAST_STYLES = {
  success: 'bg-emerald-500 text-slate-950',
  warning: 'bg-amber-500 text-slate-950',
  error: 'bg-rose-500 text-white',
};

/**
 * Displays a temporary toast message in `#toast-container`.
 * @param {string} message
 * @param {'success'|'warning'|'error'} [type='success']
 */
export function showToast(message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const el = document.createElement('div');
  el.className = `pointer-events-auto px-4 py-3 rounded-2xl shadow-xl text-xs font-bold flex items-center justify-between gap-2 animate-fade ${TOAST_STYLES[type] || TOAST_STYLES.success}`;
  el.textContent = message;
  container.appendChild(el);

  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 300);
  }, 3600);
}
