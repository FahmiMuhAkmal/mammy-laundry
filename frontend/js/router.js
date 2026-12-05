// Router berbasis hash: #/, #/pesan, #/lacak/KODE, #/riwayat, #/admin
import { $$ } from './utils.js';
import { store } from './store.js';

const ROUTES = ['home', 'pesan', 'lacak', 'riwayat', 'admin'];

export function navigate(path) {
  location.hash = path;
}

export function initRouter() {
  const render = () => {
    const [, name = '', param] = location.hash.split('/');
    const route = ROUTES.includes(name) ? name : 'home';
    $$('.page').forEach((p) => { p.hidden = p.dataset.page !== route; });
    $$('.nav-links a').forEach((a) => a.classList.toggle('active', a.dataset.route === route));
    $$('.nav-links').forEach((n) => n.classList.remove('open'));
    window.scrollTo({ top: 0, behavior: 'instant' });
    store.setState({ route, routeParam: param ? decodeURIComponent(param) : null });
  };
  window.addEventListener('hashchange', render);
  render();
}
