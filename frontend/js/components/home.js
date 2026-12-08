import { $, $$, esc, rupiah, animateNumber } from '../utils.js';
import { store } from '../store.js';
import { navigate } from '../router.js';


function renderBubbles() {
  const container = $('.bubbles');
  for (let i = 0; i < 16; i++) {
    const b = document.createElement('span');
    const size = 14 + Math.random() * 46;
    Object.assign(b.style, {
      width: `${size}px`,
      height: `${size}px`,
      left: `${Math.random() * 100}%`,
      animationDuration: `${9 + Math.random() * 12}s`,
      animationDelay: `${-Math.random() * 15}s`,
    });
    container.appendChild(b);
  }
}

function renderServices({ services, addons }) {
  $('#servicesGrid').innerHTML = services.map((s, i) => `
    <article class="card service-card reveal" style="--delay:${i * 80}ms" data-service="${esc(s.code)}" tabindex="0" role="button" aria-label="Pesan ${esc(s.name)}">
      ${s.code === 'CUCI_LIPAT' ? '<span class="tag">TERLARIS</span>' : ''}
      <div class="icon">${esc(s.icon)}</div>
      <h3>${esc(s.name)}</h3>
      <p class="muted">${esc(s.description)}</p>
      <div class="price">${rupiah(s.unitPrice)} <small>/ ${esc(s.unit)}</small></div>
      <div class="eta">⏱️ Estimasi ${s.estimateDays} hari</div>
      <span class="card-cta">Pesan layanan ini →</span>
    </article>`).join('');

  $('#addonsStrip').innerHTML = addons.map((a) => `<div class="addon-chip">➕ <b>${esc(a.name)}</b> · ${esc(a.priceLabel)}</div>`).join('');

  $('#footerServices').innerHTML = services.map((s) => `<li>${esc(s.name)} — ${rupiah(s.unitPrice)}/${esc(s.unit)}</li>`).join('');
  observeReveal();
}

function initQuickCalc() {
  const range = $('#qcRange');
  const update = () => {
    const cuciLipat = store.state.catalog?.services.find((s) => s.code === 'CUCI_LIPAT');
    const kg = Number(range.value);
    const ratio = (kg - range.min) / (range.max - range.min);
    $('#qcWeight').textContent = kg.toLocaleString('id-ID');
    animateNumber($('#qcTotal'), kg * (cuciLipat?.unitPrice ?? 8000));
    range.style.background = `linear-gradient(90deg, var(--primary) ${ratio * 100}%, var(--border) 0)`;
    // Perkiraan kasar: 1 kg ≈ 4 potong pakaian harian.
    $('#qcHint').textContent = `± ${Math.round(kg * 4)} potong pakaian harian`;
    $('#qcBasket').style.transform = `scale(${(0.8 + ratio * 0.7).toFixed(2)})`;
    $$('.qc-preset').forEach((b) => b.classList.toggle('active', Number(b.dataset.kg) === kg));
  };
  range.addEventListener('input', update);
  store.subscribe((_, patch) => { if (patch.catalog) update(); });
  update();

  $('.qc-presets').addEventListener('click', (e) => {
    const preset = e.target.closest('.qc-preset');
    if (!preset) return;
    range.value = preset.dataset.kg;
    update();
    const total = $('#qcTotal');
    total.classList.remove('bump');
    void total.offsetWidth;
    total.classList.add('bump');
  });

  $('#qcOrder').addEventListener('click', () => {
    store.setState({ preselect: { items: [{ serviceCode: 'CUCI_LIPAT', quantity: Number(range.value) }] } });
    navigate('/pesan');
  });
}

let revealObserver;
export function observeReveal() {
  revealObserver ??= new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) {
        e.target.classList.add('visible');
        // Jeda bertahap hanya untuk animasi masuk, setelah itu dihapus agar hover tetap responsif.
        e.target.addEventListener('transitionend', () => e.target.style.removeProperty('--delay'), { once: true });
        revealObserver.unobserve(e.target);
      }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll('.reveal:not(.visible)').forEach((el) => revealObserver.observe(el));
}

export function initHome() {
  renderBubbles();
  initQuickCalc();
  observeReveal();

  const pickService = (card) => {
    store.setState({ preselect: { items: [{ serviceCode: card.dataset.service }] } });
    navigate('/pesan');
  };
  $('#servicesGrid').addEventListener('click', (e) => {
    const card = e.target.closest('[data-service]');
    if (card) pickService(card);
  });
  $('#servicesGrid').addEventListener('keydown', (e) => {
    const card = e.target.closest('[data-service]');
    if (card && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      pickService(card);
    }
  });

  store.subscribe((state, patch) => { if (patch.catalog) renderServices(state.catalog); });
}
