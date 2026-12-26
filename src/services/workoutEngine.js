/**
 * 3-Stage Workout Plan Generator Engine.
 * Filters EXERCISE_LIBRARY by available equipment and injury/environment constraints,
 * and incorporates user Activity Level, IF protocol, and meal count into:
 * - Recommended weekly training days (3, 4, or 5) and starting stage (1, 2, or 3)
 * - Fasted/IF-aware rest bonus (+15s for extended fasting windows 18/6 & 20/4)
 * - Personalized workout timing & pre/post-workout fueling advice
 */

import { DEFAULT_WORKOUT_CONFIG } from '../config/constants.js';
import { EXERCISE_LIBRARY, STAGE_META } from '../data/exercises.js';
import { getActivityMeta, getIfMeta, normalizeProfile } from '../data/profiles.js';

/**
 * Computes workout profile guidance from the user's profile (activity + IF + meals).
 */
export function getWorkoutProfileGuidance(rawProfile) {
  const profile = normalizeProfile(rawProfile);
  if (!profile) {
    return {
      recommendedDays: DEFAULT_WORKOUT_CONFIG.days,
      recommendedStage: 1,
      sessionDuration: '30–40 นาที/ครั้ง',
      activityShortLabel: 'ออกกำลังกายเบา 1–3 วัน/สัปดาห์',
      ifShortLabel: 'IF 16/8',
      ifWindowText: '12:00–20:00',
      meals: 2,
      restBonusSec: 0,
      workoutTiming: 'ฝึกก่อนเปิดมื้ออาหาร 45–60 นาที หรือหลังมื้ออาหาร 1.5–2 ชม.',
      fuelingTip: 'เน้นเติมโปรตีน 30–50 กรัมในมื้อแรกหลังฝึกเพื่อซ่อมแซมกล้ามเนื้อ',
    };
  }

  const activityMeta = getActivityMeta(profile.activity);
  const ifMeta = getIfMeta(profile.ifMode);

  let fuelingTip = '';
  if (ifMeta.value === 'none') {
    fuelingTip = `ไม่ทำ IF (${profile.meals} มื้อ/วัน): กินคาร์บ+โปรตีนก่อนฝึก 1–2 ชม. และเติมโปรตีนหลังฝึกได้เลย`;
  } else if (profile.meals >= 3) {
    fuelingTip = `${ifMeta.shortLabel} + ${profile.meals} มื้อ (${ifMeta.windowText}): จัดมื้อย่อยโปรตีน+คาร์บไว้ก่อนหรือหลังฝึกภายในช่วงกิน จะช่วยเพิ่มแรงยกเวทได้ดีมาก`;
  } else {
    fuelingTip = `${ifMeta.shortLabel} + ${profile.meals} มื้อ (${ifMeta.windowText}): แนะนำวางตารางฝึกก่อนเปิดมื้อแรก 30–60 นาที แล้วกินมื้อใหญ่หลังฝึกทันที`;
  }

  return {
    recommendedDays: activityMeta.recommendedDays,
    recommendedStage: activityMeta.recommendedStage,
    sessionDuration: activityMeta.sessionDuration,
    activityShortLabel: activityMeta.shortLabel,
    ifShortLabel: ifMeta.shortLabel,
    ifWindowText: ifMeta.windowText,
    meals: profile.meals,
    restBonusSec: ifMeta.restBonusSec,
    workoutTiming: ifMeta.workoutTiming,
    fuelingTip,
  };
}

/**
 * Generates a single-stage workout schedule.
 *
 * @param {1|2|3} stageNum
 * @param {{ equipment: string[], constraints: string[], days: number, restBonusSec?: number }} options
 */
