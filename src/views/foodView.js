/**
 * Tab 2: Food & AI Nutrition Tracker View.
 * Displays separated Meal Count & IF Protocol schedule, per-meal calorie/protein targets,
 * Gemini AI analysis (with user IF/activity context), budget quick-add, manual form, and cheat meal counter.
 */

import { BUDGET_FOODS } from '../data/foods.js';
import { getIfMeta } from '../data/profiles.js';
import { persistStateToCloud } from '../services/firebaseService.js';
import { analyzeFoodWithGemini } from '../services/geminiService.js';
import { appStore } from '../store/appState.js';
import { openSettingsModal } from '../ui/modal.js';
import { showToast } from '../ui/toast.js';
import { escapeHtml, todayStr } from '../utils/format.js';
import { resizeImageFileToJpeg } from '../utils/image.js';

let onMealsMutated = () => {};

function populateMealSelects() {
  const n = appStore.state?.profile?.meals || 2;
  const schedule = appStore.state?.targets?.mealSchedule || [];
  if (appStore.quickSelectedMeal > n) appStore.quickSelectedMeal = 1;

  ['ai-res-meal', 'mf-meal'].forEach((id) => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const prevVal = sel.value;
    sel.innerHTML = '';
    for (let i = 1; i <= n; i += 1) {
      const opt = document.createElement('option');
      const timeHint = schedule[i - 1]?.time ? ` (${schedule[i - 1].time})` : '';
      opt.value = String(i);
      opt.textContent = `มื้อที่ ${i}${timeHint}`;
      sel.appendChild(opt);
    }
    if (prevVal && Number(prevVal) <= n) sel.value = prevVal;
  });

  const pills = document.getElementById('quick-meal-pills');
  if (!pills) return;
  pills.innerHTML = '';
  for (let i = 1; i <= n; i += 1) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${
      appStore.quickSelectedMeal === i
        ? 'bg-emerald-500 text-slate-950'
        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300'
    }`;
    btn.textContent = `มื้อ ${i}`;
    btn.onclick = () => {
      appStore.quickSelectedMeal = i;
      populateMealSelects();
    };
    pills.appendChild(btn);
  }
}

export function addFoodEntry(entry) {
  const state = appStore.state;
  if (!state) return;

  const dateKey = document.getElementById('food-date-input')?.value || todayStr();
  if (!state.mealsByDate) state.mealsByDate = {};
  if (!state.mealsByDate[dateKey]) state.mealsByDate[dateKey] = [];

  state.mealsByDate[dateKey].push({
    id: `f_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    ...entry,
  });

  persistStateToCloud();
  renderFood();
  onMealsMutated();
  showToast(`เพิ่ม "${entry.name}" ลงมื้อที่ ${entry.meal} แล้ว`);
}

