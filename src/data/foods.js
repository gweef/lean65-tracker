/**
 * Static database of default quick-add budget Thai meals.
 * สามารถเพิ่ม แก้ไข หรือจัดหมวดหมู่เมนูแนะนำเริ่มต้นได้ที่ไฟล์นี้โดยตรง
 */
export const BUDGET_FOODS = [
  {
    name: 'ก๋วยเตี๋ยวเส้นหมี่/วุ้นเส้นไม่กระเทียมเจียว',
    kcal: 340,
    pro: 28,
    carb: 46,
    fat: 5,
  },
  {
    name: 'อกไก่ต้ม 200g + ข้าวสวย 1.5 ทัพพี',
    kcal: 520,
    pro: 62,
    carb: 58,
    fat: 4,
  },
  {
    name: 'ไข่ตุ๋นไมโครเวฟ 3 ฟอง + ข้าวสวย',
    kcal: 420,
    pro: 23,
    carb: 46,
    fat: 15,
  },
  {
    name: 'สุกี้น้ำไก่/หมู วุ้นเส้นน้อย',
    kcal: 360,
    pro: 34,
    carb: 38,
    fat: 7,
  },
  {
    name: 'ปลากระป๋อง + ไข่ต้ม 2 ฟอง + ผักสด',
    kcal: 350,
    pro: 36,
    carb: 10,
    fat: 19,
  },
  {
    name: 'ไข่ต้ม 2 ฟองเสริมโปรตีน',
    kcal: 140,
    pro: 12,
    carb: 1,
    fat: 10,
  },
];

/**
 * Returns a fresh, mutable copy of the default quick foods with stable IDs.
 */
export function createDefaultQuickFoods() {
  return BUDGET_FOODS.map((food, idx) => ({
    id: `qf_default_${idx + 1}`,
    ...food,
    source: 'default',
  }));
}
