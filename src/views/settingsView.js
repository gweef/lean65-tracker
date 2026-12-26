/**
 * Settings Modal View (Gemini API Key/Model, Firebase Config, Rules Copy, Cloud Test, JSON Backup).
 */

import {
  FIRESTORE_MULTI_USER_RULES,
  PRESET_GEMINI_MODELS,
  STORAGE_KEYS,
} from '../config/constants.js';
import { exportStateAsJson, importStateFromJsonFile } from '../services/backupService.js';
import { testCloudReadWrite } from '../services/firebaseService.js';
import {
  clearGeminiKey,
  getActiveGeminiKey,
  getActiveGeminiModel,
  saveGeminiKey,
  saveGeminiModel,
} from '../services/geminiService.js';
import { showToast } from '../ui/toast.js';
import { copyToClipboard } from '../utils/format.js';
import { safeGetLS, safeRemoveLS, safeSetLS } from '../utils/storage.js';

export function updateGeminiKeyStatusUI() {
  const key = getActiveGeminiKey();
  const model = getActiveGeminiModel();
  const badge = document.getElementById('gemini-key-status');
  const input = document.getElementById('gemini-key-input');
  const sel = document.getElementById('gemini-model-select');
  const customInp = document.getElementById('gemini-model-custom');
  const cardBadge = document.getElementById('ai-active-model-badge');

  if (key && input) input.value = key;
  if (cardBadge) cardBadge.textContent = model;

  if (sel && customInp) {
    if (PRESET_GEMINI_MODELS.includes(model)) {
      sel.value = model;
      customInp.classList.add('hidden');
    } else {
      sel.value = 'custom';
      customInp.value = model;
      customInp.classList.remove('hidden');
    }
  }

  if (badge) {
    if (key) {
      badge.textContent = 'พร้อมใช้งาน';
      badge.className =
        'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400';
    } else {
      badge.textContent = 'ยังไม่ใส่ Key';
      badge.className =
        'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400';
    }
  }
}

export function updateFirebaseConfigStatusUI(status) {
  const statusEl = document.getElementById('fb-config-status');
  const inputEl = document.getElementById('fb-config-input');

  const savedCfg = safeGetLS(STORAGE_KEYS.CUSTOM_FB_CONFIG);
  if (savedCfg && inputEl) inputEl.value = savedCfg;
  if (!statusEl) return;

  if (status === 'connected') {
    statusEl.textContent = 'เชื่อมต่อแล้ว';
    statusEl.className =
      'text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400';
  } else if (status === 'invalid') {
    statusEl.textContent = 'Config ไม่ถูกต้อง';
  } else {
    statusEl.textContent = 'โหมดออฟไลน์ (ยังไม่ใส่ Config)';
  }
}

export function initSettingsEvents({ onDataImported }) {
  // Gemini Model Select & Custom Input
  document.getElementById('gemini-model-select')?.addEventListener('change', (e) => {
    const customInp = document.getElementById('gemini-model-custom');
    if (e.target.value === 'custom') {
      customInp.classList.remove('hidden');
      customInp.focus();
    } else {
      customInp.classList.add('hidden');
      saveGeminiModel(e.target.value);
      updateGeminiKeyStatusUI();
      showToast(`เปลี่ยนโมเดลเป็น ${e.target.value}`);
    }
  });

  document.getElementById('gemini-model-custom')?.addEventListener('change', (e) => {
    const val = e.target.value.trim();
    if (val) {
      saveGeminiModel(val);
      updateGeminiKeyStatusUI();
      showToast(`เปลี่ยนโมเดลเป็น ${val}`);
    }
  });

  // Save / Clear Gemini API Key
  document.getElementById('btn-save-gemini-key')?.addEventListener('click', () => {
    const val = document.getElementById('gemini-key-input').value.trim();
    const sel = document.getElementById('gemini-model-select').value;
    const customV = document.getElementById('gemini-model-custom').value.trim();

    if (sel === 'custom' && customV) saveGeminiModel(customV);
    else if (sel !== 'custom') saveGeminiModel(sel);

    if (!val) {
      showToast('กรุณาวาง Gemini API Key ก่อนบันทึก', 'warning');
      return;
    }
    saveGeminiKey(val);
    updateGeminiKeyStatusUI();
    showToast('บันทึก Gemini API Key เรียบร้อยแล้ว!');
  });

  document.getElementById('btn-clear-gemini-key')?.addEventListener('click', () => {
    clearGeminiKey();
    document.getElementById('gemini-key-input').value = '';
    updateGeminiKeyStatusUI();
    showToast('ล้าง Gemini API Key แล้ว');
  });

  // Save / Clear Firebase Config
  document.getElementById('btn-save-fb-config')?.addEventListener('click', () => {
    const raw = document.getElementById('fb-config-input').value.trim();
    try {
      const parsed = JSON.parse(raw);
      if (!parsed.apiKey || !parsed.projectId) throw new Error('missing');
      safeSetLS(STORAGE_KEYS.CUSTOM_FB_CONFIG, JSON.stringify(parsed));
      showToast('บันทึก Firebase Config แล้ว กำลังรีโหลด...');
      setTimeout(() => location.reload(), 700);
    } catch {
      showToast('รูปแบบ JSON ไม่ถูกต้อง กรุณาตรวจสอบปีกกาและเครื่องหมายคำพูด', 'error');
    }
  });

  document.getElementById('btn-clear-fb-config')?.addEventListener('click', () => {
    safeRemoveLS(STORAGE_KEYS.CUSTOM_FB_CONFIG);
    document.getElementById('fb-config-input').value = '';
    showToast('ล้าง Firebase Config แล้ว กำลังรีโหลด...');
    setTimeout(() => location.reload(), 700);
  });

  // Copy Multi-User Rules
  document.getElementById('btn-copy-rules')?.addEventListener('click', async () => {
    await copyToClipboard(FIRESTORE_MULTI_USER_RULES);
    showToast('คัดลอก Multi-User Firestore Rules แล้ว');
  });

  // Cloud Read/Write Diagnostic Test
  document.getElementById('btn-test-cloud')?.addEventListener('click', async () => {
    const box = document.getElementById('cloud-test-result');
    box.classList.remove('hidden');
    box.className =
      'text-[11px] p-2.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 text-cyan-600 dark:text-cyan-300';
    box.textContent = 'กำลังทดสอบเขียนและอ่านข้อมูลบน Firestore...';

    const result = await testCloudReadWrite();
    if (result.status === 'ok') {
      box.className =
        'text-[11px] p-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300';
    } else if (result.status === 'not_ready') {
      box.className =
        'text-[11px] p-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300';
    } else {
      box.className =
        'text-[11px] p-2.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-300';
    }
    box.textContent = result.message;
  });

  // Export / Import JSON Backup
  document.getElementById('btn-export-json')?.addEventListener('click', () => {
    const started = exportStateAsJson();
    if (!started) {
      showToast('กรุณาเข้าสู่ระบบก่อนส่งออกข้อมูล', 'warning');
      return;
    }
    showToast('ส่งออกไฟล์สำรอง JSON เรียบร้อยแล้ว');
  });

  document.getElementById('input-import-json')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await importStateFromJsonFile(file);
      onDataImported?.();
      showToast('นำเข้าข้อมูลจากไฟล์ JSON สำเร็จ!');
    } catch {
      showToast('ไฟล์ JSON ไม่ถูกต้อง', 'error');
    }
  });
}
