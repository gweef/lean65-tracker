# Lean65 Tracker — โภชนาการ AI & แผนฝึก 3 ระยะ (Multi-User)

เว็บแอปพลิเคชันติดตามโภชนาการด้วย **Google Gemini AI**, จัดตารางฝึกออกกำลังกายอัตโนมัติ **3 ระยะ** ตามอุปกรณ์และข้อจำกัดอาการบาดเจ็บ, ติดตามน้ำหนัก/รอบเอวด้วย **Chart.js** และซิงก์ข้อมูลข้ามอุปกรณ์แบบ Multi-User ผ่าน **Firebase Authentication + Cloud Firestore** (รองรับโหมดออฟไลน์ Local Mode)

โปรเจกต์นี้ถูกจัดโครงสร้างตามมาตรฐานการพัฒนาเว็บสมัยใหม่ด้วย **Native ES Modules (Zero-Build)** เพื่อให้เปิดอ่าน แก้ไข เพิ่มฟีเจอร์ และ Deploy ขึ้น GitHub Pages / Vercel ได้ทันทีโดยไม่ต้องติดตั้ง Build Tool เพิ่มเติม

---

## โครงสร้างโปรเจกต์ (Project Architecture)

```text
lean65/
├── index.html                      # Entry point (Semantic HTML5, โหลด CDN & src/main.js)
├── manifest.json                   # Web App Manifest สำหรับติดตั้งเป็นแอป (PWA)
├── firestore.rules                 # ตัวอย่าง Multi-User Firestore Security Rules
├── assets/
│   └── favicon.svg                 # ไอคอนแท็บเบราว์เซอร์และ PWA (Vector SVG)
├── README.md                       # คู่มือโครงสร้างและการพัฒนาต่อ
├── .gitignore
└── src/
    ├── main.js                     # Bootstrap หลัก เชื่อมต่อ Services, UI และ Views
    ├── styles/
    │   └── main.css                # Custom CSS, Animations และ Tab Active States
    ├── config/
    │   ├── constants.js            # ค่าคงที่, LocalStorage keys, Firestore Rules template
    │   ├── firebase.config.js      # จุดวาง Firebase Config สำหรับ Deploy สาธารณะ
    │   └── tailwind.config.js      # ตั้งค่า Tailwind CSS (darkMode, Prompt font, สี)
    ├── data/
    │   ├── foods.js                # ฐานข้อมูลเมนูงบประหยัด (BUDGET_FOODS)
    │   ├── exercises.js            # ข้อมูลระยะฝึก (STAGE_META) และคลังท่าฝึก 16 ท่า
    │   └── profiles.js             # นิยามระดับกิจกรรม (วัน/สัปดาห์ + ระยะเวลา), รูปแบบ IF และจำนวนมื้อ
    ├── utils/
    │   ├── storage.js              # ตัวช่วยอ่าน/เขียน localStorage อย่างปลอดภัย
    │   ├── format.js               # จัดการวันที่, escapeHtml (กัน XSS), copyToClipboard
    │   ├── image.js                # ย่อขนาดรูปภาพด้วย Canvas (Max 1024px) ก่อนส่ง AI
    │   └── audio.js                # เสียงบี๊บเตือนหมดเวลาพักด้วย Web Audio API
    ├── store/
    │   └── appState.js             # Central State Store และ createEmptyState()
    ├── services/
    │   ├── nutritionEngine.js      # สูตรคำนวณ BMR, TDEE, Macros, BMI และ ETA
    │   ├── workoutEngine.js        # ระบบคัดกรองท่าฝึกตามอุปกรณ์/อาการบาดเจ็บและจัดตาราง
    │   ├── firebaseService.js      # Auth (Popup/Redirect), Firestore Sync, Sanitizer, Migration
    │   ├── geminiService.js        # เชื่อมต่อ Google Gemini API วิเคราะห์อาหารจากข้อความ/รูป
    │   └── backupService.js        # ระบบส่งออก (Export) และนำเข้า (Import) ไฟล์ JSON
    ├── ui/
    │   ├── toast.js                # ระบบแจ้งเตือน Toast
    │   ├── modal.js                # ควบคุม Pop-up Modal (Planner & Settings + ปุ่ม Esc)
    │   ├── navigation.js           # ระบบสลับแท็บ 5 หน้า (Desktop Pill + Mobile Bottom Bar)
    │   ├── theme.js                # สลับธีม Dark / Light
    │   └── timer.js                # ตัวจับเวลาพัก / เซอร์กิต
    └── views/
        ├── authView.js             # หน้า Auth Gate, Cloud Loading Gate และข้อมูลบัญชี
        ├── onboardingView.js       # หน้าตั้งค่าครั้งแรก + การ์ดพรีวิวโภชนาการ
        ├── homeView.js             # แท็บ 1: หน้าหลัก (KPI, รายวัน, รายสัปดาห์, Roadmap)
        ├── foodView.js             # แท็บ 2: อาหาร & Gemini AI
        ├── workoutView.js          # แท็บ 3: แผนฝึก 3 ระยะ & Pop-up จัดตาราง
        ├── progressView.js         # แท็บ 4: กราฟ Chart.js & ตารางบันทึกประจำสัปดาห์
        ├── goalsView.js            # แท็บ 5: Smart Auto-Planner ปรับเป้าหมาย
        └── settingsView.js         # หน้าต่างตั้งค่า (Gemini, Firebase, Rules, JSON Backup)
```

