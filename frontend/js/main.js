// Titik masuk aplikasi frontend (Presentation Layer)
import { $ } from './utils.js';
import { api } from './api.js';
import { store } from './store.js';
import { initRouter } from './router.js';
import { initUi, toastError } from './components/ui.js';
import { initHome } from './components/home.js';
import { initOrderWizard } from './components/orderWizard.js';
import { initTracking } from './components/tracking.js';
import { initHistory } from './components/history.js';
import { initAdmin } from './components/admin.js';
import { initEffects } from './components/effects.js';

function initNavbar() {
  const navbar = $('#navbar');
  const onScroll = () => navbar.classList.toggle('scrolled', window.scrollY > 10);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  $('#navToggle').addEventListener('click', () => {
    const open = $('#navLinks').classList.toggle('open');
    $('#navToggle').setAttribute('aria-expanded', String(open));
  });
  $('#year').textContent = new Date().getFullYear();
}

async function loadCatalog() {
  try {
    store.setState({ catalog: await api.getCatalog() });
  } catch (err) {
    toastError(err);
    $('#servicesGrid').innerHTML = '<div class="empty" style="grid-column:1/-1"><span class="big">⚠️</span>Gagal memuat layanan. Coba muat ulang halaman.</div>';
  }
}

initUi();
initNavbar();
initHome();
initOrderWizard();
initTracking();
initHistory();
initAdmin();
initEffects();
initRouter();
loadCatalog();
