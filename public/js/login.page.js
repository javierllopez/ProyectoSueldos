import { initLoginForm, checkAlreadyAuthenticated } from './auth.js?v=2.3';

function initPasswordToggle() {
  const toggleBtn = document.getElementById('btn-toggle-password');
  const passwordInput = document.getElementById('password');
  const icon = document.getElementById('password-toggle-icon');
  if (!toggleBtn || !passwordInput || !icon) return;

  toggleBtn.addEventListener('click', () => {
    const show = passwordInput.type === 'password';
    passwordInput.type = show ? 'text' : 'password';
    icon.className = show ? 'ti ti-eye-off' : 'ti ti-eye';
    toggleBtn.setAttribute('aria-pressed', String(show));
  });
}

initPasswordToggle();
checkAlreadyAuthenticated();
initLoginForm();
