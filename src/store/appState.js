/**
 * Central application state & runtime session store.
 * Keeps Firebase instances, auth session flags, and user domain state
 * in one predictable place with zero circular dependencies.
 */

import { SCHEMA_VERSION } from '../config/constants.js';

export function createEmptyState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    onboarded: false,
    theme: 'dark',
    profile: null,
    targets: null,
    mealsByDate: {},
    quickFoods: null,
    cheatCount: 0,
    activeWorkoutStage: 1,
    viewingWorkoutStage: 1,
    selectedWorkoutDayIdx: 0,
    workoutPlans: null,
    checkins: [],
  };
}

/**
 * Mutable singleton store shared across services and views.
 */
export const appStore = {
  // Firebase SDK handles
  fbApp: null,
  fbAuth: null,
  fbDb: null,

  // Auth & cloud hydration flags
  currentUser: null,
  isLocalMode: false,
  isCloudHydrated: false,
  unsubFirestore: null,
  unsubQuickFoods: null,

  // Persisted domain state (null when signed out)
  state: null,

  // Transient UI state
  quickSelectedMeal: 1,
  aiPhotoBase64: null,
  aiPhotoMime: 'image/jpeg',
};

export function resetSessionStore() {
  if (appStore.unsubFirestore) {
    appStore.unsubFirestore();
    appStore.unsubFirestore = null;
  }
  if (appStore.unsubQuickFoods) {
    appStore.unsubQuickFoods();
    appStore.unsubQuickFoods = null;
  }
  appStore.currentUser = null;
  appStore.isLocalMode = false;
  appStore.isCloudHydrated = false;
  appStore.state = null;
}
