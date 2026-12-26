/**
 * Firebase Authentication & Firestore Multi-User Sync Service.
 *
 * Design highlights:
 * - Hydrate-first guard (`isCloudHydrated`) prevents cache-clear overwrites
 * - Multi-user UID path isolation with automatic legacy path migration
 * - Dedicated `quickFoods` Firestore document (`users/{uid}/lean65/quickFoods`)
 *   with independent real-time `onSnapshot` sync so Quick Menu changes never race
 *   with daily meal/workout updates across devices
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
import { createDefaultQuickFoods } from '../data/foods.js';
import { appStore, createEmptyState } from '../store/appState.js';
import { getUidCacheKey, safeGetLS, safeSetLS } from '../utils/storage.js';

/** Callback hooks wired by main.js so this service stays decoupled from DOM/views */
let cloudErrorCallback = () => {};
let syncDotCallback = () => {};
let quickFoodsSyncCallback = () => {};

export function registerFirebaseUIHooks({
  onCloudError,
  onSyncStatus,
  onQuickFoodsSyncStatus,
}) {
  if (onCloudError) cloudErrorCallback = onCloudError;
  if (onSyncStatus) syncDotCallback = onSyncStatus;
  if (onQuickFoodsSyncStatus) quickFoodsSyncCallback = onQuickFoodsSyncStatus;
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
 * Resolves the multi-user Firestore document path segments for a given UID and doc name.
 */
export function getUserDocPathParts(uid, docName = 'state') {
  const hasEnvAppId =
    typeof __app_id !== 'undefined' && __app_id && String(__app_id).trim();
  if (hasEnvAppId) {
    return ['artifacts', String(__app_id).trim(), 'users', uid, 'lean65', docName];
  }
  return ['users', uid, 'lean65', docName];
}

export function getUserDocRef(uid) {
  if (!appStore.fbDb || !uid) return null;
  return doc(appStore.fbDb, ...getUserDocPathParts(uid, 'state'));
}

export function getQuickFoodsDocRef(uid) {
  if (!appStore.fbDb || !uid) return null;
  return doc(appStore.fbDb, ...getUserDocPathParts(uid, 'quickFoods'));
}

/**
 * Normalizes a quickFoods array loaded from Firestore or cache.
 */
function normalizeQuickFoodsArray(items) {
  if (!Array.isArray(items)) return null;
  return items
    .filter((it) => it && typeof it === 'object' && String(it.name || '').trim())
    .map((it, idx) => ({
      id: String(it.id || `qf_cloud_${idx + 1}`),
      name: String(it.name).trim(),
      kcal: Math.max(0, Math.round(Number(it.kcal) || 0)),
      pro: Math.max(0, Math.round(Number(it.pro) || 0)),
      carb: Math.max(0, Math.round(Number(it.carb) || 0)),
      fat: Math.max(0, Math.round(Number(it.fat) || 0)),
      source: String(it.source || 'custom'),
    }));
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
 * Hydrates user state AND dedicated Quick Menu collection from Firestore
 * (with legacy migration & local cache fallback), unlocks cloud writes,
 * and attaches real-time onSnapshot listeners for both documents.
 */
export async function hydrateCloudUser(user, { onRealtimeUpdate, onQuickFoodsUpdate }) {
  appStore.isCloudHydrated = false;

  const userRef = getUserDocRef(user.uid);
  const quickFoodsRef = getQuickFoodsDocRef(user.uid);
  let loadedData = null;
  let loadedQuickFoods = null;
  let shouldSeedQuickFoodsDoc = false;

  try {
    // 1. Fetch primary state doc and dedicated quickFoods doc in parallel
    const [stateSnap, quickSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(quickFoodsRef),
    ]);

    if (stateSnap.exists()) {
      loadedData = stateSnap.data();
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

    if (quickSnap.exists() && Array.isArray(quickSnap.data()?.items)) {
      loadedQuickFoods = normalizeQuickFoodsArray(quickSnap.data().items);
    } else if (loadedData && Array.isArray(loadedData.quickFoods)) {
      // Auto-migrate embedded quickFoods from state doc into dedicated quickFoods doc
      loadedQuickFoods = normalizeQuickFoodsArray(loadedData.quickFoods);
      shouldSeedQuickFoodsDoc = true;
    } else {
      loadedQuickFoods = createDefaultQuickFoods();
      shouldSeedQuickFoodsDoc = true;
    }

    cloudErrorCallback(false);
    quickFoodsSyncCallback('synced');
  } catch (err) {
    console.warn('Initial getDoc error:', err);
    cloudErrorCallback(true, err.code || err.message);
    quickFoodsSyncCallback('error');
    const cached = safeGetLS(getUidCacheKey(user.uid));
    if (cached) {
      try {
        loadedData = JSON.parse(cached);
        if (Array.isArray(loadedData?.quickFoods)) {
          loadedQuickFoods = normalizeQuickFoodsArray(loadedData.quickFoods);
        }
      } catch {
        // Ignore corrupted cache
      }
    }
  }

  if (
    loadedData &&
    (loadedData.onboarded === true || (loadedData.profile && loadedData.targets))
  ) {
    appStore.state = {
      ...createEmptyState(),
      ...loadedData,
      quickFoods: loadedQuickFoods ?? createDefaultQuickFoods(),
      onboarded: true,
    };
  } else {
    appStore.state = {
      ...createEmptyState(),
      quickFoods: loadedQuickFoods ?? createDefaultQuickFoods(),
    };
  }

  safeSetLS(getUidCacheKey(user.uid), JSON.stringify(appStore.state));

  // Unlock cloud writes ONLY AFTER initial cloud read completes
  appStore.isCloudHydrated = true;

  // Seed dedicated quickFoods document once if migrating or initializing new user
  if (shouldSeedQuickFoodsDoc && appStore.state.onboarded) {
    persistQuickFoodsToCloud({ forceImmediate: true }).catch(() => {});
  }

  // 3. Subscribe to cross-device real-time updates for main state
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
        const preservedQuickFoods = Array.isArray(appStore.state?.quickFoods)
          ? appStore.state.quickFoods
          : createDefaultQuickFoods();

        appStore.state = {
          ...createEmptyState(),
          ...incoming,
          quickFoods: preservedQuickFoods,
          onboarded: true,
        };
        safeSetLS(getUidCacheKey(user.uid), JSON.stringify(appStore.state));
        onRealtimeUpdate?.();
      }
    },
    (err) => {
      console.warn('Firestore state onSnapshot error:', err);
    }
  );

  // 4. Subscribe to cross-device real-time updates for Quick Menu
  if (appStore.unsubQuickFoods) appStore.unsubQuickFoods();
  appStore.unsubQuickFoods = onSnapshot(
    quickFoodsRef,
    (snap) => {
      if (!snap.exists() || !appStore.state) return;
      const incoming = snap.data();
      if (!Array.isArray(incoming?.items)) return;

      appStore.state.quickFoods = normalizeQuickFoodsArray(incoming.items) || [];
      safeSetLS(getUidCacheKey(user.uid), JSON.stringify(appStore.state));
      quickFoodsSyncCallback('synced');
      onQuickFoodsUpdate?.();
    },
    (err) => {
      console.warn('Firestore quickFoods onSnapshot error:', err);
      quickFoodsSyncCallback('error');
    }
  );
}

