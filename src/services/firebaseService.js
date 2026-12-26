/**
 * Firebase Authentication & Firestore Multi-User Sync Service.
 *
 * Design highlights:
 * - Hydrate-first guard (`isCloudHydrated`) prevents cache-clear overwrites
 * - Multi-user UID path isolation with automatic legacy path migration
 * - Deep Firestore sanitizer stripping `undefined`, `NaN`, and functions
 * - Graceful fallback to LocalStorage cache on network/rules errors
 */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  onAuthStateChanged,
  signOut,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  onSnapshot,
} from 'https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js';

import { SCHEMA_VERSION, STORAGE_KEYS } from '../config/constants.js';
import { MY_FIREBASE_CONFIG } from '../config/firebase.config.js';
import { appStore, createEmptyState } from '../store/appState.js';
import { getUidCacheKey, safeGetLS, safeSetLS } from '../utils/storage.js';

/** Callback hooks wired by main.js so this service stays decoupled from DOM/views */
let cloudErrorCallback = () => {};
let syncDotCallback = () => {};

export function registerFirebaseUIHooks({ onCloudError, onSyncStatus }) {
  if (onCloudError) cloudErrorCallback = onCloudError;
  if (onSyncStatus) syncDotCallback = onSyncStatus;
}

/**
 * Recursively strips `undefined`, functions, and non-finite numbers
 * before writing documents to Cloud Firestore.
 */
export function sanitizeForFirestore(val) {
  if (val === undefined || typeof val === 'function') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) {
    return val.map(sanitizeForFirestore).filter((x) => x !== undefined);
  }
  const out = {};
  for (const [k, v] of Object.entries(val)) {
    if (v === undefined || typeof v === 'function') continue;
    out[k] = sanitizeForFirestore(v);
  }
  return out;
}

/**
 * Resolves the active Firebase config in priority order:
 * 1. User-saved config in localStorage
 * 2. Static MY_FIREBASE_CONFIG in src/config/firebase.config.js
 * 3. Runtime injected global `__firebase_config` (if present)
 */
export function getEffectiveFirebaseConfig() {
  const saved = safeGetLS(STORAGE_KEYS.CUSTOM_FB_CONFIG);
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch {
      // Fall through to static config
    }
  }
  if (MY_FIREBASE_CONFIG && MY_FIREBASE_CONFIG.apiKey) {
    return MY_FIREBASE_CONFIG;
  }
  if (typeof __firebase_config !== 'undefined' && __firebase_config) {
    try {
      return JSON.parse(__firebase_config);
    } catch {
      // Ignore malformed global config
    }
  }
  return null;
}

/**
 * Resolves the multi-user Firestore document path segments for a given UID.
 */
export function getUserDocPathParts(uid) {
  const hasEnvAppId =
    typeof __app_id !== 'undefined' && __app_id && String(__app_id).trim();
  if (hasEnvAppId) {
    return ['artifacts', String(__app_id).trim(), 'users', uid, 'lean65', 'state'];
  }
  return ['users', uid, 'lean65', 'state'];
}

export function getUserDocRef(uid) {
  if (!appStore.fbDb || !uid) return null;
  return doc(appStore.fbDb, ...getUserDocPathParts(uid));
}

/**
 * Initializes Firebase SDK safely (supports running offline when no config exists).
 */
export function initFirebaseSafe({ onUserAuthenticated, onStatusChange }) {
  const cfg = getEffectiveFirebaseConfig();
  if (!cfg) {
    onStatusChange?.('offline');
    return;
  }

  try {
    appStore.fbApp = initializeApp(cfg);
    appStore.fbAuth = getAuth(appStore.fbApp);
    appStore.fbDb = getFirestore(appStore.fbApp);
    onStatusChange?.('connected');

    getRedirectResult(appStore.fbAuth).catch(() => {});

    onAuthStateChanged(appStore.fbAuth, async (user) => {
      if (user) {
        appStore.currentUser = user;
        appStore.isLocalMode = false;
        await onUserAuthenticated?.(user);
      }
    });
  } catch (err) {
    console.warn('Firebase init warning:', err);
    onStatusChange?.('invalid');
  }
}

/**
 * Hydrates user state from Firestore (with legacy migration & local cache fallback),
 * unlocks cloud writes, and attaches a real-time onSnapshot listener.
 */
