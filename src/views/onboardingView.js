/**
 * New-User Onboarding View & Reusable Nutrition/Workout Preview Renderer.
 */

import { getActivityMeta, normalizeProfile } from '../data/profiles.js';
import {
  persistQuickFoodsToCloud,
  persistStateToCloud,
} from '../services/firebaseService.js';
import { computeNutritionPlan } from '../services/nutritionEngine.js';
import { syncWorkoutPlansWithProfile } from '../services/workoutEngine.js';
import { appStore } from '../store/appState.js';
import { showToast } from '../ui/toast.js';
import { escapeHtml, todayStr } from '../utils/format.js';

/**
 * Renders the 4 live nutrition summary preview cards and optional strategy summary
 * (suggested meal timing inside the IF window + recommended workout schedule).
 * Reused by both OnboardingView and GoalsView (Smart Auto-Planner).
 */
export function renderNutritionPreviewCards(containerId, rawProfile, summaryContainerId = null) {
  const profile = normalizeProfile(rawProfile);
  const t = computeNutritionPlan(profile);
  const grid = document.getElementById(containerId);
  if (!grid) return;

  const perMealAvg = Math.round(t.kcal / t.meals);
  const ifBadge = t.ifMode === 'none' ? 'ไม่ทำ IF' : t.ifShortLabel;

  grid.innerHTML = `
    <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800">
      <div class="text-[10px] text-slate-500">BMI / BMR / TDEE</div>
      <div class="text-xs sm:text-sm font-bold mt-0.5">${t.bmi} • ${t.bmr}/${t.tdee}</div>
    </div>
    <div class="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30">
      <div class="text-[10px] text-emerald-600 dark:text-emerald-400">แคลอรี/วัน (${t.meals} มื้อ • ${escapeHtml(ifBadge)})</div>
      <div class="text-xs sm:text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">${t.kcal} (~${perMealAvg}/มื้อ)</div>
    </div>
    <div class="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/30">
      <div class="text-[10px] text-cyan-600 dark:text-cyan-400">โปรตีน / คาร์บ / ไขมัน</div>
      <div class="text-xs sm:text-sm font-bold text-cyan-600 dark:text-cyan-400 mt-0.5">P ${t.pro} • C ${t.carb} • F ${t.fat} ก.</div>
    </div>
    <div class="p-3 rounded-2xl bg-violet-500/10 border border-violet-500/30">
      <div class="text-[10px] text-violet-600 dark:text-violet-400">คาดการณ์ถึงเป้า</div>
      <div class="text-xs sm:text-sm font-bold text-violet-600 dark:text-violet-400 mt-0.5">${escapeHtml(t.etaDate)} ${t.weeks > 0 ? `(~${t.weeks} วิค)` : ''}</div>
    </div>
  `;

  if (!summaryContainerId) return;
  const summaryEl = document.getElementById(summaryContainerId);
  if (!summaryEl) return;

  const wRec = t.workoutRecommendation;
  const mealPillsHtml = (t.mealSchedule || [])
    .map(
      (m) => `
        <span class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px]">
          <strong class="text-emerald-600 dark:text-emerald-400">มื้อ ${m.meal}</strong>
          <span class="text-slate-500">${escapeHtml(m.time)}</span>
          <span class="font-semibold">${m.kcal} kcal</span>
          <span class="text-cyan-600 dark:text-cyan-400">(P ${m.pro}g)</span>
        </span>
      `
    )
    .join('');

  summaryEl.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <span class="font-bold text-slate-800 dark:text-slate-100">แผนโภชนาการ &amp; แผนฝึกอัตโนมัติจากข้อมูลของคุณ</span>
      <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">
        ฝึกแนะนำ ${wRec.days} วัน/สัปดาห์ • ระยะที่ ${wRec.stage} (${escapeHtml(wRec.duration)})
      </span>
    </div>
    <p class="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">${escapeHtml(t.mealPacingNote)}</p>
    <div class="flex flex-wrap gap-1.5 pt-0.5">${mealPillsHtml}</div>
    <p class="text-[11px] text-cyan-700 dark:text-cyan-300 pt-1">
      <strong>ช่วงเวลาฝึกที่เหมาะกับ ${escapeHtml(ifBadge)}:</strong> ${escapeHtml(wRec.timingTip)}
    </p>
  `;
}

function readOnboardingForm() {
  return normalizeProfile({
    gender: document.getElementById('ob-gender').value,
    age: Number(document.getElementById('ob-age').value) || 24,
    height: Number(document.getElementById('ob-height').value) || 165,
    startWeight: Number(document.getElementById('ob-start-w').value) || 80,
    targetWeight: Number(document.getElementById('ob-target-w').value) || 63,
    startWaist: Number(document.getElementById('ob-waist').value) || 95,
    activity: Number(document.getElementById('ob-activity').value) || 1.375,
    goalMode: document.getElementById('ob-goal-mode').value || 'cut_std',
    meals: Number(document.getElementById('ob-meals').value) || 2,
    ifMode: document.getElementById('ob-if-mode')?.value || '16_8',
  });
}

export function renderOnboardingPreview() {
  const profile = readOnboardingForm();
  const descEl = document.getElementById('ob-activity-desc');
  if (descEl) descEl.textContent = getActivityMeta(profile.activity).detail;
  renderNutritionPreviewCards('ob-preview-grid', profile, 'ob-plan-summary');
}

export function initOnboardingEvents({ onOnboardComplete }) {
  const form = document.getElementById('onboarding-form');
  if (!form) return;

  form.addEventListener('input', renderOnboardingPreview);
  form.addEventListener('change', renderOnboardingPreview);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('btn-ob-submit');
    btn.disabled = true;
    btn.textContent = 'กำลังบันทึกแผนลงฐานข้อมูล...';

    try {
      const profile = readOnboardingForm();
      appStore.state.profile = profile;
      appStore.state.targets = computeNutritionPlan(profile);
      appStore.state.onboarded = true;
      appStore.state.checkins = [
        {
          id: `ci_${Date.now()}`,
          date: todayStr(),
          weight: profile.startWeight,
          waist: profile.startWaist,
          note: 'น้ำหนักเริ่มต้น',
        },
      ];
      // Build workout plans tailored to the user's Activity Level + IF protocol
      syncWorkoutPlansWithProfile(appStore.state, { resetActiveStage: true });

      const [ok] = await Promise.all([
        persistStateToCloud({ forceImmediate: true }),
        persistQuickFoodsToCloud({ forceImmediate: true }),
      ]);
      onOnboardComplete?.();
      showToast(
        ok
          ? 'สร้างและบันทึกแผนลงคลาวด์เรียบร้อยแล้ว!'
          : 'สร้างแผนแล้ว (แต่บันทึกคลาวด์ไม่สำเร็จ กรุณาเช็ก Rules)',
        ok ? 'success' : 'warning'
      );
    } finally {
      btn.disabled = false;
      btn.textContent = 'คำนวณแผนและเริ่มใช้งานทันที';
    }
  });
}
