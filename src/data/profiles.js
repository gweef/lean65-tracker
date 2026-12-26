/**
 * Concrete definitions for Activity Levels, Intermittent Fasting (IF) Protocols,
 * and Daily Meal Counts.
 *
 * Used across Onboarding, Smart Auto-Planner, Nutrition Engine, and Workout Engine
 * as a single source of truth.
 */

export const ACTIVITY_LEVELS = [
  {
    value: 1.2,
    shortLabel: 'นั่งทำงานเป็นหลัก (0 วัน/สัปดาห์)',
    label: 'นั่งทำงานเป็นหลัก • ไม่ออกกำลังกาย หรือเดินน้อยกว่า 3,000 ก้าว/วัน (1.2)',
    detail: 'เหมาะสำหรับผู้ที่เพิ่งเริ่มต้น ระบบจะจัดตารางฝึก 3 วัน/สัปดาห์ (ระยะปรับตัว ครั้งละ 25–30 นาที) เพื่อให้ทำได้ต่อเนื่องไม่หักโหม',
    recommendedDays: 3,
    recommendedStage: 1,
    sessionDuration: '25–30 นาที/ครั้ง',
    proteinPerKg: 1.9,
    fatRatio: 0.27,
  },
  {
    value: 1.375,
    shortLabel: 'เบา 1–3 วัน/สัปดาห์ (25–40 นาที)',
    label: 'ออกกำลังกายเบา 1–3 วัน/สัปดาห์ • ครั้งละ 25–40 นาที (1.375)',
    detail: 'เหมาะสำหรับผู้ที่เริ่มขยับร่างกายสม่ำเสมอ ระบบแนะนำตารางฝึก 3 วัน/สัปดาห์ (Full Body) ครั้งละ 30–40 นาที',
    recommendedDays: 3,
    recommendedStage: 1,
    sessionDuration: '30–40 นาที/ครั้ง',
    proteinPerKg: 2.0,
    fatRatio: 0.25,
  },
  {
    value: 1.55,
    shortLabel: 'ปานกลาง 3–5 วัน/สัปดาห์ (40–60 นาที)',
    label: 'ออกกำลังกายปานกลาง 3–5 วัน/สัปดาห์ • ครั้งละ 40–60 นาที (1.55)',
    detail: 'เหมาะสำหรับผู้ที่ฝึกเวทและคาร์ดิโอสม่ำเสมอ ระบบแนะนำตาราง 4 วัน/สัปดาห์ (ระยะสร้างกล้าม) และเพิ่มคาร์บสำหรับฟื้นฟูแรง',
    recommendedDays: 4,
    recommendedStage: 2,
    sessionDuration: '40–55 นาที/ครั้ง',
    proteinPerKg: 2.1,
    fatRatio: 0.24,
  },
  {
    value: 1.725,
    shortLabel: 'หนัก 5–6 วัน/สัปดาห์ (60–75 นาที)',
    label: 'ออกกำลังกายหนัก 5–6 วัน/สัปดาห์ • ครั้งละ 60–75 นาที (1.725)',
    detail: 'เหมาะสำหรับผู้ที่ฝึกหนักเป็นประจำ ระบบแนะนำตารางแยกส่วน 5 วัน/สัปดาห์ (ระยะเข้มข้นลีน) พร้อมโปรตีนและคาร์บที่สูงขึ้น',
    recommendedDays: 5,
    recommendedStage: 3,
    sessionDuration: '50–65 นาที/ครั้ง',
    proteinPerKg: 2.2,
    fatRatio: 0.22,
  },
  {
    value: 1.9,
    shortLabel: 'หนักมาก 6–7 วัน/สัปดาห์ (75+ นาที)',
    label: 'ฝึกหนักมาก 6–7 วัน/สัปดาห์ หรือใช้แรงงานหนัก • ครั้งละ 75+ นาที (1.9)',
    detail: 'การใช้พลังงานสูงมาก ระบบแนะนำตาราง 5 วัน/สัปดาห์ + วันฟื้นฟู พร้อมเติมคาร์โบไฮเดรตและโปรตีนให้พอเพื่อกันภาวะกล้ามเนื้อล้า',
    recommendedDays: 5,
    recommendedStage: 3,
    sessionDuration: '60–75 นาที/ครั้ง',
    proteinPerKg: 2.2,
    fatRatio: 0.22,
  },
];