export async function hydrateCloudUser(user, { onRealtimeUpdate }) {
  appStore.isCloudHydrated = false;

  const userRef = getUserDocRef(user.uid);
  let loadedData = null;

  try {
    // 1. Primary UID document (Single Source of Truth)
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      loadedData = snap.data();
    } else {
      // 2. Auto-migrate from legacy path if present
      try {
        const legacyRef = doc(appStore.fbDb, 'users', user.uid, 'appData', 'lean65');
        const legacySnap = await getDoc(legacyRef);
        if (legacySnap.exists()) {
          loadedData = legacySnap.data();
          await setDoc(
            userRef,
            sanitizeForFirestore({
              ...loadedData,
              ownerUid: user.uid,
              ownerEmail: user.email || '',
              ownerName: user.displayName || '',
              updatedAt: new Date().toISOString(),
              schemaVersion: SCHEMA_VERSION,
            }),
            { merge: true }
          );
        }
      } catch {
        // Legacy path unreadable or absent; continue cleanly
      }
    }
    cloudErrorCallback(false);
  } catch (err) {
    console.warn('Initial getDoc error:', err);
    cloudErrorCallback(true, err.code || err.message);
    const cached = safeGetLS(getUidCacheKey(user.uid));
    if (cached) {
      try {
        loadedData = JSON.parse(cached);
      } catch {
        // Ignore corrupted cache
      }
    }
  }

  if (
    loadedData &&
    (loadedData.onboarded === true || (loadedData.profile && loadedData.targets))
  ) {
    appStore.state = { ...createEmptyState(), ...loadedData, onboarded: true };
    safeSetLS(getUidCacheKey(user.uid), JSON.stringify(appStore.state));
  } else {
    appStore.state = createEmptyState();
  }

  // Unlock cloud writes ONLY AFTER initial cloud read completes
  appStore.isCloudHydrated = true;

  // 3. Subscribe to cross-device real-time updates
  if (appStore.unsubFirestore) appStore.unsubFirestore();
  appStore.unsubFirestore = onSnapshot(
    userRef,
    (snap) => {
      if (!snap.exists()) return;
      const incoming = snap.data();
      if (
        incoming &&
        (incoming.onboarded === true || (incoming.profile && incoming.targets))
      ) {
        appStore.state = { ...createEmptyState(), ...incoming, onboarded: true };
        safeSetLS(getUidCacheKey(user.uid), JSON.stringify(appStore.state));
        onRealtimeUpdate?.();
      }
    },
    (err) => {
      console.warn('Firestore onSnapshot error:', err);
    }
  );
}

/**
 * Persists `appStore.state` to localStorage (Local Mode) or Firestore (Cloud Mode).
 */
export async function persistStateToCloud({ forceImmediate = false } = {}) {
  if (!appStore.state) return false;

  if (appStore.isLocalMode || !appStore.currentUser || !appStore.fbDb) {
    safeSetLS(STORAGE_KEYS.LOCAL_GUEST_DATA, JSON.stringify(appStore.state));
    return true;
  }

  // Guard: never overwrite cloud data before initial hydration completes
  if (!appStore.isCloudHydrated && !forceImmediate) {
    return false;
  }

  const payload = sanitizeForFirestore({
    ...appStore.state,
    ownerUid: appStore.currentUser.uid,
    ownerEmail: appStore.currentUser.email || '',
    ownerName: appStore.currentUser.displayName || '',
    updatedAt: new Date().toISOString(),
    schemaVersion: SCHEMA_VERSION,
  });

  safeSetLS(getUidCacheKey(appStore.currentUser.uid), JSON.stringify(payload));

  try {
    const ref = getUserDocRef(appStore.currentUser.uid);
    await setDoc(ref, payload, { merge: true });
    cloudErrorCallback(false);
    syncDotCallback('ok');
    return true;
  } catch (err) {
    console.warn('Firestore write error:', err);
    cloudErrorCallback(true, err.code || err.message);
    syncDotCallback('error');
    return false;
  }
}

/**
 * Triggers Google Sign-In via Popup or Redirect.
 */
export async function signInWithGoogle({ useRedirect = false } = {}) {
  if (!appStore.fbAuth) {
    throw new Error('NO_FIREBASE_CONFIG');
  }
  const provider = new GoogleAuthProvider();
  if (useRedirect) {
    await signInWithRedirect(appStore.fbAuth, provider);
  } else {
    await signInWithPopup(appStore.fbAuth, provider);
  }
}

/**
 * Signs out the current Firebase Auth user if signed in.
 */
export async function signOutFirebase() {
  try {
    if (appStore.fbAuth && appStore.currentUser) {
      await signOut(appStore.fbAuth);
    }
  } catch {
    // Ignore sign-out network errors
  }
}

/**
 * Runs a round-trip write + read diagnostic check against the user's Firestore doc.
 */
export async function testCloudReadWrite() {
  if (!appStore.fbDb || !appStore.currentUser || appStore.isLocalMode) {
    return {
      status: 'not_ready',
      message: 'กรุณาตั้งค่า Firebase Config และเข้าสู่ระบบด้วย Google ก่อนทดสอบครับ',
    };
  }

  try {
    const uid = appStore.currentUser.uid;
    const ref = getUserDocRef(uid);
    const ts = new Date().toISOString();
    await setDoc(ref, { lastCloudTestAt: ts, ownerUid: uid }, { merge: true });
    const snap = await getDoc(ref);

    if (snap.exists() && snap.data().lastCloudTestAt === ts) {
      cloudErrorCallback(false);
      return {
        status: 'ok',
        message: `สำเร็จ! บันทึกและอ่านข้อมูลจาก ${getUserDocPathParts(uid).join('/')} ได้ปกติ`,
      };
    }
    throw new Error('อ่านข้อมูลกลับไม่ตรงกับที่บันทึก');
  } catch (err) {
    return {
      status: 'error',
      message: `ทดสอบไม่ผ่าน: ${err.code || err.message} (กรุณากดคัดลอก Multi-User Rules ไปวางใน Firebase Console)`,
    };
  }
}
