/**
 * JSON Backup Export & Restore Service.
 * Exports and restores both main user state and Quick Menu items to Firestore/localStorage.
 */

import { appStore, createEmptyState } from '../store/appState.js';
import { todayStr } from '../utils/format.js';
import { persistQuickFoodsToCloud, persistStateToCloud } from './firebaseService.js';

/**
 * Downloads the current user state (including Quick Menu items) as a formatted JSON file.
 * @returns {boolean} True if export started, false if no state exists.
 */
export function exportStateAsJson() {
  if (!appStore.state) return false;

  const blob = new Blob([JSON.stringify(appStore.state, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `lean65_backup_${todayStr()}.json`;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

/**
 * Reads a backup JSON File, merges it into `appStore.state`, and persists both
 * the main state doc and dedicated Quick Menu doc immediately.
 * @param {File} file
 * @returns {Promise<void>}
 */
export function importStateFromJsonFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ได้'));
    reader.onload = async () => {
      try {
        const imported = JSON.parse(reader.result);
        appStore.state = { ...createEmptyState(), ...imported };
        await Promise.all([
          persistStateToCloud({ forceImmediate: true }),
          persistQuickFoodsToCloud({ forceImmediate: true }),
        ]);
        resolve();
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsText(file);
  });
}
