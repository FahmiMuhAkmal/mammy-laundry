// [Behavioral - Observer] State global aplikasi; komponen berlangganan perubahan state.
export class Store {
  #state;
  #listeners = new Set();

  constructor(initial) {
    this.#state = initial;
  }

  get state() {
    return this.#state;
  }

  setState(patch) {
    this.#state = { ...this.#state, ...patch };
    this.#listeners.forEach((listener) => listener(this.#state, patch));
  }

  subscribe(listener) {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }
}

export const store = new Store({
  catalog: null,
  paymentMethods: [],
  route: 'home',
  routeParam: null,
  preselect: null,
  adminKey: sessionStorage.getItem('mammyAdminKey'),
  lastPhone: localStorage.getItem('mammyPhone') || '',
});
