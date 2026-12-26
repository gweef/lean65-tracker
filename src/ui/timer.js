/**
 * Built-in Rest & Circuit Countdown Timer controller.
 */

import { playTimerBeep } from '../utils/audio.js';
import { showToast } from './toast.js';

let timerSec = 60;
let timerDefault = 60;
let timerId = null;

function updateTimerUI() {
  const display = document.getElementById('timer-display');
  if (!display) return;
  const minutes = String(Math.floor(timerSec / 60)).padStart(2, '0');
  const seconds = String(timerSec % 60).padStart(2, '0');
  display.textContent = `${minutes}:${seconds}`;
}

function setToggleLabel(text) {
  const btn = document.getElementById('btn-timer-toggle');
  if (btn) btn.textContent = text;
}

export function startTimer(seconds) {
  if (typeof seconds === 'number') {
    timerSec = seconds;
    timerDefault = seconds;
  }
  clearInterval(timerId);
  updateTimerUI();
  setToggleLabel('หยุดชั่วคราว');

  timerId = setInterval(() => {
    timerSec -= 1;
    updateTimerUI();
    if (timerSec <= 0) {
      clearInterval(timerId);
      timerId = null;
      setToggleLabel('เริ่มจับเวลา');
      playTimerBeep();
      showToast('หมดเวลาพักแล้ว! เริ่มเซ็ตถัดไปได้เลย');
    }
  }, 1000);
}

export function pauseTimer() {
  clearInterval(timerId);
  timerId = null;
  setToggleLabel('เริ่มจับเวลา');
}

export function resetTimer() {
  clearInterval(timerId);
  timerId = null;
  timerSec = timerDefault;
  updateTimerUI();
  setToggleLabel('เริ่มจับเวลา');
}

export function initTimerEvents() {
  document.querySelectorAll('.timer-preset').forEach((btn) => {
    btn.addEventListener('click', () => startTimer(Number(btn.dataset.sec)));
  });

  document.getElementById('btn-timer-toggle')?.addEventListener('click', () => {
    if (timerId) pauseTimer();
    else startTimer(timerSec > 0 ? timerSec : timerDefault);
  });

  document.getElementById('btn-timer-reset')?.addEventListener('click', resetTimer);
}
