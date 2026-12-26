/**
 * Tab 3: Workout & 3-Stage Planner View + Planner Pop-up Form Bindings.
 * Integrates user Activity Level, IF protocol, and Meal Count into
 * rest duration, workout timing, fueling guidance, and recommended days/stage.
 */

import { CONSTRAINT_LABELS, EQUIPMENT_LABELS, STAGE_META } from '../data/exercises.js';
import { persistStateToCloud } from '../services/firebaseService.js';
import {
  buildAllStagePlans,
  buildStagePlan,
  ensureWorkoutPlansExist,
  getWorkoutProfileGuidance,
} from '../services/workoutEngine.js';
import { appStore } from '../store/appState.js';
import { closePlannerModal } from '../ui/modal.js';
import { startTimer } from '../ui/timer.js';
import { showToast } from '../ui/toast.js';
import { escapeHtml } from '../utils/format.js';

let onWorkoutMutated = () => {};

export function syncDesignerInputsFromStage(stageNum) {
  const plan = appStore.state?.workoutPlans?.[stageNum];
  if (!plan || !plan.config) return;

  document.querySelectorAll('input[name="planner_eq"]').forEach((el) => {
    el.checked = plan.config.equipment.includes(el.value);
  });
  document.querySelectorAll('input[name="planner_limit"]').forEach((el) => {
    el.checked = plan.config.constraints.includes(el.value);
  });

  const daysEl = document.getElementById('planner-days');
  const stageEl = document.getElementById('planner-target-stage');
  if (daysEl) daysEl.value = String(plan.config.days);
  if (stageEl) stageEl.value = String(stageNum);

  const guidance = getWorkoutProfileGuidance(appStore.state?.profile);
  const hintText = document.getElementById('planner-profile-hint-text');
  if (hintText) {
    hintText.innerHTML = `<strong>โปรไฟล์ปัจจุบัน:</strong> ${escapeHtml(guidance.activityShortLabel)} • ${escapeHtml(guidance.ifShortLabel)} (${guidance.meals} มื้อ) → แนะนำ <strong>${guidance.recommendedDays} วัน/สัปดาห์</strong> • ระยะที่ <strong>${guidance.recommendedStage}</strong>${guidance.restBonusSec > 0 ? ` • พักเพิ่ม +${guidance.restBonusSec} วิ` : ''}`;
  }
}

function getDesignerFormConfig() {
  const guidance = getWorkoutProfileGuidance(appStore.state?.profile);
  return {
    equipment: [...document.querySelectorAll('input[name="planner_eq"]:checked')].map(
      (el) => el.value
    ),
    constraints: [...document.querySelectorAll('input[name="planner_limit"]:checked')].map(
      (el) => el.value
    ),
    days: parseInt(document.getElementById('planner-days').value, 10) || 4,
    restBonusSec: guidance.restBonusSec,
  };
}