/**
 * Persists `appStore.state` (excluding quickFoods, which has its own dedicated doc)
 * to localStorage (Local Mode) or Firestore (Cloud Mode).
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

  // Keep full state (including quickFoods) in local UID cache
  safeSetLS(getUidCacheKey(appStore.currentUser.uid), JSON.stringify(appStore.state));

  // Write main state doc without quickFoods so concurrent Quick Menu edits on other devices are never overwritten
  const { quickFoods: _omitQuickFoods, ...stateWithoutQuickFoods } = appStore.state;
  const payload = sanitizeForFirestore({
    ...stateWithoutQuickFoods,
    ownerUid: appStore.currentUser.uid,
    ownerEmail: appStore.currentUser.email || '',
    ownerName: appStore.currentUser.displayName || '',
    updatedAt: new Date().toISOString(),
    schemaVersion: SCHEMA_VERSION,
  });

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
 * Persists ONLY `appStore.state.quickFoods` to its dedicated Firestore document
 * (`users/{uid}/lean65/quickFoods`) so all logged-in devices receive instant real-time updates.
 */
export async function persistQuickFoodsToCloud({ forceImmediate = false } = {}) {
  if (!appStore.state) return false;

  const items = Array.isArray(appStore.state.quickFoods)
    ? appStore.state.quickFoods
    : createDefaultQuickFoods();
  appStore.state.quickFoods = items;

  if (appStore.isLocalMode || !appStore.currentUser || !appStore.fbDb) {
    safeSetLS(STORAGE_KEYS.LOCAL_GUEST_DATA, JSON.stringify(appStore.state));
    quickFoodsSyncCallback('local');
    return true;
  }

  if (!appStore.isCloudHydrated && !forceImmediate) {
    return false;
  }

  quickFoodsSyncCallback('syncing');
  safeSetLS(getUidCacheKey(appStore.currentUser.uid), JSON.stringify(appStore.state));

  const payload = sanitizeForFirestore({
    items,
    ownerUid: appStore.currentUser.uid,
    ownerEmail: appStore.currentUser.email || '',
    updatedAt: new Date().toISOString(),
    schemaVersion: SCHEMA_VERSION,
  });

  try {
    const ref = getQuickFoodsDocRef(appStore.currentUser.uid);
    await setDoc(ref, payload);
    cloudErrorCallback(false);
    syncDotCallback('ok');
    quickFoodsSyncCallback('synced');
    return true;
  } catch (err) {
    console.warn('Firestore quickFoods write error:', err);
    cloudErrorCallback(true, err.code || err.message);
    syncDotCallback('error');
    quickFoodsSyncCallback('error');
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
        message: `สำเร็จ! บันทึกและอ่านข้อมูลจาก ${getUserDocPathParts(uid, 'state').join('/')} และ quickFoods ได้ปกติ`,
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
