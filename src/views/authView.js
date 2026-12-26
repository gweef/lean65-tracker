/**
 * Auth Gate, Cloud Loading Gate, App Shell Header & Ownership Info UI.
 */

import { STORAGE_KEYS } from '../config/constants.js';
import {
  getUserDocPathParts,
  signInWithGoogle,
  signOutFirebase,
} from '../services/firebaseService.js';
import { appStore, createEmptyState, resetSessionStore } from '../store/appState.js';
import { closePlannerModal, closeSettingsModal, openSettingsModal } from '../ui/modal.js';
import { showToast } from '../ui/toast.js';
import { safeGetLS, safeSetLS } from '../utils/storage.js';

export function showCloudLoadingView() {
  document.getElementById('auth-gate-view')?.classList.add('hidden');
  document.getElementById('app-shell')?.classList.add('hidden');
  document.getElementById('cloud-loading-view')?.classList.remove('hidden');
}

export function setCloudErrorBanner(show, detailMsg = '') {
  const banner = document.getElementById('cloud-error-banner');
  const text = document.getElementById('cloud-error-text');
  if (!banner) return;
  banner.classList.toggle('hidden', !show);
  if (show && detailMsg && text) {
    text.textContent = `ไม่สามารถบันทึกข้อมูลลงคลาวด์ได้ (${detailMsg}) — กรุณาตรวจสอบ Firestore Security Rules`;
  }
}

export function setSyncDotStatus(status) {
  const dot = document.getElementById('sync-dot');
  if (!dot) return;
  dot.className =
    status === 'error'
      ? 'w-2 h-2 rounded-full bg-rose-500 shrink-0'
      : 'w-2 h-2 rounded-full bg-emerald-500 shrink-0';
}

export function updateOwnerInfoUI() {
  const nameEl = document.getElementById('owner-name-val');
  const emailEl = document.getElementById('owner-email-val');
  const uidEl = document.getElementById('owner-uid-val');
  const pathEl = document.getElementById('owner-path-val');
  if (!nameEl) return;

  if (appStore.currentUser && !appStore.isLocalMode) {
    nameEl.textContent = appStore.currentUser.displayName || 'Google User';
    emailEl.textContent = appStore.currentUser.email || '-';
    uidEl.textContent = appStore.currentUser.uid;
    pathEl.textContent = getUserDocPathParts(appStore.currentUser.uid).join('/');
  } else if (appStore.isLocalMode) {
    nameEl.textContent = 'Local Mode (เฉพาะเครื่องนี้)';
    emailEl.textContent = '-';
    uidEl.textContent = 'local-device';
    pathEl.textContent = STORAGE_KEYS.LOCAL_GUEST_DATA;
  } else {
    nameEl.textContent = '-';
    emailEl.textContent = '-';
    uidEl.textContent = '-';
    pathEl.textContent = '-';
  }
}

export function enterAppShellUI(user, { onAuthenticatedReady }) {
  document.getElementById('auth-gate-view')?.classList.add('hidden');
  document.getElementById('cloud-loading-view')?.classList.add('hidden');
  document.getElementById('app-shell')?.classList.remove('hidden');

  const pill = document.getElementById('user-sync-pill');
  const avatar = document.getElementById('user-avatar');
  const nameLbl = document.getElementById('user-name-label');

  pill?.classList.remove('hidden');
  pill?.classList.add('flex');

  if (appStore.isLocalMode || !user) {
    if (nameLbl) nameLbl.textContent = 'Local Mode';
    avatar?.classList.add('hidden');
  } else {
    if (nameLbl) nameLbl.textContent = user.displayName || user.email || 'Google User';
    if (user.photoURL && avatar) {
      avatar.src = user.photoURL;
      avatar.classList.remove('hidden');
    } else {
      avatar?.classList.add('hidden');
    }
  }

  updateOwnerInfoUI();
  onAuthenticatedReady?.();
}

export async function handleSignOut({ onBeforeClear } = {}) {
  closePlannerModal();
  closeSettingsModal();
  onBeforeClear?.();

  await signOutFirebase();
  resetSessionStore();

  setCloudErrorBanner(false);
  updateOwnerInfoUI();

  [
    'app-shell',
    'cloud-loading-view',
    'onboarding-view',
    'main-dashboard',
    'top-pill-nav-bar',
    'mobile-nav-bar',
  ].forEach((id) => document.getElementById(id)?.classList.add('hidden'));

  document.getElementById('auth-gate-view')?.classList.remove('hidden');
  showToast('ออกจากระบบและล้างข้อมูลหน้าจอเรียบร้อยแล้ว');
}

export function initAuthEvents({ onEnterLocalMode, onSignOut }) {
  const redirectToggle = document.getElementById('toggle-redirect-mode');
  if (redirectToggle) {
    redirectToggle.checked = safeGetLS(STORAGE_KEYS.USE_REDIRECT_AUTH) === '1';
    redirectToggle.addEventListener('change', (e) => {
      safeSetLS(STORAGE_KEYS.USE_REDIRECT_AUTH, e.target.checked ? '1' : '0');
    });
  }

  document.getElementById('btn-google-login')?.addEventListener('click', async () => {
    try {
      await signInWithGoogle({ useRedirect: Boolean(redirectToggle?.checked) });
    } catch (err) {
      if (err.message === 'NO_FIREBASE_CONFIG') {
        showToast(
          'กรุณาตั้งค่า Firebase Config ก่อนเข้าสู่ระบบด้วย Google หรือใช้โหมดออฟไลน์',
          'warning'
        );
        openSettingsModal();
        return;
      }
      showToast(
        `เข้าสู่ระบบไม่สำเร็จ (${err.code || err.message}) ลองเปิดโหมด Redirect หรือใช้ Local Mode`,
        'error'
      );
    }
  });

  document.getElementById('btn-local-mode')?.addEventListener('click', () => {
    appStore.isLocalMode = true;
    appStore.isCloudHydrated = true;
    const raw = safeGetLS(STORAGE_KEYS.LOCAL_GUEST_DATA);
    try {
      appStore.state = raw ? { ...createEmptyState(), ...JSON.parse(raw) } : createEmptyState();
    } catch {
      appStore.state = createEmptyState();
    }
    onEnterLocalMode?.();
    showToast('เข้าสู่โหมดออฟไลน์บนเครื่องนี้เรียบร้อยแล้ว');
  });

  document.getElementById('btn-sign-out')?.addEventListener('click', () => {
    onSignOut?.();
  });
}
