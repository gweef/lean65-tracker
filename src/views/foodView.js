/**
 * Tab 2: Food & AI Nutrition Tracker View.
 * Displays separated Meal Count & IF Protocol schedule, per-meal calorie/protein targets,
 * Gemini AI analysis (with user IF/activity context), customizable Quick Menu (add/delete/sync),
 * manual food form, and cheat meal counter.
 */

import { createDefaultQuickFoods } from '../data/foods.js';
import { getIfMeta } from '../data/profiles.js';
import {
  persistQuickFoodsToCloud,
  persistStateToCloud,
} from '../services/firebaseService.js';
import { analyzeFoodWithGemini } from '../services/geminiService.js';
import { appStore } from '../store/appState.js';
import { openSettingsModal } from '../ui/modal.js';
import { showToast } from '../ui/toast.js';
import { escapeHtml, todayStr } from '../utils/format.js';
import { resizeImageFileToJpeg } from '../utils/image.js';

let onMealsMutated = () => {};
let lastQuickFoodsSyncStatus = null;

/**
 * Initializes `state.quickFoods` with default budget Thai meals only if unset.
 * If the user deliberately deletes all items, `state.quickFoods` stays `[]`.
 */
export function ensureQuickFoodsExist(state) {
  if (!state) return [];
  if (!Array.isArray(state.quickFoods)) {
    state.quickFoods = createDefaultQuickFoods();
  }
  return state.quickFoods;
}

/**
 * Updates the Quick Menu cloud sync badge based on session mode and sync state.
 * @param {'synced'|'syncing'|'error'|'local'} [status]
 */
export function setQuickFoodsSyncBadge(status) {
  const badge = document.getElementById('quick-food-sync-badge');
  if (!badge) return;

  const isLocal = appStore.isLocalMode || !appStore.currentUser || !appStore.fbDb;
  if (status) {
    lastQuickFoodsSyncStatus = status;
  } else if (isLocal) {
    lastQuickFoodsSyncStatus = 'local';
  }

  const resolved = isLocal ? 'local' : lastQuickFoodsSyncStatus || 'synced';

  if (resolved === 'syncing') {
    badge.textContent = 'กำลังซิงก์คลาวด์...';
    badge.className =
      'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-600 dark:text-cyan-400';
  } else if (resolved === 'synced') {
    badge.textContent = 'ซิงก์คลาวด์ข้ามเครื่อง';
    badge.className =
      'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400';
  } else if (resolved === 'error') {
    badge.textContent = 'ซิงก์ไม่สำเร็จ (เก็บในเครื่อง)';
    badge.className =
      'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400';
  } else {
    badge.textContent = 'เฉพาะเครื่องนี้ (Local)';
    badge.className =
      'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400';
  }
}

/**
 * Adds a custom, manual, or AI-calculated food item into the Quick Menu.
 * Prevents exact duplicates (same name + kcal) and syncs to dedicated Firestore doc.
 */
