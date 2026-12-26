/**
 * Lean65 Tracker — Application Entry Point & Coordinator.
 * Wires together services, UI controllers, and views, then boots Firebase & UI state.
 */

import { normalizeProfile } from './data/profiles.js';
import {
  hydrateCloudUser,
  initFirebaseSafe,
  registerFirebaseUIHooks,
} from './services/firebaseService.js';
import { computeNutritionPlan } from './services/nutritionEngine.js';
import { ensureWorkoutPlansExist } from './services/workoutEngine.js';
import { appStore } from './store/appState.js';
import { configureModals, initModalEvents } from './ui/modal.js';
import { initNavigationEvents, registerTabChangeHandler } from './ui/navigation.js';
import { applyTheme, initThemeToggle, registerThemeChangeHandler } from './ui/theme.js';
import { initTimerEvents } from './ui/timer.js';
import { todayStr } from './utils/format.js';
import {
  enterAppShellUI,
  handleSignOut,
  initAuthEvents,
  setCloudErrorBanner,
  setSyncDotStatus,
  showCloudLoadingView,
  updateOwnerInfoUI,
} from './views/authView.js';
import { initFoodEvents, renderFood, setQuickFoodsSyncBadge } from './views/foodView.js';
import { initGoalsEvents, syncCalcInputs } from './views/goalsView.js';
import { renderHome } from './views/homeView.js';
import { initOnboardingEvents, renderOnboardingPreview } from './views/onboardingView.js';
import {
  destroyProgressChart,
  initProgressEvents,
  renderProgress,
  renderProgressChart,
} from './views/progressView.js';
import {
  initSettingsEvents,
  updateFirebaseConfigStatusUI,
  updateGeminiKeyStatusUI,
} from './views/settingsView.js';
import {
  initWorkoutEvents,
  renderWorkout,
  syncDesignerInputsFromStage,
} from './views/workoutView.js';

/**
 * Ensures legacy saved profiles/targets without `ifMode` or `mealSchedule`
 * are seamlessly normalized in memory.
 */
function ensureProfileAndTargetsNormalized(state) {
  if (!state || !state.profile) return;
  state.profile = normalizeProfile(state.profile);
  if (!state.targets || !state.targets.mealSchedule || !state.targets.workoutRecommendation) {
    state.targets = computeNutritionPlan(state.profile);
  }
}

/**
 * Re-renders all authenticated dashboard tabs from `appStore.state`.
 */
function renderAllDashboardViews() {
  const state = appStore.state;
  if (!state || !state.profile || !state.targets) return;

  const subtitle = document.getElementById('header-subtitle');
  if (subtitle) {
    const ifTag = state.targets.ifMode && state.targets.ifMode !== 'none'
      ? ` • ${state.targets.ifShortLabel}`
      : '';
    subtitle.textContent = `${state.profile.startWeight.toFixed(1)} → ${state.profile.targetWeight.toFixed(1)} กก. • ${state.targets.kcal} kcal${ifTag}`;
  }

  renderHome({ onSelectWorkoutDay: renderWorkout });
  renderFood();
  renderWorkout();
  renderProgress();
}

/**
 * Switches between Onboarding and Main Dashboard based on `state.onboarded`.
 */
function refreshAuthenticatedView() {
  const state = appStore.state;
  if (!state) return;

  const hasProfile = Boolean(state.onboarded && state.profile && state.targets);
  document.getElementById('onboarding-view')?.classList.toggle('hidden', hasProfile);
  document.getElementById('main-dashboard')?.classList.toggle('hidden', !hasProfile);
  document.getElementById('top-pill-nav-bar')?.classList.toggle('hidden', !hasProfile);
  document.getElementById('mobile-nav-bar')?.classList.toggle('hidden', !hasProfile);

  if (hasProfile) {
    ensureProfileAndTargetsNormalized(state);
    ensureWorkoutPlansExist(state);
    applyTheme(state.theme || 'dark', false);
    updateGeminiKeyStatusUI();
    syncCalcInputs();
    syncDesignerInputsFromStage(state.viewingWorkoutStage || 1);

    const foodDate = document.getElementById('food-date-input');
    if (foodDate && !foodDate.value) foodDate.value = todayStr();

    const checkinDate = document.getElementById('ci-date');
    if (checkinDate && !checkinDate.value) checkinDate.value = todayStr();

    renderAllDashboardViews();
  } else {
    const subtitle = document.getElementById('header-subtitle');
    if (subtitle) subtitle.textContent = 'เริ่มต้นตั้งค่าข้อมูลส่วนตัวของคุณ';
    renderOnboardingPreview();
  }
}

/**
 * Bootstraps all event listeners and initializes Firebase.
 */
function bootstrap() {
  // 1. Register cross-module UI hooks
  registerFirebaseUIHooks({
    onCloudError: setCloudErrorBanner,
    onSyncStatus: setSyncDotStatus,
    onQuickFoodsSyncStatus: setQuickFoodsSyncBadge,
  });

  registerThemeChangeHandler(() => {
    renderProgressChart();
  });

  registerTabChangeHandler((tabId) => {
    if (tabId === 'progress') renderProgressChart();
    if (tabId === 'home') renderHome({ onSelectWorkoutDay: renderWorkout });
  });

  configureModals({
    beforeOpenPlanner: () => {
      syncDesignerInputsFromStage(appStore.state?.viewingWorkoutStage || 1);
    },
    beforeOpenSettings: () => {
      updateGeminiKeyStatusUI();
      updateOwnerInfoUI();
    },
  });

  // 2. Initialize UI controllers
  initNavigationEvents();
  initModalEvents();
  initThemeToggle();
  initTimerEvents();

  // 3. Initialize Views
  initAuthEvents({
    onEnterLocalMode: () =>
      enterAppShellUI(null, { onAuthenticatedReady: refreshAuthenticatedView }),
    onSignOut: () => handleSignOut({ onBeforeClear: destroyProgressChart }),
  });

  initOnboardingEvents({
    onOnboardComplete: refreshAuthenticatedView,
  });

  initFoodEvents({
    onChange: () => renderHome({ onSelectWorkoutDay: renderWorkout }),
  });

  initWorkoutEvents({
    onChange: () => renderHome({ onSelectWorkoutDay: renderWorkout }),
  });

  initProgressEvents({
    onChange: () => renderHome({ onSelectWorkoutDay: renderWorkout }),
  });

  initGoalsEvents({
    onUpdated: renderAllDashboardViews,
  });

  initSettingsEvents({
    onDataImported: refreshAuthenticatedView,
  });

  // 4. Initialize Firebase & initial Settings UI status
  initFirebaseSafe({
    onStatusChange: updateFirebaseConfigStatusUI,
    onUserAuthenticated: async (user) => {
      showCloudLoadingView();
      await hydrateCloudUser(user, {
        onRealtimeUpdate: refreshAuthenticatedView,
        onQuickFoodsUpdate: renderFood,
      });
      enterAppShellUI(user, {
        onAuthenticatedReady: refreshAuthenticatedView,
      });
    },
  });

  updateGeminiKeyStatusUI();
  updateOwnerInfoUI();
}

bootstrap();