---

## วิธีรันทดสอบในเครื่อง (Local Development)

> **สำคัญ:** เนื่องจากโปรเจกต์ใช้ Native ES Modules (`<script type="module">`) ต้องเปิดผ่าน Local HTTP Server ไม่ควรดับเบิลคลิกเปิดไฟล์แบบ `file://` โดยตรง

เลือกใช้วิธีใดวิธีหนึ่ง:

1. **Python (ติดตั้งมาในเครื่องแล้ว):**
   ```powershell
   py -m http.server 5500
   ```
   จากนั้นเปิดเบราว์เซอร์ไปที่ `http://localhost:5500`

2. **VS Code Extension:**
   ติดตั้ง **Live Server** แล้วคลิกขวาที่ `index.html` → **Open with Live Server**

---

## การตั้งค่าและ Deploy

### 1. ตั้งค่า Firebase (สำหรับซิงก์ข้ามอุปกรณ์)
- เปิดไฟล์ `src/config/firebase.config.js` แล้วแทนที่ `MY_FIREBASE_CONFIG = null` ด้วย Config จาก Firebase Console (หรือกรอกผ่านปุ่ม **ตั้งค่า Firebase Config ส่วนตัว** ในหน้าแอป)
- นำ Rules ในไฟล์ `firestore.rules` ไปวางใน **Firebase Console → Firestore Database → Rules** (รองรับทั้งข้อมูลหลัก `users/{uid}/lean65/state` และปุ่มลัดเมนู `users/{uid}/lean65/quickFoods` ที่ซิงก์เรียลไทม์แยกอิสระข้ามอุปกรณ์)
- เปิดใช้งาน **Google Sign-In** ใน **Firebase Console → Authentication → Sign-in method** และเพิ่มโดเมนของคุณใน **Authorized domains**

### 2. ตั้งค่า Google Gemini API (สำหรับคำนวณแคลอรี AI)
- **ห้ามใส่ Gemini API Key ลงในโค้ดบน GitHub Public**
- ให้ผู้ใช้กรอก Key ผ่านปุ่ม **ตั้งค่า API Key** ในแอป (ระบบเก็บไว้เฉพาะใน `localStorage` ของเครื่องผู้ใช้)

### 3. Deploy ขึ้น GitHub Pages / Vercel / Netlify
- อัปโหลดโฟลเดอร์โปรเจกต์นี้ขึ้น GitHub แล้วเปิด **GitHub Pages** (Branch `main`, Root `/`) หรือเชื่อมกับ **Vercel** ได้ทันทีโดยไม่ต้องตั้งค่า Build Command

---

## แนวทางการพัฒนาต่อ (Extending the Project)

- **เพิ่มเมนูอาหารด่วน:** แก้ไขอาเรย์ `BUDGET_FOODS` ใน `src/data/foods.js`
- **เพิ่มท่าออกกำลังกาย / ข้อจำกัดใหม่:** เพิ่มรายการใน `EXERCISE_LIBRARY` ใน `src/data/exercises.js`
- **ปรับระดับกิจกรรมหรือรูปแบบ IF:** แก้ไข `ACTIVITY_LEVELS` และ `IF_PROTOCOLS` ใน `src/data/profiles.js` (จะมีผลทั้งหน้าฟอร์ม แผนโภชนาการ และแผนออกกำลังกายทันที)
- **ปรับสูตรคำนวณแคลอรี/โปรตีน:** แก้ไขที่ `src/services/nutritionEngine.js`
- **เพิ่มแท็บหรือฟีเจอร์ใหม่:** สร้างไฟล์ View ใหม่ใน `src/views/` แล้วลงทะเบียนใน `src/main.js`