export function renderWorkout() {
  const state = appStore.state;
  if (!state) return;

  ensureWorkoutPlansExist(state);

  const guidance = getWorkoutProfileGuidance(state.profile);
  const viewStage = state.viewingWorkoutStage || 1;
  const activeStage = state.activeWorkoutStage || 1;
  const plan = state.workoutPlans[viewStage];
  const meta = STAGE_META[viewStage];
  const effectiveRestSec = meta.restSec + guidance.restBonusSec;

  // Stage Switcher Buttons
  const switcher = document.getElementById('stage-switcher-grid');
  switcher.innerHTML = '';

  [1, 2, 3].forEach((num) => {
    const m = STAGE_META[num];
    const p = state.workoutPlans[num];
    const isViewing = num === viewStage;
    const isActive = num === activeStage;
    const stageRest = m.restSec + guidance.restBonusSec;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `p-3 rounded-2xl border text-left transition ${
      isViewing
        ? 'border-2 border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 text-slate-700 dark:text-slate-300 hover:border-emerald-500/50'
    }`;
    btn.innerHTML = `
      <div class="flex items-center justify-between gap-1">
        <span class="text-xs font-bold">${m.short}</span>
        ${isActive ? '<span class="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500 text-slate-950">กำลังฝึก</span>' : ''}
      </div>
      <div class="text-[11px] opacity-80 mt-0.5">${p?.config?.days || 4} วัน • ${m.sets} เซ็ต • พัก ${stageRest} วิ</div>
    `;
    btn.onclick = () => {
      state.viewingWorkoutStage = num;
      state.selectedWorkoutDayIdx = 0;
      syncDesignerInputsFromStage(num);
      persistStateToCloud();
      renderWorkout();
    };
    switcher.appendChild(btn);
  });

  // Stage Header & Badges
  document.getElementById('w-stage-title').textContent = meta.title;
  document.getElementById('w-stage-meta').textContent =
    `${meta.weeks} • ${meta.sets} เซ็ต • พัก ${effectiveRestSec} วิ${guidance.restBonusSec > 0 ? ` (เพิ่ม +${guidance.restBonusSec} วิสำหรับ ${guidance.ifShortLabel})` : ''} • ${meta.rir} • ${meta.duration}`;
  document
    .getElementById('w-stage-active-pill')
    .classList.toggle('hidden', viewStage !== activeStage);
  document
    .getElementById('btn-set-active-stage')
    .classList.toggle('hidden', viewStage === activeStage);

  const badgesEl = document.getElementById('w-stage-badges');
  badgesEl.innerHTML = '';
  (plan.config.equipment || []).forEach((eq) => {
    const sp = document.createElement('span');
    sp.className =
      'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700';
    sp.textContent = EQUIPMENT_LABELS[eq] || eq;
    badgesEl.appendChild(sp);
  });
  (plan.config.constraints || []).forEach((lim) => {
    const sp = document.createElement('span');
    sp.className =
      'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20';
    sp.textContent = CONSTRAINT_LABELS[lim] || lim;
    badgesEl.appendChild(sp);
  });

  // Profile-Synced Timing & IF Fueling Banner
  const profileBanner = document.getElementById('w-profile-sync-banner');
  if (profileBanner) {
    profileBanner.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-2">
        <strong class="text-cyan-700 dark:text-cyan-300">แผนฝึกที่ปรับตามระดับกิจกรรม &amp; โภชนาการของคุณ</strong>
        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/80 dark:bg-slate-900 border border-cyan-500/30 text-cyan-700 dark:text-cyan-300">
          ${escapeHtml(guidance.activityShortLabel)} • ${escapeHtml(guidance.ifShortLabel)} (${guidance.meals} มื้อ)
        </span>
      </div>
      <p class="text-[11px] leading-relaxed"><strong>จังหวะการฝึก:</strong> ${escapeHtml(guidance.workoutTiming)}</p>
      <p class="text-[11px] leading-relaxed"><strong>การจัดมื้ออาหารรอบการฝึก:</strong> ${escapeHtml(guidance.fuelingTip)}</p>
    `;
  }

  // Excluded Exercises Safety Banner
  const exBanner = document.getElementById('w-excluded-banner');
  if (plan.excluded && plan.excluded.length > 0) {
    exBanner.classList.remove('hidden');
    exBanner.innerHTML = `<strong>ตัดท่าที่เสี่ยงต่อข้อจำกัดออกอัตโนมัติ (${plan.excluded.length} ท่า):</strong> ${escapeHtml(plan.excluded.join(', '))}`;
  } else {
    exBanner.classList.add('hidden');
  }

  // Day Selector Tabs
  const dayIdx = Math.min(state.selectedWorkoutDayIdx || 0, plan.schedule.length - 1);
  state.selectedWorkoutDayIdx = dayIdx;

  const dayTabs = document.getElementById('w-day-tabs');
  dayTabs.innerHTML = '';
  plan.schedule.forEach((day, idx) => {
    const sel = idx === dayIdx;
    const doneCnt = day.exercises.filter(
      (ex) => plan.checked && plan.checked[`${day.id}_${ex.id}`]
    ).length;
    const allDone = day.exercises.length > 0 && doneCnt === day.exercises.length;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `shrink-0 whitespace-nowrap min-w-[116px] p-2.5 rounded-2xl border text-left transition ${
      sel
        ? 'border-2 border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 text-slate-700 dark:text-slate-300 hover:border-emerald-500/60'
    }`;
    btn.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-bold">${escapeHtml(day.short)}</span>
        <span class="text-[10px] font-bold ${allDone ? 'text-emerald-500' : 'opacity-65'}">${doneCnt}/${day.exercises.length}</span>
      </div>
      <div class="text-[11px] opacity-80 truncate max-w-[130px] mt-0.5">${escapeHtml(day.title)}</div>
    `;
    btn.onclick = () => {
      state.selectedWorkoutDayIdx = idx;
      persistStateToCloud();
      renderWorkout();
    };
    dayTabs.appendChild(btn);
  });

  // Active Day Exercise Checklist
  const curDay = plan.schedule[dayIdx];
  const doneDayCnt = curDay.exercises.filter(
    (ex) => plan.checked && plan.checked[`${curDay.id}_${ex.id}`]
  ).length;

  document.getElementById('w-current-day-title').textContent = `${curDay.short}: ${curDay.title}`;
  document.getElementById('w-current-day-sub').textContent =
    `เป้าหมายระยะนี้: ${meta.sets} เซ็ต • พักระหว่างเซ็ต ${effectiveRestSec} วินาที`;
  document.getElementById('w-current-day-progress').textContent =
    `${doneDayCnt}/${curDay.exercises.length} ท่าเสร็จแล้ว`;

  const list = document.getElementById('w-exercise-list');
  list.innerHTML = '';

  curDay.exercises.forEach((ex) => {
    const checkKey = `${curDay.id}_${ex.id}`;
    const checked = Boolean(plan.checked && plan.checked[checkKey]);

    const card = document.createElement('div');
    card.className = `p-3.5 rounded-2xl border transition ${
      checked
        ? 'border-emerald-500/50 bg-emerald-500/5'
        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850'
    }`;
    card.innerHTML = `
      <div class="flex items-start justify-between gap-3">
        <label class="flex items-start gap-3 cursor-pointer flex-1">
          <input type="checkbox" ${checked ? 'checked' : ''} class="mt-1 w-4 h-4 accent-emerald-500 rounded shrink-0" />
          <div>
            <div class="text-sm font-bold ${checked ? 'line-through text-slate-400' : ''}">${escapeHtml(ex.name)}</div>
            <div class="text-xs text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">${meta.sets} เซ็ต × ${escapeHtml(ex.reps)}</div>
          </div>
        </label>
        <button type="button" class="btn-quick-rest px-2.5 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-600 dark:text-cyan-400 text-[11px] font-bold shrink-0">จับเวลาพัก (${effectiveRestSec} วิ)</button>
      </div>
      <details class="mt-2.5">
        <summary class="text-[11px] font-semibold text-slate-500 dark:text-slate-400 cursor-pointer hover:text-emerald-500">ดูเทคนิคและจุดโฟกัส</summary>
        <p class="mt-1.5 text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200/70 dark:border-slate-800">${escapeHtml(ex.cue)}</p>
      </details>
    `;

    card.querySelector('input[type="checkbox"]').onchange = (e) => {
      if (!plan.checked) plan.checked = {};
      plan.checked[checkKey] = e.target.checked;
      persistStateToCloud();
      renderWorkout();
      onWorkoutMutated();
    };
    card.querySelector('.btn-quick-rest').onclick = () => startTimer(effectiveRestSec);
    list.appendChild(card);
  });
}

