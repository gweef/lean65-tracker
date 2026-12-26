/**
 * Unified 5-Tab Navigation Controller (Desktop pill bar + Mobile bottom bar).
 */

let onTabActivated = () => {};

export function registerTabChangeHandler(callback) {
  onTabActivated = callback || (() => {});
}

export function switchTab(tabId) {
  document.querySelectorAll('.pill-tab').forEach((btn) => {
    const active = btn.dataset.tab === tabId;
    btn.classList.toggle('active', active);
    btn.classList.toggle('text-slate-600', !active);
    btn.classList.toggle('dark:text-slate-300', !active);
    btn.classList.toggle('bg-slate-100/80', !active);
    btn.classList.toggle('dark:bg-slate-800/80', !active);
    if (active) {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  });

  document.querySelectorAll('.mobile-tab').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  });

  document.querySelectorAll('.tab-panel').forEach((panel) => {
    panel.classList.toggle('hidden', panel.id !== `tab-${tabId}`);
  });

  onTabActivated(tabId);
}

export function initNavigationEvents() {
  document.querySelectorAll('.pill-tab, .mobile-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.tab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  document.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.jump);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}
