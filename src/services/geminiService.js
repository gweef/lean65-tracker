/**
 * Google Gemini API Service for Thai Food Calorie & Macro Estimation.
 * Supports text description, meal photo (base64), or both combined,
 * and incorporates the user's IF protocol, meal count, and activity level for tailored advice.
 */

import { DEFAULT_GEMINI_MODEL, STORAGE_KEYS } from '../config/constants.js';
import { getActivityMeta, getIfMeta } from '../data/profiles.js';
import { safeGetLS, safeRemoveLS, safeSetLS } from '../utils/storage.js';

export function getActiveGeminiKey() {
  return (safeGetLS(STORAGE_KEYS.CUSTOM_GEMINI_KEY) || '').trim();
}

export function saveGeminiKey(key) {
  safeSetLS(STORAGE_KEYS.CUSTOM_GEMINI_KEY, key.trim());
}

export function clearGeminiKey() {
  safeRemoveLS(STORAGE_KEYS.CUSTOM_GEMINI_KEY);
}

export function getActiveGeminiModel() {
  return (safeGetLS(STORAGE_KEYS.CUSTOM_GEMINI_MODEL) || DEFAULT_GEMINI_MODEL).trim();
}

export function saveGeminiModel(model) {
  safeSetLS(STORAGE_KEYS.CUSTOM_GEMINI_MODEL, model.trim());
}

/**
 * Calls the Gemini generateContent endpoint and returns normalized macro JSON.
 *
 * @param {{ promptText?: string, imageBase64?: string|null, imageMime?: string, profile?: object|null }} input
 * @returns {Promise<{ name: string, kcal: number, pro: number, carb: number, fat: number, advice: string }>}
 */
export async function analyzeFoodWithGemini({
  promptText = '',
  imageBase64 = null,
  imageMime = 'image/jpeg',
  profile = null,
}) {
  const apiKey = getActiveGeminiKey();
  if (!apiKey) {
    throw new Error('NO_API_KEY');
  }

  const model = getActiveGeminiModel();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  let userContext = '';
  if (profile) {
    const act = getActivityMeta(profile.activity);
    const ifm = getIfMeta(profile.ifMode);
    userContext = ` (บริบทผู้ใช้: กิน ${profile.meals || 2} มื้อ/วัน, ${ifm.shortLabel}, ระดับกิจกรรม: ${act.shortLabel})`;
  }

  const parts = [
    {
      text: `วิเคราะห์อาหารต่อไปนี้เป็นภาษาไทยและตอบกลับเป็น JSON เท่านั้นในรูปแบบ {"name":"ชื่อเมนู","kcal":ตัวเลข,"protein":ตัวเลข,"carbs":ตัวเลข,"fat":ตัวเลข,"advice":"คำแนะนำสั้นๆ 1 ประโยคที่เหมาะกับบริบทผู้ใช้"} คำอธิบาย: ${promptText || 'ดูจากรูปภาพ'}${userContext}`,
    },
  ];

  if (imageBase64) {
    parts.push({
      inlineData: {
        mimeType: imageMime,
        data: imageBase64,
      },
    });
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: { responseMimeType: 'application/json' },
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error?.message || `HTTP ${response.status}`);
  }

  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
  const cleaned = rawText.replace(/```json|```/g, '').trim();
  const parsed = JSON.parse(cleaned);

  return {
    name: parsed.name || promptText || 'อาหารจากภาพ',
    kcal: Math.round(parsed.kcal || 0),
    pro: Math.round(parsed.protein ?? parsed.pro ?? 0),
    carb: Math.round(parsed.carbs ?? parsed.carb ?? 0),
    fat: Math.round(parsed.fat || 0),
    advice: parsed.advice || '',
  };
}
