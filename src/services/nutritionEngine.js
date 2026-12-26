/**
 * Nutrition & Goal Calculation Engine.
 * Uses gender, age, height, weight, concrete activity level, goal mode,
 * daily meal count, and IF protocol to compute:
 * - BMR, TDEE, daily kcal & macros (activity-adjusted protein & fat/carb balance)
 * - Per-meal timing & calorie/protein schedule inside the chosen IF window
 * - Recommended workout structure (days/week, stage, timing)
 */

import { getActivityMeta, getIfMeta, normalizeProfile } from '../data/profiles.js';

function formatClockHour(decimalHour) {
  const totalMinutes = Math.round(decimalHour * 60);
  const hh = Math.floor(totalMinutes / 60) % 24;
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Builds suggested meal times, weights, and calorie/protein targets per meal
 * based on the separated `meals` count and `ifMode` eating window.
 */
function buildMealSchedule({ meals, ifMeta, kcal, pro, carb, fat }) {
  const count = Math.max(2, Math.min(5, Number(meals) || 2));

  // Distribute meal weights naturally (main meals heavier, snack/extra meals lighter)
  const weightMap = {
    2: [0.5, 0.5],
    3: [0.35, 0.35, 0.3],
    4: [0.3, 0.25, 0.25, 0.2],
    5: [0.25, 0.15, 0.25, 0.15, 0.2],
  };
  const ratios = weightMap[count] || Array(count).fill(1 / count);

  const isIf = ifMeta.value !== 'none';
  const spanHours = isIf ? Math.max(2, ifMeta.eatHours - 0.5) : 12;
  const startHour = ifMeta.startHour;
  const stepHours = count > 1 ? spanHours / (count - 1) : 0;

  return ratios.map((ratio, idx) => {
    const mealNumber = idx + 1;
    const time = formatClockHour(startHour + stepHours * idx);
    let role = 'มื้อหลักสมดุล';

    if (isIf && idx === 0) {
      role = 'มื้อเปิด IF • โปรตีนสูง ย่อยง่าย';
    } else if (isIf && idx === count - 1) {
      role = 'มื้อปิด IF • โปรตีน+ผัก อิ่มนาน';
    } else if (count >= 4 && (idx === 1 || (count === 5 && idx === 3))) {
      role = 'มื้อย่อย • เสริมโปรตีน/ก่อน-หลังฝึก';
    } else if (idx === 0) {
      role = 'มื้อเช้า • เติมพลังเริ่มวัน';
    } else if (idx === count - 1) {
      role = 'มื้อเย็น • โปรตีนสูง คุมแป้ง';
    }

    return {
      meal: mealNumber,
      time,
      role,
      kcal: Math.round(kcal * ratio),
      pro: Math.round(pro * ratio),
      carb: Math.round(carb * ratio),
      fat: Math.round(fat * ratio),
    };
  });
}

/**
 * Computes daily calorie target, macros, meal schedule, IF guidance,
 * BMI, ETA, and aligned workout recommendation.
 */
export function computeNutritionPlan(rawProfile) {
  const profile = normalizeProfile(rawProfile);
  const activityMeta = getActivityMeta(profile.activity);
  const ifMeta = getIfMeta(profile.ifMode);

  const bmr =
    profile.gender === 'male'
      ? Math.round(10 * profile.startWeight + 6.25 * profile.height - 5 * profile.age + 5)
      : Math.round(10 * profile.startWeight + 6.25 * profile.height - 5 * profile.age - 161);

  const tdee = Math.round(bmr * activityMeta.value);
  const deficit =
    profile.goalMode === 'cut_std' ? 500 : profile.goalMode === 'recomp' ? 250 : 0;
  const minFloor = profile.gender === 'male' ? 1450 : 1200;

  const kcal = Math.max(minFloor, tdee - deficit);

  // Activity-responsive protein & fat/carb balance
  const pro = Math.round(profile.targetWeight * activityMeta.proteinPerKg);
  const fat = Math.round((kcal * activityMeta.fatRatio) / 9);
  const carb = Math.max(80, Math.round((kcal - pro * 4 - fat * 9) / 4));

  const bmi = +(profile.startWeight / (profile.height / 100) ** 2).toFixed(1);
  const diffWeight = Math.max(0, profile.startWeight - profile.targetWeight);
  const weeklyLoss = deficit > 0 ? (deficit * 7) / 7700 : 0;
  const weeks = weeklyLoss > 0 ? Math.ceil(diffWeight / weeklyLoss) : 0;

  const etaDate =
    weeks > 0
      ? new Date(Date.now() + weeks * 7 * 86400000).toLocaleDateString('th-TH', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : 'รักษาน้ำหนัก';

  const mealSchedule = buildMealSchedule({
    meals: profile.meals,
    ifMeta,
    kcal,
    pro,
    carb,
    fat,
  });

  // Tailored pacing advice combining IF protocol + meal count
  const avgIntervalHrs =
    ifMeta.value !== 'none' && profile.meals > 1
      ? +(ifMeta.eatHours / profile.meals).toFixed(1)
      : +(12 / Math.max(1, profile.meals - 1)).toFixed(1);

  let mealPacingNote = '';
  if (ifMeta.value === 'none') {
    mealPacingNote = `กิน ${profile.meals} มื้อแบบไม่ทำ IF (เฉลี่ยห่าง ~${avgIntervalHrs} ชม./มื้อ) โปรตีนเฉลี่ย ~${Math.round(pro / profile.meals)} ก./มื้อ`;
  } else if (profile.meals >= 3 && ifMeta.eatHours <= 6) {
    mealPacingNote = `${ifMeta.shortLabel} กับ ${profile.meals} มื้อ (ช่วงกิน ${ifMeta.eatHours} ชม.) แนะนำแบ่งเป็นมื้อหลัก + มื้อย่อยโปรตีนสูงย่อยง่ายเพื่อให้กินครบโดยไม่แน่นท้อง`;
  } else {
    mealPacingNote = `${ifMeta.shortLabel} (${ifMeta.windowText}) แบ่งกิน ${profile.meals} มื้อ โปรตีนเฉลี่ย ~${Math.round(pro / profile.meals)} ก./มื้อ ช่วยดูดซึมโปรตีนได้ดีตลอดช่วงกิน`;
  }

  return {
    bmr,
    tdee,
    kcal,
    pro,
    carb,
    fat,
    bmi,
    weeks,
    etaDate,
    meals: profile.meals,
    ifMode: ifMeta.value,
    ifShortLabel: ifMeta.shortLabel,
    ifWindowText: ifMeta.windowText,
    ifNutritionTip: ifMeta.nutritionTip,
    mealPacingNote,
    mealSchedule,
    activityShortLabel: activityMeta.shortLabel,
    workoutRecommendation: {
      days: activityMeta.recommendedDays,
      stage: activityMeta.recommendedStage,
      duration: activityMeta.sessionDuration,
      timingTip: ifMeta.workoutTiming,
      restBonusSec: ifMeta.restBonusSec,
    },
  };
}