export const IF_PROTOCOLS = [
  {
    value: 'none',
    shortLabel: 'ไม่ทำ IF',
    label: 'ไม่ทำ IF (กินตามเวลาปกติ)',
    fastHours: 0,
    eatHours: 14,
    startHour: 8,
    windowText: '08:00–21:00 (ยืดหยุ่น)',
    nutritionTip: 'กระจายโปรตีนทุก 3–5 ชม. เพื่อรักษามวลกล้ามเนื้อและคุมความหิวตลอดวัน',
    workoutTiming: 'ฝึกได้ทุกช่วงเวลา แนะนำหลังมื้ออาหาร 1.5–2 ชม. เพื่อให้มีพลังงานยกเวทเต็มที่',
    restBonusSec: 0,
  },
  {
    value: '14_10',
    shortLabel: 'IF 14/10',
    label: 'ทำ IF 14/10 (อด 14 ชม. • ช่วงกิน 10 ชม. เช่น 09:00–19:00)',
    fastHours: 14,
    eatHours: 10,
    startHour: 9,
    windowText: '09:00–19:00',
    nutritionTip: 'ช่วงกิน 10 ชม. ยืดหยุ่นสูง จัดได้สบายทั้ง 2–4 มื้อ เน้นปิดมื้อสุดท้ายก่อนนอนอย่างน้อย 3 ชม.',
    workoutTiming: 'แนะนำฝึกช่วงก่อนเปิดมื้อแรก หรือหลังมื้อที่ 1 ประมาณ 1–2 ชม. เพื่อให้ได้โปรตีนหลังฝึกทันที',
    restBonusSec: 0,
  },
  {
    value: '16_8',
    shortLabel: 'IF 16/8',
    label: 'ทำ IF 16/8 (อด 16 ชม. • ช่วงกิน 8 ชม. เช่น 12:00–20:00)',
    fastHours: 16,
    eatHours: 8,
    startHour: 12,
    windowText: '12:00–20:00',
    nutritionTip: 'จัดสรรโปรตีนให้ครบภายในช่วงกิน 8 ชม. หากกิน 3–4 มื้อให้แบ่งเป็นมื้อหลัก + มื้อย่อยโปรตีนสูงทุก 2.5–4 ชม.',
    workoutTiming: 'แนะนำฝึกก่อนเปิดมื้อที่ 1 ประมาณ 45–60 นาที หรือฝึกระหว่างมื้อ 1–2 เพื่อให้เติมโปรตีน+คาร์บหลังฝึกได้ทันที',
    restBonusSec: 0,
  },
  {
    value: '18_6',
    shortLabel: 'IF 18/6',
    label: 'ทำ IF 18/6 (อด 18 ชม. • ช่วงกิน 6 ชม. เช่น 12:00–18:00)',
    fastHours: 18,
    eatHours: 6,
    startHour: 12,
    windowText: '12:00–18:00',
    nutritionTip: 'ช่วงกิน 6 ชม. ค่อนข้างกระชับ ควรเน้นอาหารโปรตีนหนาแน่น (อกไก่ ไข่ ปลา เวย์) เพื่อกินให้ถึงเป้าโดยไม่อึดอัด',
    workoutTiming: 'แนะนำฝึกก่อนเปิดช่วงกิน 30–60 นาที แล้วกินมื้อแรกทันทีหลังฝึก หากฝึกตอนท้องว่างควรพักระหว่างเซ็ตเพิ่ม +15 วิ',
    restBonusSec: 15,
  },
  {
    value: '20_4',
    shortLabel: 'IF 20/4',
    label: 'ทำ IF 20/4 (อด 20 ชม. • ช่วงกิน 4 ชม. เช่น 14:00–18:00)',
    fastHours: 20,
    eatHours: 4,
    startHour: 14,
    windowText: '14:00–18:00',
    nutritionTip: 'ช่วงกินสั้นมาก (4 ชม.) หากแบ่งมากกว่า 2 มื้อควรจัดเป็นมื้อย่อยย่อยง่ายสลับมื้อหลัก และดื่มน้ำ/เกลือแร่ให้พอช่วงอด',
    workoutTiming: 'ควรฝึกก่อนเปิดช่วงกิน 30–45 นาที และหลีกเลี่ยงการฝึกหนักเกินไปขณะอดนาน เพิ่มเวลาพักระหว่างเซ็ต +15 วิ เพื่อความปลอดภัย',
    restBonusSec: 15,
  },
];

export const MEAL_COUNT_OPTIONS = [2, 3, 4, 5];

export function getActivityMeta(activityValue) {
  const num = Number(activityValue);
  return (
    ACTIVITY_LEVELS.find((lvl) => Math.abs(lvl.value - num) < 0.01) || ACTIVITY_LEVELS[1]
  );
}

export function getIfMeta(ifModeValue) {
  return IF_PROTOCOLS.find((p) => p.value === ifModeValue) || IF_PROTOCOLS[0];
}

/**
 * Ensures older saved profiles (which lacked `ifMode`) are cleanly upgraded
 * without breaking existing user data.
 */
export function normalizeProfile(profile) {
  if (!profile) return null;
  const meals = MEAL_COUNT_OPTIONS.includes(Number(profile.meals))
    ? Number(profile.meals)
    : 2;
  const ifMode = profile.ifMode
    ? getIfMeta(profile.ifMode).value
    : meals === 2
      ? '16_8'
      : 'none';

  return {
    gender: profile.gender === 'female' ? 'female' : 'male',
    age: Number(profile.age) || 24,
    height: Number(profile.height) || 165,
    startWeight: Number(profile.startWeight) || 80,
    targetWeight: Number(profile.targetWeight) || 63,
    startWaist: Number(profile.startWaist) || 95,
    activity: getActivityMeta(profile.activity).value,
    goalMode: ['cut_std', 'recomp', 'maintain'].includes(profile.goalMode)
      ? profile.goalMode
      : 'cut_std',
    meals,
    ifMode,
  };
}
