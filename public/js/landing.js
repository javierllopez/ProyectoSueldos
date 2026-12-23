/* Lógica interactiva minimalista de la landing page de Nómina Activa (sin JS inline / compatible CSP) */

function initHeroVideo() {
  const video = document.getElementById('hero-brand-video');
  if (!video) return;

  video.loop = false;

  const freezeOnLastFrame = () => {
    if (Number.isFinite(video.duration) && video.duration > 0) {
      try {
        video.currentTime = Math.max(0, video.duration - 0.05);
      } catch (_) {}
    }
    video.pause();
  };

  const prefersReducedMotion =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (prefersReducedMotion) {
    if (video.readyState >= 1) {
      freezeOnLastFrame();
    } else {
      video.addEventListener('loadedmetadata', freezeOnLastFrame, { once: true });
    }
    return;
  }

  video.addEventListener('ended', () => {
    video.pause();
  });

  const playPromise = video.play();
  if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch(() => {
      // Si el navegador bloquea autoplay, mostramos el último cuadro con la marca visible.
      if (video.readyState >= 1) {
        freezeOnLastFrame();
      } else {
        video.addEventListener('loadedmetadata', freezeOnLastFrame, { once: true });
      }
    });
  }
}

function initMobileNav() {
  const toggleBtn = document.getElementById('mobile-menu-toggle');
  const navLinks = document.getElementById('primary-nav-links');
  if (!toggleBtn || !navLinks) return;

  const closeMenu = () => {
    navLinks.classList.remove('is-open');
    toggleBtn.setAttribute('aria-expanded', 'false');
  };

  toggleBtn.addEventListener('click', () => {
    const isOpen = navLinks.classList.toggle('is-open');
    toggleBtn.setAttribute('aria-expanded', String(isOpen));
  });

  navLinks.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', closeMenu);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && navLinks.classList.contains('is-open')) closeMenu();
  });
}

function initDemoModal() {
  const modal = document.getElementById('demo-modal');
  const form = document.getElementById('demo-request-form');
  const closeBtn = document.getElementById('demo-modal-close');
  const cancelBtn = document.getElementById('demo-modal-cancel');
  const submitBtn = document.getElementById('demo-submit-btn');
  const alertBox = document.getElementById('demo-form-alert');
  const fullNameInput = document.getElementById('demo-full-name');
  if (!modal || !form || !submitBtn || !alertBox) return;

  const defaultSubmitLabel = submitBtn.textContent;
  let lastTrigger = null;

  const clearAlert = () => {
    alertBox.textContent = '';
    alertBox.className = 'demo-alert';
  };

  const showAlert = (message, type) => {
    alertBox.textContent = message;
    alertBox.className = `demo-alert is-visible ${type === 'success' ? 'demo-alert-success' : 'demo-alert-error'}`;
  };

  const openModal = (trigger) => {
    lastTrigger = trigger || null;
    clearAlert();
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    if (fullNameInput) setTimeout(() => fullNameInput.focus(), 40);
  };

  const closeModal = () => {
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    if (lastTrigger && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus();
    }
  };

  document.querySelectorAll('[data-open-demo-modal="true"]').forEach((trigger) => {
    trigger.addEventListener('click', (event) => {
      event.preventDefault();
      openModal(trigger);
    });
  });

  if (closeBtn) closeBtn.addEventListener('click', closeModal);
  if (cancelBtn) cancelBtn.addEventListener('click', closeModal);
  modal.addEventListener('click', (event) => {
    if (event.target === modal) closeModal();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && modal.classList.contains('is-open')) closeModal();
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearAlert();

    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }

    const formData = new FormData(form);
    const payload = {
      fullName: String(formData.get('fullName') || '').trim(),
      email: String(formData.get('email') || '').trim(),
      organization: String(formData.get('organization') || '').trim(),
      profile: String(formData.get('profile') || ''),
      phone: String(formData.get('phone') || '').trim(),
      message: String(formData.get('message') || '').trim(),
      website: String(formData.get('website') || '').trim(),
    };

    submitBtn.disabled = true;
    submitBtn.textContent = 'Enviando...';

    try {
      const response = await fetch('/api/v1/public/demo-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const msg =
          body?.error?.message ||
          'No pudimos enviar tu solicitud. Revisá los datos o escribinos a demo@nominaactiva.com.ar.';
        showAlert(msg, 'error');
        return;
      }

      form.reset();
      showAlert(
        body?.message || 'Recibimos tu solicitud. Te vamos a contactar a la brevedad para coordinar la demo.',
        'success'
      );
    } catch (_) {
      showAlert(
        'Ocurrió un error de conexión. Intentá nuevamente o escribinos a demo@nominaactiva.com.ar.',
        'error'
      );
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = defaultSubmitLabel;
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initHeroVideo();
  initMobileNav();
  initDemoModal();
});
