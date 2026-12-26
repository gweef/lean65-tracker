/**
 * Tab 5: Smart Auto-Planner Goals View.
 * Allows adjusting profile inputs (including concrete activity level, meal count, and IF mode)
 * and recalculating BMR, TDEE, macros, meal schedule, roadmap, and optionally workout plans.
 */

import { getActivityMeta, normalizeProfile } from '../data/profiles.js';
import { persistStateToCloud } from '../services/firebaseService.js';
import { computeNutritionPlan } from '../services/nutritionEngine.js';
import { syncWorkoutPlansWithProfile } from '../services/workoutEngine.js';
import { appStore } from '../store/appState.js';
import { showToast } from '../ui/toast.js';
import { renderNutritionPreviewCards } from './onboardingView.js';

function readCalcForm() {
  return normalizeProfile({
    gender: document.getElementById('c-gender').value,
    age: Number(document.getElementById('c-age').value) || 24,
    height: Number(document.getElementById('c-height').value) || 165,
    startWeight: Number(document.getElementById('c-start-w').value) || 80,
    targetWeight: Number(document.getElementById('c-target-w').value) || 63,
    startWaist: Number(document.getElementById('c-waist').value) || 95,
    activity: Number(document.getElementById('c-activity').value) || 1.375,
    goalMode: document.getElementById('c-goal-mode').value || 'cut_std',
    meals: Number(document.getElementById('c-meals').value) || 2,
    ifMode: document.getElementById('c-if-mode')?.value || 'none',
  });
}

export function renderCalcPreview() {
  const profile = readCalcForm();
  const descEl = document.getElementById('c-activity-desc');
  if (descEl) descEl.textContent = getActivityMeta(profile.activity).detail;
  renderNutritionPreviewCards('calc-preview-grid', profile, 'calc-plan-summary');
}

export function syncCalcInputs() {
  const profile = normalizeProfile(appStore.state?.profile);
  if (!profile) return;

  document.getElementById('c-gender').value = profile.gender;
  document.getElementById('c-age').value = profile.age;
  document.getElementById('c-height').value = profile.height;
  document.getElementById('c-start-w').value = profile.startWeight;
  document.getElementById('c-target-w').value = profile.targetWeight;
  document.getElementById('c-waist').value = profile.startWaist;
  document.getElementById('c-activity').value = String(profile.activity);
  document.getElementById('c-goal-mode').value = profile.goalMode;
  document.getElementById('c-meals').value = String(profile.meals);
  const ifSel = document.getElementById('c-if-mode');
  if (ifSel) ifSel.value = profile.ifMode;

  renderCalcPreview();
}

export function initGoalsEvents({ onUpdated }) {
  const form = document.getElementById('calc-form');
  if (!form) return;

  form.addEventListener('input', renderCalcPreview);
  form.addEventListener('change', renderCalcPreview);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!appStore.state) return;

    const btn = document.getElementById('btn-calc-submit');
    btn.disabled = true;
    btn.textContent = 'กำลังบันทึกเป้าหมายลงคลาวด์...';

    try {
      const profile = readCalcForm();
      appStore.state.profile = profile;
      appStore.state.targets = computeNutritionPlan(profile);
      appStore.state.onboarded = true;

      const shouldSyncWorkout = document.getElementById('c-sync-workout')?.checked ?? true;
      if (shouldSyncWorkout) {
        syncWorkoutPlansWithProfile(appStore.state, { resetActiveStage: true });
      }

      const ok = await persistStateToCloud({ forceImmediate: true });
      onUpdated?.();
      showToast(
        ok
          ? shouldSyncWorkout
            ? 'อัปเดตเป้าหมาย โภชนาการ และตารางฝึกตามระดับกิจกรรม/IF เรียบร้อยแล้ว!'
            : 'อัปเดตและบันทึกเป้าหมายลงคลาวด์เรียบร้อยแล้ว!'
          : 'อัปเดตในเครื่องแล้ว (แต่บันทึกคลาวด์ไม่สำเร็จ กรุณาเช็ก Rules)',
        ok ? 'success' : 'warning'
      );
    } finally {
      btn.disabled = false;
      btn.textContent = 'บันทึกเป้าหมายและอัปเดตทั้งแอปทันที';
    }
  });
}
