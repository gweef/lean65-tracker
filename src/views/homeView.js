/**
 * Tab 1: Home Overview View (KPIs, Daily Summary, Weekly Discipline, 4-Phase Roadmap).
 */

import { STAGE_META } from '../data/exercises.js';
import { getActivityMeta, getIfMeta } from '../data/profiles.js';
import { persistStateToCloud } from '../services/firebaseService.js';
import { appStore } from '../store/appState.js';
import { switchTab } from '../ui/navigation.js';
import { todayStr } from '../utils/format.js';

export function renderHome({ onSelectWorkoutDay } = {}) {
  const state = appStore.state;
  if (!state || !state.profile || !state.targets) return;

  const p = state.profile;
  const t = state.targets;
  const ifMeta = getIfMeta(p.ifMode);
  const actMeta = getActivityMeta(p.activity);

  const sorted = [...(state.checkins || [])].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  const prev = sorted[sorted.length - 2];

  const curW = latest ? latest.weight : p.startWeight;
  const curWaist = latest ? latest.waist : p.startWaist;
  const totalNeed = Math.max(0.1, p.startWeight - p.targetWeight);
  const lostSoFar = p.startWeight - curW;
  const pct = Math.max(0, Math.min(100, Math.round((lostSoFar / totalNeed) * 100)));

  // Top Weight KPIs
  document.getElementById('kpi-start-w').textContent = `${p.startWeight.toFixed(1)} กก.`;
  document.getElementById('kpi-current-w').textContent = `${curW.toFixed(1)} กก.`;
  document.getElementById('kpi-target-w').textContent = `${p.targetWeight.toFixed(1)} กก.`;
  document.getElementById('kpi-eta-text').textContent =
    `คาดการณ์ถึงเป้าหมาย: ${t.etaDate} ${t.weeks > 0 ? `(~${t.weeks} สัปดาห์)` : ''}`;
  document.getElementById('kpi-pct-text').textContent = `${pct}%`;
  document.getElementById('kpi-progress-bar').style.width = `${pct}%`;

  // Daily Nutrition Summary
  const todayMeals = state.mealsByDate?.[todayStr()] || [];
  const sumKcal = todayMeals.reduce((s, m) => s + (m.kcal || 0), 0);
  const sumPro = todayMeals.reduce((s, m) => s + (m.pro || 0), 0);

  document.getElementById('home-cal-text').textContent = `${sumKcal} / ${t.kcal} kcal`;
  document.getElementById('home-cal-bar').style.width =
    `${Math.min(100, Math.round((sumKcal / t.kcal) * 100))}%`;
  document.getElementById('home-meals-status').textContent =
    `บันทึกแล้ว ${todayMeals.length} รายการ • ${p.meals} มื้อ/วัน (${ifMeta.shortLabel})`;

  document.getElementById('home-pro-text').textContent = `${sumPro} / ${t.pro} ก.`;
  document.getElementById('home-pro-bar').style.width =
    `${Math.min(100, Math.round((sumPro / t.pro) * 100))}%`;
  document.getElementById('home-pro-tip').textContent =
    sumPro >= t.pro
      ? 'ยอดเยี่ยม! โปรตีนถึงเป้าแล้ว'
      : `ขาดอีก ${Math.max(0, t.pro - sumPro)} กรัม (~${Math.round(t.pro / p.meals)} ก./มื้อ)`;

  // Daily Workout Mission
  const activeStage = state.activeWorkoutStage || 1;
  const activePlan = state.workoutPlans?.[activeStage];
  const dayIdx = Math.min(
    state.selectedWorkoutDayIdx || 0,
    (activePlan?.schedule?.length || 1) - 1
  );
  const wDay = activePlan?.schedule?.[dayIdx];

  if (wDay) {
    const checks = activePlan.checked || {};
    const doneCnt = wDay.exercises.filter((ex) => checks[`${wDay.id}_${ex.id}`]).length;
    const wPct = Math.round((doneCnt / Math.max(1, wDay.exercises.length)) * 100);
    document.getElementById('home-workout-title').textContent =
      `ระยะที่ ${activeStage} • ${wDay.short}: ${wDay.title} (${doneCnt}/${wDay.exercises.length})`;
    document.getElementById('home-workout-pct').textContent = `${wPct}%`;
    document.getElementById('home-workout-bar').style.width = `${wPct}%`;
  }

  // Weekly Discipline Pills
  const pillsEl = document.getElementById('home-week-pills');
  pillsEl.innerHTML = '';
  let daysDone = 0;
  const totalDays = activePlan?.schedule?.length || 0;
  document.getElementById('home-week-workout-label').textContent =
    `วินัยการฝึก (ระยะที่ ${activeStage})`;

  (activePlan?.schedule || []).forEach((day, idx) => {
    const checks = activePlan.checked || {};
    const isDone =
      day.exercises.length > 0 && day.exercises.every((ex) => checks[`${day.id}_${ex.id}`]);
    if (isDone) daysDone += 1;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `flex-1 min-w-[52px] py-2 rounded-xl text-xs font-bold border transition ${
      isDone
        ? 'bg-emerald-500 text-slate-950 border-emerald-500'
        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-emerald-500'
    }`;
    btn.textContent = day.short;
    btn.onclick = () => {
      state.viewingWorkoutStage = activeStage;
      state.selectedWorkoutDayIdx = idx;
      persistStateToCloud();
      onSelectWorkoutDay?.();
      switchTab('workout');
    };
    pillsEl.appendChild(btn);
  });

  document.getElementById('home-week-workout-count').textContent = `${daysDone}/${totalDays} วัน`;
  document.getElementById('home-cheat-badge').textContent = `${state.cheatCount || 0} / 2 มื้อ`;
  document.getElementById('home-workout-stage-badge').textContent =
    `ระยะการฝึก: ${STAGE_META[activeStage]?.short || 'ระยะที่ 1'}`;

  // Weekly Delta & Coach Tip
  if (latest && prev) {
    const dW = (latest.weight - prev.weight).toFixed(1);
    const dWaist = (latest.waist - prev.waist).toFixed(1);
    document.getElementById('home-week-delta').textContent =
      `เทียบสัปดาห์ก่อน: น้ำหนัก ${Number(dW) > 0 ? '+' : ''}${dW} กก. • เอว ${Number(dWaist) > 0 ? '+' : ''}${dWaist} ซม.`;
    document.getElementById('home-coach-tip').textContent =
      Number(dW) <= -0.3
        ? `อัตราการลดไขมันดีเยี่ยม! รักษาแผน ${p.meals} มื้อ (${ifMeta.shortLabel}) และโปรตีน ${t.pro} ก./วัน ให้สม่ำเสมอครับ`
        : `น้ำหนักเริ่มนิ่ง ลองเช็กน้ำมันแฝงใน ${p.meals} มื้ออาหาร และคุมวินัยฝึกให้ครบตามแผน ${actMeta.shortLabel} ครับ`;
  } else {
    document.getElementById('home-coach-tip').textContent =
      `แผนของคุณ: ${p.meals} มื้อ (${ifMeta.shortLabel} ${ifMeta.value !== 'none' ? ifMeta.windowText : ''}) • ${ifMeta.workoutTiming}`;
  }

  // 4-Phase Roadmap
  const totalWaistLost = (p.startWaist - curWaist).toFixed(1);
  document.getElementById('home-total-summary').textContent =
    `ลดสะสม: ${lostSoFar.toFixed(1)} กก. • เอว: ${totalWaistLost} ซม.`;

  const grid = document.getElementById('home-roadmap-grid');
  grid.innerHTML = '';
  const step = (p.startWeight - p.targetWeight) / 4;
  const phaseTitles = [
    'เฟส 1: ปรับตัวสร้างนิสัย',
    'เฟส 2: ลดพุงช่วงต้น',
    'เฟส 3: ลีนกระชับกล้าม',
    'เฟส 4: สู่เป้าหมายถาวร',
  ];

  for (let i = 0; i < 4; i += 1) {
    const fromW = (p.startWeight - step * i).toFixed(1);
    const toW = (p.startWeight - step * (i + 1)).toFixed(1);
    const passed = curW <= Number(toW);
    const current = !passed && curW <= Number(fromW) + 0.1;

    const card = document.createElement('div');
    card.className = `p-3.5 rounded-2xl border ${
      passed
        ? 'border-emerald-500/40 bg-emerald-500/10'
        : current
          ? 'border-cyan-500 bg-cyan-500/10'
          : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850'
    }`;
    card.innerHTML = `
      <div class="flex items-center justify-between gap-1 mb-1">
        <span class="text-xs font-bold">${phaseTitles[i]}</span>
        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${
          passed
            ? 'bg-emerald-500 text-slate-950'
            : current
              ? 'bg-cyan-500 text-slate-950'
              : 'bg-slate-200 dark:bg-slate-800 text-slate-500'
        }">${passed ? 'ผ่านแล้ว' : current ? 'ระยะปัจจุบัน' : 'ถัดไป'}</span>
      </div>
      <div class="text-sm font-bold text-slate-900 dark:text-white">${fromW} → ${toW} กก.</div>
    `;
    grid.appendChild(card);
  }
}