export async function addQuickFoodEntry(
  { name, kcal, pro = 0, carb = 0, fat = 0, source = 'custom' },
  { silentToast = false } = {}
) {
  const state = appStore.state;
  if (!state) return false;

  const cleanName = String(name || '').trim();
  const cleanKcal = Math.max(0, Math.round(Number(kcal) || 0));
  if (!cleanName) {
    showToast('กรุณากรอกชื่อเมนูก่อนบันทึกเป็นปุ่มลัด', 'warning');
    return false;
  }

  const list = ensureQuickFoodsExist(state);
  const exists = list.some(
    (item) =>
      item.name.trim().toLowerCase() === cleanName.toLowerCase() &&
      Math.round(Number(item.kcal) || 0) === cleanKcal
  );

  if (exists) {
    if (!silentToast) showToast(`"${cleanName}" มีอยู่ในปุ่มลัดเมนูแล้ว`, 'warning');
    return false;
  }

  list.unshift({
    id: `qf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    kcal: cleanKcal,
    pro: Math.max(0, Math.round(Number(pro) || 0)),
    carb: Math.max(0, Math.round(Number(carb) || 0)),
    fat: Math.max(0, Math.round(Number(fat) || 0)),
    source,
  });

  renderFood();
  const ok = await persistQuickFoodsToCloud();
  if (!silentToast) {
    const isCloud = !appStore.isLocalMode && Boolean(appStore.currentUser && appStore.fbDb);
    if (isCloud && !ok) {
      showToast(`เพิ่ม "${cleanName}" ในเครื่องแล้ว แต่ซิงก์คลาวด์ไม่สำเร็จ`, 'warning');
    } else {
      showToast(
        isCloud
          ? `เพิ่ม "${cleanName}" เข้าปุ่มลัดเมนูและซิงก์คลาวด์แล้ว`
          : `เพิ่ม "${cleanName}" เข้าปุ่มลัดเมนูแล้ว`
      );
    }
  }
  return true;
}

/**
 * Removes a Quick Menu item by its unique ID and syncs across logged-in devices.
 */
export async function removeQuickFoodEntry(id) {
  const state = appStore.state;
  if (!state) return;

  const list = ensureQuickFoodsExist(state);
  const target = list.find((item) => item.id === id);
  state.quickFoods = list.filter((item) => item.id !== id);

  renderFood();
  const ok = await persistQuickFoodsToCloud();
  if (target) {
    const isCloud = !appStore.isLocalMode && Boolean(appStore.currentUser && appStore.fbDb);
    if (isCloud && !ok) {
      showToast(`ลบ "${target.name}" ในเครื่องแล้ว แต่ซิงก์คลาวด์ไม่สำเร็จ`, 'warning');
    } else {
      showToast(
        isCloud
          ? `ลบ "${target.name}" ออกจากปุ่มลัดและซิงก์ทุกเครื่องแล้ว`
          : `ลบ "${target.name}" ออกจากปุ่มลัดเมนูแล้ว`
      );
    }
  }
}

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

function getSourceBadgeHtml(source) {
  if (source === 'ai') {
    return '<span class="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-violet-500/15 text-violet-600 dark:text-violet-400 shrink-0">AI</span>';
  }
  if (source === 'manual' || source === 'custom') {
    return '<span class="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 shrink-0">กำหนดเอง</span>';
  }
  return '';
}

export function renderFood() {
  const state = appStore.state;
  if (!state || !state.profile || !state.targets) return;

  populateMealSelects();
  const quickFoods = ensureQuickFoodsExist(state);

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

  // Daily Meals Grid with Per-Meal Timing, Targets, and One-Click Save to Quick Menu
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
          <div class="flex items-center gap-1 shrink-0">
            <button type="button" class="btn-promote-quick text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/10 px-2 py-1 rounded-lg text-[10px] font-bold transition" title="เพิ่มลงปุ่มลัดเมนู">★ ปุ่มลัด</button>
            <button type="button" class="btn-delete-meal text-rose-500 hover:bg-rose-500/10 px-2 py-1 rounded-lg text-[10px] font-bold transition">ลบ</button>
          </div>
        `;
        row.querySelector('.btn-promote-quick').onclick = () => {
          addQuickFoodEntry({
            name: it.name,
            kcal: it.kcal,
            pro: it.pro,
            carb: it.carb,
            fat: it.fat,
            source: it.source || 'manual',
          });
        };
        row.querySelector('.btn-delete-meal').onclick = () => {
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

  // Customizable Quick Menu Grid
  const countEl = document.getElementById('quick-food-count');
  if (countEl) countEl.textContent = `${quickFoods.length} เมนู`;
  setQuickFoodsSyncBadge();

  const qGrid = document.getElementById('quick-food-grid');
  qGrid.innerHTML = '';

  if (quickFoods.length === 0) {
    qGrid.innerHTML =
      '<div class="sm:col-span-2 p-4 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 text-center text-xs text-slate-400">ยังไม่มีเมนูลัด กดปุ่ม <strong>+ เพิ่มเมนูลัด</strong> หรือบันทึกจาก AI / เมนูที่เพิ่มเองได้เลย</div>';
    return;
  }

  quickFoods.forEach((food) => {
    const card = document.createElement('div');
    card.className =
      'group relative flex items-stretch rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 hover:border-emerald-500 transition overflow-hidden';
    card.innerHTML = `
      <button type="button" class="btn-quick-add flex-1 min-w-0 p-3 pr-2 text-left">
        <div class="flex items-center gap-1.5">
          <span class="text-xs font-bold line-clamp-1">${escapeHtml(food.name)}</span>
          ${getSourceBadgeHtml(food.source)}
        </div>
        <div class="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">${food.kcal} kcal <span class="text-slate-500 font-normal">• P ${food.pro}g C ${food.carb}g F ${food.fat}g</span></div>
      </button>
      <button type="button" class="btn-quick-delete px-2.5 flex items-center justify-center text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 border-l border-slate-200/70 dark:border-slate-800 transition shrink-0" title="ลบเมนูลัดนี้" aria-label="ลบเมนูลัด ${escapeHtml(food.name)}">
        <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
      </button>
    `;

    card.querySelector('.btn-quick-add').onclick = () => {
      addFoodEntry({
        name: food.name,
        kcal: food.kcal,
        pro: food.pro,
        carb: food.carb,
        fat: food.fat,
        source: food.source || 'default',
        meal: appStore.quickSelectedMeal,
      });
    };

    card.querySelector('.btn-quick-delete').onclick = (e) => {
      e.stopPropagation();
      removeQuickFoodEntry(food.id);
    };

    qGrid.appendChild(card);
  });
}

function readAiResultInputs() {
  return {
    name: document.getElementById('ai-res-name').value.trim() || 'เมนู AI',
    meal: Number(document.getElementById('ai-res-meal').value || 1),
    kcal: Number(document.getElementById('ai-res-kcal').value) || 0,
    pro: Number(document.getElementById('ai-res-pro').value) || 0,
    carb: Number(document.getElementById('ai-res-carb').value) || 0,
    fat: Number(document.getElementById('ai-res-fat').value) || 0,
  };
}

function readManualFoodInputs() {
  return {
    name: document.getElementById('mf-name').value.trim(),
    meal: Number(document.getElementById('mf-meal').value || 1),
    kcal: Number(document.getElementById('mf-kcal').value) || 0,
    pro: Number(document.getElementById('mf-pro').value) || 0,
    carb: Number(document.getElementById('mf-carb').value) || 0,
    fat: Number(document.getElementById('mf-fat').value) || 0,
  };
}

export function initFoodEvents({ onChange }) {
  onMealsMutated = onChange || (() => {});

  document.getElementById('food-date-input')?.addEventListener('change', renderFood);

  // Quick Menu Direct Add & Reset Controls
  const quickAddForm = document.getElementById('quick-food-add-form');
  document.getElementById('btn-toggle-add-quick')?.addEventListener('click', () => {
    if (!quickAddForm) return;
    quickAddForm.classList.toggle('hidden');
    if (!quickAddForm.classList.contains('hidden')) {
      document.getElementById('qf-name')?.focus();
    }
  });

  document.getElementById('btn-cancel-add-quick')?.addEventListener('click', () => {
    quickAddForm?.classList.add('hidden');
    quickAddForm?.reset();
  });

  quickAddForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ok = await addQuickFoodEntry({
      name: document.getElementById('qf-name').value.trim(),
      kcal: Number(document.getElementById('qf-kcal').value) || 0,
      pro: Number(document.getElementById('qf-pro').value) || 0,
      carb: Number(document.getElementById('qf-carb').value) || 0,
      fat: Number(document.getElementById('qf-fat').value) || 0,
      source: 'custom',
    });
    if (ok) {
      quickAddForm.reset();
      quickAddForm.classList.add('hidden');
    }
  });

  document.getElementById('btn-reset-quick-foods')?.addEventListener('click', async () => {
    if (!appStore.state) return;
    appStore.state.quickFoods = createDefaultQuickFoods();
    renderFood();
    const ok = await persistQuickFoodsToCloud();
    const isCloud = !appStore.isLocalMode && Boolean(appStore.currentUser && appStore.fbDb);
    showToast(
      isCloud && !ok
        ? 'รีเซ็ตปุ่มลัดในเครื่องแล้ว แต่ซิงก์คลาวด์ไม่สำเร็จ'
        : isCloud
          ? 'รีเซ็ตปุ่มลัดเมนูเริ่มต้นและซิงก์ทุกเครื่องแล้ว'
          : 'รีเซ็ตปุ่มลัดเมนูเป็นรายการเริ่มต้นแล้ว',
      isCloud && !ok ? 'warning' : 'success'
    );
  });

  // Manual food entry (with optional Save to Quick Menu checkbox & dedicated button)
  document.getElementById('manual-food-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const entry = readManualFoodInputs();
    const saveToQuick = Boolean(document.getElementById('mf-save-to-quick')?.checked);

    addFoodEntry({ ...entry, source: 'manual' });
    if (saveToQuick) {
      addQuickFoodEntry({ ...entry, source: 'manual' });
    }
    e.target.reset();
  });

  document.getElementById('btn-save-manual-quick')?.addEventListener('click', () => {
    const entry = readManualFoodInputs();
    if (!entry.name) {
      showToast('กรุณากรอกชื่อเมนูอาหารก่อนเก็บเป็นปุ่มลัด', 'warning');
      document.getElementById('mf-name')?.focus();
      return;
    }
    addQuickFoodEntry({ ...entry, source: 'manual' });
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
      const aiQuickChk = document.getElementById('ai-save-to-quick');
      if (aiQuickChk) aiQuickChk.checked = false;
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
    const entry = readAiResultInputs();
    const saveToQuick = Boolean(document.getElementById('ai-save-to-quick')?.checked);

    addFoodEntry({ ...entry, source: 'ai' });
    if (saveToQuick) {
      addQuickFoodEntry({ ...entry, source: 'ai' });
    }
    document.getElementById('ai-result-box').classList.add('hidden');
  });

  document.getElementById('btn-save-ai-quick')?.addEventListener('click', () => {
    const entry = readAiResultInputs();
    addQuickFoodEntry({ ...entry, source: 'ai' });
  });
}
