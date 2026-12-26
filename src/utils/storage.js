/**
 * Safe localStorage wrappers to prevent crashes in private browsing
 * or restricted storage environments.
 */

import { STORAGE_KEYS } from '../config/constants.js';

export function safeGetLS(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetLS(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore quota or privacy mode errors
  }
}

export function safeRemoveLS(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage removal errors
  }
}

export function getUidCacheKey(uid) {
  return `${STORAGE_KEYS.USER_CACHE_PREFIX}${uid}`;
}
