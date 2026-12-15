// Thin wrapper around fetch() for talking to the CardTracker server.

// Sends a request and returns the parsed JSON body. Throws an Error carrying
// the server's error message (or the status code) when the response isn't 2xx.
async function request(url, options = {}) {
  const res = await fetch(url, options);
  // Signed out or session expired: tell the app to show the sign-in screen.
  // (Sign-in requests handle their own 401 "wrong password" message.)
  if (res.status === 401 && !url.startsWith('/api/auth/')) {
    window.dispatchEvent(new Event('cardtracker:signed-out'));
  }
  // 204 No Content has no body to parse.
  if (res.status === 204) return null;
  // Tolerate empty or non-JSON bodies instead of failing on the parse.
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}

// Builds fetch options for a JSON request. The body is left out when not given.
const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: body === undefined ? undefined : JSON.stringify(body),
});

// One function per server endpoint. Creating and updating a card send FormData
// (not JSON) because they can include a photo; the browser sets the multipart
// Content-Type header itself.
export const api = {
  authStatus: () => request('/api/auth/status'),
  me: () => request('/api/auth/me'),
  setup: (body) => request('/api/auth/setup', json('POST', body)),
  shops: () => request('/api/auth/shops'),
  listBoxes: () => request('/api/products'),
  createBox: (formData) => request('/api/products', { method: 'POST', body: formData }),
  updateBox: (id, formData) => request(`/api/products/${id}`, { method: 'PUT', body: formData }),
  deleteBox: (id) => request(`/api/products/${id}`, { method: 'DELETE' }),
  catalogBoxes: () => request('/api/catalog/boxes'),
  listBreaks: () => request('/api/breaks'),
  getBreak: (id) => request(`/api/breaks/${id}`),
  createBreak: (body) => request('/api/breaks', json('POST', body)),
  updateBreak: (id, body) => request(`/api/breaks/${id}`, json('PUT', body)),
  updateSpot: (breakId, spotId, body) => request(`/api/breaks/${breakId}/spots/${spotId}`, json('PUT', body)),
  catalogBreaks: () => request('/api/catalog/breaks'),
  reserveSpot: (breakId, spotId) => request(`/api/catalog/breaks/${breakId}/spots/${spotId}/reserve`, json('POST')),
  cancelSpot: (breakId, spotId) => request(`/api/catalog/breaks/${breakId}/spots/${spotId}/cancel`, json('POST')),
  catalog: (params) => request(`/api/catalog?${new URLSearchParams(params)}`),
  switchShop: (shopId) => request('/api/auth/switch-shop', json('POST', { shopId })),
  signup: (body) => request('/api/auth/signup', json('POST', body)),
  login: (body) => request('/api/auth/login', json('POST', body)),
  logout: () => request('/api/auth/logout', json('POST')),
  listCards: (params) => request(`/api/cards?${new URLSearchParams(params)}`),
  stats: () => request('/api/cards/stats'),
  getCard: (id) => request(`/api/cards/${id}`),
  createCard: (formData) => request('/api/cards', { method: 'POST', body: formData }),
  updateCard: (id, formData) => request(`/api/cards/${id}`, { method: 'PUT', body: formData }),
  deleteCard: (id) => request(`/api/cards/${id}`, { method: 'DELETE' }),
  checkPrices: () => request('/api/prices/check', json('POST')),
  alerts: () => request('/api/alerts'),
  markAlertsRead: () => request('/api/alerts/read', json('POST')),
  pushPublicKey: () => request('/api/push/public-key'),
  pushSubscribe: (sub) => request('/api/push/subscribe', json('POST', sub)),
  pushUnsubscribe: (endpoint) => request('/api/push/unsubscribe', json('POST', { endpoint })),
  pushTest: () => request('/api/push/test', json('POST')),
};
