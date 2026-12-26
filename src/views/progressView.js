/**
 * Tab 4: Progress Tracking View (Weekly Check-ins Table + Dual-Axis Chart.js).
 */

import { persistStateToCloud } from '../services/firebaseService.js';
import { appStore } from '../store/appState.js';
import { showToast } from '../ui/toast.js';
import { escapeHtml, todayStr } from '../utils/format.js';

let progressChartInstance = null;
let onProgressMutated = () => {};

export function destroyProgressChart() {
  if (progressChartInstance) {
    progressChartInstance.destroy();
    progressChartInstance = null;
  }
}

export function renderProgressChart() {
  const state = appStore.state;
  const canvas = document.getElementById('progress-chart');
  if (!canvas || !state || !state.profile || typeof window.Chart === 'undefined') return;

  destroyProgressChart();

  const isDark = document.documentElement.classList.contains('dark');
  const gridColor = isDark ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)';
  const tickColor = isDark ? '#94a3b8' : '#475569';
  const targetMin = Math.max(40, state.profile.targetWeight - 2);
  const targetMax = state.profile.targetWeight + 2;

  const badge = document.getElementById('chart-target-zone-badge');
  if (badge) {
    badge.textContent = `โซนเป้าหมาย ${targetMin.toFixed(0)}–${targetMax.toFixed(0)} กก.`;
  }

  const asc = [...(state.checkins || [])].sort((a, b) => a.date.localeCompare(b.date));
  const labels = asc.length ? asc.map((c) => c.date) : [todayStr()];
  const weights = asc.length ? asc.map((c) => c.weight) : [state.profile.startWeight];
  const waists = asc.length ? asc.map((c) => c.waist) : [state.profile.startWaist];

  const targetZonePlugin = {
    id: 'targetZone',
    beforeDatasetsDraw(chart) {
      const {
        ctx,
        chartArea: { left, right },
        scales: { y },
      } = chart;
      if (!y) return;
      const yTop = y.getPixelForValue(targetMax);
      const yBot = y.getPixelForValue(targetMin);
      ctx.save();
      ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
      ctx.fillRect(left, yTop, right - left, yBot - yTop);
      ctx.restore();
    },
  };

  progressChartInstance = new window.Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'น้ำหนัก (กก.)',
          data: weights,
          yAxisID: 'y',
          borderColor: '#10b981',
          backgroundColor: 'rgba(16,185,129,0.2)',
          tension: 0.3,
          pointRadius: 4,
          borderWidth: 2.5,
        },
        {
          label: 'รอบเอว (ซม.)',
          data: waists,
          yAxisID: 'y1',
          borderColor: '#06b6d4',
          backgroundColor: 'rgba(6,182,212,0.2)',
          tension: 0.3,
          pointRadius: 4,
          borderWidth: 2.5,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: {
            color: tickColor,
            font: { family: 'Prompt', size: 11 },
          },
        },
      },
      scales: {
        x: { grid: { color: gridColor }, ticks: { color: tickColor } },
        y: {
          position: 'left',
          grid: { color: gridColor },
          ticks: { color: '#10b981' },
          suggestedMin: targetMin - 3,
        },
        y1: {
          position: 'right',
          grid: { drawOnChartArea: false },
          ticks: { color: '#06b6d4' },
        },
      },
    },
    plugins: [targetZonePlugin],
  });
}

export function renderProgress() {
  const state = appStore.state;
  if (!state || !state.profile) return;

  const sorted = [...(state.checkins || [])].sort((a, b) => b.date.localeCompare(a.date));
  const tbody = document.getElementById('checkin-table-body');
  tbody.innerHTML = '';

  if (sorted.length === 0) {
    tbody.innerHTML =
      '<tr><td colspan="5" class="py-4 text-center text-slate-400">ยังไม่มีประวัติการบันทึก</td></tr>';
  } else {
    sorted.forEach((c) => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td class="py-2.5 pr-2 font-semibold whitespace-nowrap">${escapeHtml(c.date)}</td>
        <td class="py-2.5 px-2 font-bold text-emerald-500">${Number(c.weight).toFixed(1)} กก.</td>
        <td class="py-2.5 px-2 font-bold text-cyan-500">${Number(c.waist).toFixed(1)} ซม.</td>
        <td class="py-2.5 px-2 text-slate-500 dark:text-slate-400">${escapeHtml(c.note || '-')}</td>
        <td class="py-2.5 pl-2 text-right"><button type="button" class="text-rose-500 font-bold hover:underline">ลบ</button></td>
      `;
      tr.querySelector('button').onclick = () => {
        state.checkins = state.checkins.filter((x) => x.id !== c.id);
        persistStateToCloud();
        renderProgress();
        onProgressMutated();
      };
      tbody.appendChild(tr);
    });
  }

  const asc = [...sorted].reverse();
  const analysis = document.getElementById('progress-coach-analysis');
  if (asc.length >= 2 && analysis) {
    const diffW = (asc[asc.length - 1].weight - asc[0].weight).toFixed(1);
    const diffWaist = (asc[asc.length - 1].waist - asc[0].waist).toFixed(1);
    analysis.textContent = `ตั้งแต่เริ่มบันทึก น้ำหนักเปลี่ยน ${diffW} กก. และรอบเอวเปลี่ยน ${diffWaist} ซม. ${
      Number(diffWaist) < 0
        ? 'รอบเอวลดลงชัดเจน แปลว่าไขมันหน้าท้องกำลังลดลงจริงครับ!'
        : 'เน้นคุมแคลอรีและฝึกเวทต่อเนื่องอีก 2 สัปดาห์แล้วมาดูผลกันครับ'
    }`;
  }

  renderProgressChart();
}

export function initProgressEvents({ onChange }) {
  onProgressMutated = onChange || (() => {});

  document.getElementById('checkin-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const state = appStore.state;
    if (!state) return;

    state.checkins = state.checkins || [];
    state.checkins.push({
      id: `ci_${Date.now()}`,
      date: document.getElementById('ci-date').value || todayStr(),
      weight: Number(document.getElementById('ci-weight').value),
      waist: Number(document.getElementById('ci-waist').value),
      note: document.getElementById('ci-note').value.trim(),
    });

    persistStateToCloud();
    renderProgress();
    onProgressMutated();

    document.getElementById('ci-weight').value = '';
    document.getElementById('ci-waist').value = '';
    document.getElementById('ci-note').value = '';
    showToast('บันทึกน้ำหนักและรอบเอวเรียบร้อยแล้ว!');
  });
}