export function initWorkoutEvents({ onChange }) {
  onWorkoutMutated = onChange || (() => {});

  document.getElementById('btn-apply-profile-days')?.addEventListener('click', () => {
    const guidance = getWorkoutProfileGuidance(appStore.state?.profile);
    const daysEl = document.getElementById('planner-days');
    const stageEl = document.getElementById('planner-target-stage');
    if (daysEl) daysEl.value = String(guidance.recommendedDays);
    if (stageEl) stageEl.value = String(guidance.recommendedStage);
    showToast(
      `เลือกค่าแนะนำจากโปรไฟล์แล้ว (${guidance.recommendedDays} วัน/สัปดาห์ • ระยะที่ ${guidance.recommendedStage})`
    );
  });

  document.getElementById('btn-generate-all-stages')?.addEventListener('click', () => {
    const state = appStore.state;
    if (!state) return;
    const cfg = getDesignerFormConfig();
    state.workoutPlans = buildAllStagePlans(cfg);
    state.selectedWorkoutDayIdx = 0;
    persistStateToCloud();
    closePlannerModal();
    renderWorkout();
    onWorkoutMutated();
    showToast(`สร้างแผนฝึกครบทั้ง 3 ระยะ (${cfg.days} วัน/สัปดาห์) เรียบร้อยแล้ว!`);
  });

  document.getElementById('btn-generate-single-stage')?.addEventListener('click', () => {
    const state = appStore.state;
    if (!state) return;
    ensureWorkoutPlansExist(state);
    const stageNum = parseInt(document.getElementById('planner-target-stage').value, 10) || 1;
    const cfg = getDesignerFormConfig();
    state.workoutPlans[stageNum] = buildStagePlan(stageNum, cfg);
    state.viewingWorkoutStage = stageNum;
    state.selectedWorkoutDayIdx = 0;
    persistStateToCloud();
    closePlannerModal();
    renderWorkout();
    onWorkoutMutated();
    showToast(`อัปเดตแผนฝึกเฉพาะระยะที่ ${stageNum} เรียบร้อยแล้ว!`);
  });

  document.getElementById('btn-set-active-stage')?.addEventListener('click', () => {
    const state = appStore.state;
    if (!state) return;
    state.activeWorkoutStage = state.viewingWorkoutStage || 1;
    persistStateToCloud();
    renderWorkout();
    onWorkoutMutated();
    showToast(`ตั้งระยะที่ ${state.activeWorkoutStage} เป็นระยะที่กำลังฝึกอยู่แล้ว!`);
  });

  document.getElementById('btn-reset-stage-checks')?.addEventListener('click', () => {
    const state = appStore.state;
    if (!state) return;
    const s = state.viewingWorkoutStage || 1;
    if (state.workoutPlans?.[s]) {
      state.workoutPlans[s].checked = {};
      persistStateToCloud();
      renderWorkout();
      onWorkoutMutated();
      showToast(`ล้างเช็กลิสต์ระยะที่ ${s} เรียบร้อยแล้ว`);
    }
  });
}