export function buildStagePlan(stageNum, { equipment, constraints, days, restBonusSec = 0 }) {
  const meta = STAGE_META[stageNum] || STAGE_META[1];
  const safeEquipment = equipment && equipment.length > 0 ? equipment : ['bodyweight'];
  const safeConstraints = constraints || [];
  const safeDays = [3, 4, 5].includes(Number(days)) ? Number(days) : 4;
  const safeRestBonus = Number(restBonusSec) || 0;

  const allowed = [];
  const excluded = [];

  EXERCISE_LIBRARY.forEach((ex) => {
    const hasEq = ex.equipment.some((eq) => safeEquipment.includes(eq));
    const hasConflict = ex.avoidIf.some((lim) => safeConstraints.includes(lim));
    if (hasEq && !hasConflict) {
      allowed.push(ex);
    } else if (hasEq && hasConflict) {
      excluded.push(ex.name);
    }
  });

  const pick = (categories, limit = 3) =>
    allowed.filter((ex) => categories.includes(ex.category)).slice(0, limit);

  const indoorNote = safeConstraints.includes('pm25_indoor')
    ? 'ฝึกในห้อง 100% งดกระโดด (หลบ PM 2.5)'
    : 'เพิ่มเดินเร็วหลังฝึกได้';

  let schedule = [];
  if (safeDays === 3) {
    schedule = [
      {
        short: 'วันที่ 1',
        title: 'Full Body A (ดัน + ขา + แกนกลาง)',
        exercises: [...pick(['push'], 2), ...pick(['legs'], 2), ...pick(['core'], 1)],
      },
      {
        short: 'วันที่ 2',
        title: 'Full Body B (ดึง + ก้น + คาร์ดิโอ)',
        exercises: [...pick(['pull'], 2), ...pick(['legs'], 1), ...pick(['cardio'], 2)],
      },
      {
        short: 'วันที่ 3',
        title: 'Full Body C (รวมส่วน + เผาผลาญ)',
        exercises: [
          ...pick(['push'], 1),
          ...pick(['pull'], 1),
          ...pick(['legs'], 1),
          ...pick(['core', 'cardio'], 2),
        ],
      },
    ];
  } else if (safeDays === 4) {
    schedule = [
      {
        short: 'วันที่ 1',
        title: 'Push (อก • ไหล่ • หลังแขน)',
        exercises: [...pick(['push'], 4), ...pick(['core'], 1)],
      },
      {
        short: 'วันที่ 2',
        title: 'Lower & Core (ขา • ก้น • หน้าท้อง)',
        exercises: [...pick(['legs'], 3), ...pick(['core'], 2)],
      },
      {
        short: 'วันที่ 3',
        title: 'Pull & Posture (หลัง • แก้ไหล่ห่อ)',
        exercises: [...pick(['pull'], 4), ...pick(['core'], 1)],
      },
      {
        short: 'วันที่ 4',
        title: `Conditioning (${indoorNote})`,
        exercises: [...pick(['cardio'], 2), ...pick(['core'], 2), ...pick(['legs'], 1)],
      },
    ];
  } else {
    schedule = [
      {
        short: 'วันที่ 1',
        title: 'Push (อก • ไหล่ • หลังแขน)',
        exercises: [...pick(['push'], 4)],
      },
      {
        short: 'วันที่ 2',
        title: 'Lower & Core (ขา • ก้น • หน้าท้อง)',
        exercises: [...pick(['legs'], 3), ...pick(['core'], 2)],
      },
      {
        short: 'วันที่ 3',
        title: 'Active Recovery (ฟื้นฟู + แกนกลาง)',
        exercises: [...pick(['core'], 2), ...pick(['cardio'], 1)],
      },
      {
        short: 'วันที่ 4',
        title: 'Pull & Posture (หลัง • แก้ไหล่ห่อ)',
        exercises: [...pick(['pull'], 4)],
      },
      {
        short: 'วันที่ 5',
        title: `Indoor Cardio (${indoorNote})`,
        exercises: [...pick(['cardio'], 2), ...pick(['core'], 1), ...pick(['legs'], 1)],
      },
    ];
  }

  const fallbackSafe = EXERCISE_LIBRARY.filter(
    (ex) => ex.avoidIf.length === 0 && ex.equipment.includes('bodyweight')
  );
  const repKey = `stage${meta.num}`;

  schedule = schedule.map((day, idx) => ({
    id: `s${meta.num}_d${idx + 1}`,
    short: day.short,
    title: day.title,
    exercises: (day.exercises.length > 0 ? day.exercises : fallbackSafe).map((ex) => ({
      id: ex.id,
      name: ex.name,
      reps: ex[repKey] || ex.stage1,
      cue: ex.cue,
    })),
  }));

  return {
    stage: meta.num,
    restSec: meta.restSec + safeRestBonus,
    restBonusSec: safeRestBonus,
    config: {
      equipment: safeEquipment,
      constraints: safeConstraints,
      days: safeDays,
    },
    excluded,
    schedule,
    checked: {},
  };
}

/**
 * Generates all 3 progression stage plans from a single configuration.
 */
export function buildAllStagePlans(config) {
  return {
    1: buildStagePlan(1, config),
    2: buildStagePlan(2, config),
    3: buildStagePlan(3, config),
  };
}

/**
 * Rebuilds workout plans to match the user's Activity Level & IF protocol
 * while preserving their currently selected equipment and injury constraints.
 */
export function syncWorkoutPlansWithProfile(state, { resetActiveStage = true } = {}) {
  if (!state) return;
  const guidance = getWorkoutProfileGuidance(state.profile);
  const currentCfg =
    state.workoutPlans?.[state.activeWorkoutStage || 1]?.config || DEFAULT_WORKOUT_CONFIG;

  state.workoutPlans = buildAllStagePlans({
    equipment: currentCfg.equipment || DEFAULT_WORKOUT_CONFIG.equipment,
    constraints: currentCfg.constraints || DEFAULT_WORKOUT_CONFIG.constraints,
    days: guidance.recommendedDays,
    restBonusSec: guidance.restBonusSec,
  });

  if (resetActiveStage) {
    state.activeWorkoutStage = guidance.recommendedStage;
    state.viewingWorkoutStage = guidance.recommendedStage;
  }
  state.selectedWorkoutDayIdx = 0;
}

/**
 * Ensures the given state object always has valid 3-stage workout plans.
 */
export function ensureWorkoutPlansExist(state) {
  if (!state) return;
  if (!state.workoutPlans || !state.workoutPlans[1]) {
    const guidance = getWorkoutProfileGuidance(state.profile);
    state.workoutPlans = buildAllStagePlans({
      ...DEFAULT_WORKOUT_CONFIG,
      days: guidance.recommendedDays,
      restBonusSec: guidance.restBonusSec,
    });
    state.activeWorkoutStage = state.activeWorkoutStage || guidance.recommendedStage;
    state.viewingWorkoutStage = state.viewingWorkoutStage || guidance.recommendedStage;
    state.selectedWorkoutDayIdx = state.selectedWorkoutDayIdx || 0;
  }
}
