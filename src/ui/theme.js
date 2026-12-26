/**
 * Dark / Light theme controller.
 */

import { persistStateToCloud } from '../services/firebaseService.js';
import { appStore } from '../store/appState.js';

let onThemeApplied = () => {};

export function registerThemeChangeHandler(callback) {
  onThemeApplied = callback || (() => {});
}

export function applyTheme(theme, persist = true) {
  document.documentElement.classList.toggle('dark', theme !== 'light');
  if (persist && appStore.state) {
    appStore.state.theme = theme;
    persistStateToCloud();
  }
  onThemeApplied(theme);
}

export function initThemeToggle() {
  const btn = document.getElementById('btn-theme-toggle');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const nextTheme = document.documentElement.classList.contains('dark') ? 'light' : 'dark';
    applyTheme(nextTheme, true);
  });
}
