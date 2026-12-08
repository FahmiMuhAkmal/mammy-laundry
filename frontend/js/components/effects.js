// Efek interaksi & animasi mikro (Presentation Layer, tanpa library).
// Semua efek gerak dimatikan otomatis bila pengguna memilih "kurangi gerakan".
import { $, $$ } from '../utils.js';

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

function initScrollProgress() {
  const bar = document.createElement('div');
  bar.className = 'scroll-progress';
  bar.setAttribute('aria-hidden', 'true');
  document.body.appendChild(bar);
  const toTop = $('#toTop');

  const update = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
    toTop.classList.toggle('show', window.scrollY > 500);
  };
  window.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', update);
  window.addEventListener('hashchange', () => requestAnimationFrame(update));
  update();
  toTop.addEventListener('click', () => window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }));
}

function initRipple() {
  document.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('.btn, .addon-chip');
    if (!btn || btn.disabled || reduceMotion) return;
    const r = btn.getBoundingClientRect();
    const size = Math.max(r.width, r.height) * 2;
    const wave = document.createElement('span');
    wave.className = 'ripple';
    Object.assign(wave.style, {
      width: `${size}px`,
      height: `${size}px`,
      left: `${e.clientX - r.left - size / 2}px`,
      top: `${e.clientY - r.top - size / 2}px`,
    });
    btn.appendChild(wave);
    wave.addEventListener('animationend', () => wave.remove());
  });
}

// Kartu layanan & keunggulan sedikit "miring" mengikuti kursor (efek 3D).
function initTilt() {
  if (!finePointer || reduceMotion) return;
  const SELECTOR = '.service-card, .highlight';
  let current = null;
  const reset = (el) => el?.classList.remove('tilting');

  document.addEventListener('pointermove', (e) => {
    const el = e.target.closest(SELECTOR);
    if (current !== el) reset(current);
    current = el;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--rx', `${(-y * 8).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${(x * 10).toFixed(2)}deg`);
    el.style.setProperty('--mx', `${((x + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${((y + 0.5) * 100).toFixed(1)}%`);
    el.classList.add('tilting');
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { reset(current); current = null; });
}

// Teks pada label hero diketik bergantian.
function initRotatingPill() {
  const el = $('#heroPill');
  const messages = [
    '✨ Laundry kiloan terpercaya di Makassar',
    '🏆 Berpengalaman lebih dari 10 tahun',
    '🚚 Gratis antar-jemput Anging Mammiri',
    '🌸 Parfum premium tanpa biaya tambahan',
    '📱 Pesan & lacak cucian secara online',
  ];
  let index = 0;
  if (reduceMotion) {
    setInterval(() => { el.textContent = messages[++index % messages.length]; }, 3500);
    return;
  }
  let chars = Array.from(messages[0]);
  let length = chars.length;
  let deleting = true;
  const tick = () => {
    if (deleting) {
      length -= 1;
      if (length <= 0) {
        deleting = false;
        index = (index + 1) % messages.length;
        chars = Array.from(messages[index]);
      }
    } else {
      length += 1;
    }
    el.textContent = chars.slice(0, Math.max(length, 0)).join('') || '\u00a0';
    let delay = deleting ? 25 : 55;
    if (!deleting && length >= chars.length) {
      deleting = true;
      delay = 2600;
    }
    setTimeout(tick, delay);
  };
  setTimeout(tick, 2600);
}

// Klik area kosong di hero untuk meniup gelembung sabun; gelembung latar ikut bergerak mengikuti kursor.
function initHeroBubbles() {
  const hero = $('.hero');
  const layer = $('.bubbles');
  if (finePointer && !reduceMotion) {
    hero.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      layer.style.transform = `translate(${x * -30}px, ${y * -20}px)`;
    }, { passive: true });
    hero.addEventListener('pointerleave', () => { layer.style.transform = ''; });
  }
  hero.addEventListener('click', (e) => {
    if (reduceMotion || e.target.closest('a, button, input, label, .hero-card')) return;
    const r = hero.getBoundingClientRect();
    for (let i = 0; i < 7; i++) {
      const b = document.createElement('span');
      b.className = 'blown-bubble';
      const size = 10 + Math.random() * 26;
      Object.assign(b.style, {
        width: `${size}px`,
        height: `${size}px`,
        left: `${e.clientX - r.left - size / 2}px`,
        top: `${e.clientY - r.top - size / 2}px`,
        animationDelay: `${i * 40}ms`,
      });
      b.style.setProperty('--dx', `${(Math.random() - 0.5) * 160}px`);
      b.style.setProperty('--dy', `${-60 - Math.random() * 140}px`);
      hero.appendChild(b);
      b.addEventListener('animationend', () => b.remove());
    }
  });
}

// Angka [data-count] menghitung naik saat terlihat di layar.
function initCounters() {
  const run = (el) => {
    const target = Number(el.dataset.count);
    if (reduceMotion) { el.textContent = target; return; }
    const start = performance.now();
    const duration = 1400;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / duration);
      el.textContent = Math.round(target * (1 - (1 - p) ** 3));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      run(entry.target);
      observer.unobserve(entry.target);
    });
  }, { threshold: 0.6 });
  $$('[data-count]').forEach((el) => observer.observe(el));
}

// Langkah "Cara Kerja" menyala bergantian; berhenti saat disentuh/di-hover.
function initStepsCycle() {
  const steps = $$('.steps-grid .step');
  if (!steps.length) return;
  let active = 0;
  let paused = false;
  const setActive = (i) => {
    active = i;
    steps.forEach((s, idx) => s.classList.toggle('active', idx === i));
    $('.steps-progress span')?.style.setProperty('width', `${((i + 1) / steps.length) * 100}%`);
  };
  steps.forEach((step, i) => {
    step.addEventListener('pointerenter', () => { paused = true; setActive(i); });
    step.addEventListener('pointerleave', () => { paused = false; });
    step.addEventListener('click', () => setActive(i));
  });
  setActive(0);
  if (!reduceMotion) {
    setInterval(() => {
      if (!paused && !document.hidden) setActive((active + 1) % steps.length);
    }, 2200);
  }
}

// FAQ: hanya satu jawaban terbuka pada satu waktu.
function initFaq() {
  const items = $$('.faq-item');
  items.forEach((item) => {
    item.addEventListener('toggle', () => {
      if (item.open) items.forEach((other) => { if (other !== item) other.open = false; });
    });
  });
}

export function celebrate() {
  if (reduceMotion) return;
  const colors = ['#0f8b8d', '#ff6f91', '#ffc75f', '#00c9a7', '#845ec2', '#4facfe'];
  const layer = document.createElement('div');
  layer.className = 'confetti';
  layer.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 90; i++) {
    const piece = document.createElement('i');
    Object.assign(piece.style, {
      left: `${Math.random() * 100}%`,
      background: colors[i % colors.length],
      animationDuration: `${2.2 + Math.random() * 1.6}s`,
      animationDelay: `${Math.random() * 0.5}s`,
      borderRadius: Math.random() > 0.5 ? '50%' : '2px',
    });
    piece.style.setProperty('--drift', `${(Math.random() - 0.5) * 220}px`);
    piece.style.setProperty('--spin', `${360 + Math.random() * 720}deg`);
    layer.appendChild(piece);
  }
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 4500);
}

export function initEffects() {
  initScrollProgress();
  initRipple();
  initTilt();
  initRotatingPill();
  initHeroBubbles();
  initCounters();
  initStepsCycle();
  initFaq();
}
