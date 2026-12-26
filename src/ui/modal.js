/**
 * Modal lifecycle controller for Settings Modal and Workout Planner Pop-up Modal.
 */

let onBeforeOpenPlanner = () => {};
let onBeforeOpenSettings = () => {};

export function configureModals({ beforeOpenPlanner, beforeOpenSettings } = {}) {
  if (beforeOpenPlanner) onBeforeOpenPlanner = beforeOpenPlanner;
  if (beforeOpenSettings) onBeforeOpenSettings = beforeOpenSettings;
}

export function openPlannerModal() {
  onBeforeOpenPlanner();
  document.getElementById('workout-planner-modal')?.classList.remove('hidden');
  document.body.classList.add('overflow-hidden');
}

export function closePlannerModal() {
  document.getElementById('workout-planner-modal')?.classList.add('hidden');
  document.body.classList.remove('overflow-hidden');
}

export function openSettingsModal() {
  onBeforeOpenSettings();
  document.getElementById('settings-modal')?.classList.remove('hidden');
}

export function closeSettingsModal() {
  document.getElementById('settings-modal')?.classList.add('hidden');
}

export function initModalEvents() {
  const settingsModal = document.getElementById('settings-modal');
  const plannerModal = document.getElementById('workout-planner-modal');

  // Settings modal triggers
  ['btn-open-settings', 'btn-auth-settings', 'btn-food-open-key', 'btn-banner-open-rules'].forEach(
    (id) => {
      document.getElementById(id)?.addEventListener('click', openSettingsModal);
    }
  );
  document.getElementById('btn-close-settings')?.addEventListener('click', closeSettingsModal);
  settingsModal?.addEventListener('click', (e) => {
    if (e.target === settingsModal) closeSettingsModal();
  });

  // Planner modal triggers
  document.getElementById('btn-open-planner-modal')?.addEventListener('click', openPlannerModal);
  document.getElementById('btn-close-planner-modal')?.addEventListener('click', closePlannerModal);
  document.getElementById('btn-cancel-planner-modal')?.addEventListener('click', closePlannerModal);
  plannerModal?.addEventListener('click', (e) => {
    if (e.target === plannerModal) closePlannerModal();
  });

  // Close active modals on Escape key
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (plannerModal && !plannerModal.classList.contains('hidden')) closePlannerModal();
    if (settingsModal && !settingsModal.classList.contains('hidden')) closeSettingsModal();
  });
}