export function renderFood() {
  const state = appStore.state;
  if (!state || !state.profile || !state.targets) return;

  populateMealSelects();

  const dateKey = document.getElementById('food-date-input')?.value || todayStr();
  const items = state.mealsByDate?.[dateKey] || [];
  const t = state.targets;
  const n = state.profile.meals || 2;
  const ifMeta = getIfMeta(state.profile.ifMode);

  // Header & Strategy Banner (separated Meal Count + IF Protocol)
  document.getElementById('food-daily-title').textContent = `บันทึกอาหาร ${n} มื้อ/วัน`;

  const ifBadgeEl = document.getElementById('food-if-badge');
  if (ifBadgeEl) {
    ifBadgeEl.textContent =
      ifMeta.value === 'none'
        ? 'ไม่ทำ IF (กินตามเวลาปกติ)'
        : `${ifMeta.shortLabel} • ช่วงกิน ${ifMeta.windowText}`;
  }

  const strategyEl = document.getElementById('food-strategy-banner');
  if (strategyEl) {
    strategyEl.innerHTML = `
      <strong class="text-emerald-600 dark:text-emerald-400">แนวทางจัดมื้อตามแผนของคุณ:</strong>
      ${escapeHtml(t.mealPacingNote || '')}
      <span class="block text-[11px] opacity-80 mt-0.5">${escapeHtml(ifMeta.nutritionTip)}</span>
    `;
  }

  const sum = items.reduce(
    (acc, m) => ({
      kcal: acc.kcal + (m.kcal || 0),
      pro: acc.pro + (m.pro || 0),
      carb: acc.carb + (m.carb || 0),
      fat: acc.fat + (m.fat || 0),
    }),
    { kcal: 0, pro: 0, carb: 0, fat: 0 }
  );

  document.getElementById('f-sum-kcal').textContent = `${sum.kcal} / ${t.kcal}`;
  document.getElementById('f-bar-kcal').style.width =
    `${Math.min(100, Math.round((sum.kcal / t.kcal) * 100))}%`;
  document.getElementById('f-sum-pro').textContent = `${sum.pro} / ${t.pro}`;
  document.getElementById('f-bar-pro').style.width =
    `${Math.min(100, Math.round((sum.pro / t.pro) * 100))}%`;
  document.getElementById('f-sum-carb').textContent = `${sum.carb} / ${t.carb}`;
  document.getElementById('f-bar-carb').style.width =
    `${Math.min(100, Math.round((sum.carb / t.carb) * 100))}%`;
  document.getElementById('f-sum-fat').textContent = `${sum.fat} / ${t.fat}`;
  document.getElementById('f-bar-fat').style.width =
    `${Math.min(100, Math.round((sum.fat / t.fat) * 100))}%`;
  document.getElementById('cheat-count-text').textContent = `${state.cheatCount || 0}/2`;

  // Daily Meals Grid with Per-Meal Timing & Target Hints
  const container = document.getElementById('food-meals-container');
  container.innerHTML = '';
  const schedule = t.mealSchedule || [];

  for (let mNum = 1; mNum <= n; mNum += 1) {
    const mealItems = items.filter((it) => Number(it.meal || 1) === mNum);
    const mKcal = mealItems.reduce((s, it) => s + (it.kcal || 0), 0);
    const mPro = mealItems.reduce((s, it) => s + (it.pro || 0), 0);
    const planMeal = schedule[mNum - 1];

    const box = document.createElement('div');
    box.className =
      'p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-850 border border-slate-200/70 dark:border-slate-800 space-y-2';
    box.innerHTML = `
      <div class="flex justify-between items-start gap-2 pb-1.5 border-b border-slate-200/70 dark:border-slate-800">
        <div class="min-w-0">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="text-xs font-bold">มื้อที่ ${mNum}</span>
            ${planMeal ? `<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-cyan-500/15 text-cyan-600 dark:text-cyan-400">${escapeHtml(planMeal.time)}</span>` : ''}
          </div>
          ${planMeal ? `<div class="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">${escapeHtml(planMeal.role)}</div>` : ''}
        </div>
        <div class="text-right shrink-0">
          <div class="text-xs font-bold text-emerald-500">${mKcal}${planMeal ? ` / ${planMeal.kcal}` : ''} kcal</div>
          ${planMeal ? `<div class="text-[10px] text-cyan-600 dark:text-cyan-400">P ${mPro}/${planMeal.pro}g</div>` : ''}
        </div>
      </div>
      <div class="space-y-1.5 meal-list"></div>
    `;

    const listEl = box.querySelector('.meal-list');
    if (mealItems.length === 0) {
      listEl.innerHTML =
        '<div class="text-[11px] text-slate-400 py-2 text-center">ยังไม่มีรายการอาหาร</div>';
    } else {
      mealItems.forEach((it) => {
        const row = document.createElement('div');
        row.className =
          'flex items-center justify-between gap-2 bg-white dark:bg-slate-900 p-2 rounded-xl border border-slate-200/60 dark:border-slate-800 text-xs';
        row.innerHTML = `
          <div class="min-w-0">
            <div class="font-semibold truncate">${escapeHtml(it.name)}</div>
            <div class="text-[10px] text-slate-500">${it.kcal} kcal • P ${it.pro}g • C ${it.carb}g • F ${it.fat}g</div>
          </div>
          <button type="button" class="text-rose-500 hover:bg-rose-500/10 px-2 py-1 rounded-lg text-[10px] font-bold shrink-0">ลบ</button>
        `;
        row.querySelector('button').onclick = () => {
          state.mealsByDate[dateKey] = items.filter((x) => x.id !== it.id);
          persistStateToCloud();
          renderFood();
          onMealsMutated();
        };
        listEl.appendChild(row);
      });
    }
    container.appendChild(box);
  }

  // Quick Budget Foods Grid
  const qGrid = document.getElementById('quick-food-grid');
  qGrid.innerHTML = '';
  BUDGET_FOODS.forEach((food) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className =
      'p-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 hover:border-emerald-500 text-left transition';
    btn.innerHTML = `
      <div class="text-xs font-bold line-clamp-1">${escapeHtml(food.name)}</div>
      <div class="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">${food.kcal} kcal <span class="text-slate-500 font-normal">• P ${food.pro}g C ${food.carb}g F ${food.fat}g</span></div>
    `;
    btn.onclick = () => addFoodEntry({ ...food, meal: appStore.quickSelectedMeal });
    qGrid.appendChild(btn);
  });
}

export function initFoodEvents({ onChange }) {
  onMealsMutated = onChange || (() => {});

  document.getElementById('food-date-input')?.addEventListener('change', renderFood);

  // Manual food entry
  document.getElementById('manual-food-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    addFoodEntry({
      name: document.getElementById('mf-name').value.trim(),
      meal: Number(document.getElementById('mf-meal').value || 1),
      kcal: Number(document.getElementById('mf-kcal').value) || 0,
      pro: Number(document.getElementById('mf-pro').value) || 0,
      carb: Number(document.getElementById('mf-carb').value) || 0,
      fat: Number(document.getElementById('mf-fat').value) || 0,
    });
    e.target.reset();
  });

  // Cheat meal controls
  document.getElementById('btn-cheat-plus')?.addEventListener('click', () => {
    if (!appStore.state) return;
    appStore.state.cheatCount = (appStore.state.cheatCount || 0) + 1;
    persistStateToCloud();
    renderFood();
    onMealsMutated();
  });

  document.getElementById('btn-cheat-minus')?.addEventListener('click', () => {
    if (!appStore.state) return;
    appStore.state.cheatCount = Math.max(0, (appStore.state.cheatCount || 0) - 1);
    persistStateToCloud();
    renderFood();
    onMealsMutated();
  });

  document.getElementById('btn-cheat-reset')?.addEventListener('click', () => {
    if (!appStore.state) return;
    appStore.state.cheatCount = 0;
    persistStateToCloud();
    renderFood();
    onMealsMutated();
    showToast('รีเซ็ตโควตา Cheat Meal แล้ว');
  });

  // AI photo upload & auto-resize
  document.getElementById('ai-food-photo')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { dataUrl, base64, mimeType } = await resizeImageFileToJpeg(file, 1024, 0.82);
      appStore.aiPhotoBase64 = base64;
      appStore.aiPhotoMime = mimeType;

      const preview = document.getElementById('ai-photo-preview');
      preview.src = dataUrl;
      preview.classList.remove('hidden');
      document.getElementById('btn-clear-photo').classList.remove('hidden');
      document.getElementById('ai-photo-placeholder').classList.add('hidden');
    } catch (err) {
      showToast(err.message || 'ไม่สามารถโหลดรูปภาพได้', 'error');
    }
  });

  document.getElementById('btn-clear-photo')?.addEventListener('click', () => {
    appStore.aiPhotoBase64 = null;
    document.getElementById('ai-food-photo').value = '';
    document.getElementById('ai-photo-preview').classList.add('hidden');
    document.getElementById('btn-clear-photo').classList.add('hidden');
    document.getElementById('ai-photo-placeholder').classList.remove('hidden');
  });

  // Gemini AI analysis trigger (passes profile for IF + activity-aware advice)
  document.getElementById('btn-analyze-ai')?.addEventListener('click', async () => {
    const promptText = document.getElementById('ai-food-prompt').value.trim();
    if (!promptText && !appStore.aiPhotoBase64) {
      showToast('กรุณาพิมพ์อธิบายอาหารหรือเลือกรูปภาพก่อนวิเคราะห์', 'warning');
      return;
    }

    const btn = document.getElementById('btn-analyze-ai');
    btn.disabled = true;
    btn.textContent = 'กำลังวิเคราะห์...';

    try {
      const result = await analyzeFoodWithGemini({
        promptText,
        imageBase64: appStore.aiPhotoBase64,
        imageMime: appStore.aiPhotoMime,
        profile: appStore.state?.profile || null,
      });

      document.getElementById('ai-res-name').value = result.name;
      document.getElementById('ai-res-kcal').value = result.kcal;
      document.getElementById('ai-res-pro').value = result.pro;
      document.getElementById('ai-res-carb').value = result.carb;
      document.getElementById('ai-res-fat').value = result.fat;
      document.getElementById('ai-res-advice').textContent = result.advice;
      document.getElementById('ai-result-box').classList.remove('hidden');
    } catch (err) {
      if (err.message === 'NO_API_KEY') {
        showToast('กรุณาใส่ Gemini API Key ในตั้งค่าก่อนใช้งาน', 'warning');
        openSettingsModal();
      } else {
        showToast(`ไม่สามารถเรียก Gemini AI ได้ (${err.message})`, 'error');
      }
    } finally {
      btn.disabled = false;
      btn.textContent = 'วิเคราะห์ด้วย AI';
    }
  });

  document.getElementById('btn-dismiss-ai')?.addEventListener('click', () => {
    document.getElementById('ai-result-box').classList.add('hidden');
  });

  document.getElementById('btn-add-ai-meal')?.addEventListener('click', () => {
    addFoodEntry({
      name: document.getElementById('ai-res-name').value.trim() || 'เมนู AI',
      meal: Number(document.getElementById('ai-res-meal').value || 1),
      kcal: Number(document.getElementById('ai-res-kcal').value) || 0,
      pro: Number(document.getElementById('ai-res-pro').value) || 0,
      carb: Number(document.getElementById('ai-res-carb').value) || 0,
      fat: Number(document.getElementById('ai-res-fat').value) || 0,
    });
    document.getElementById('ai-result-box').classList.add('hidden');
  });
}
