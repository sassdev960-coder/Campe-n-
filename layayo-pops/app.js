/* ==========================================================================
   LaYayo Pops Industries · Mostrador digital
   Frontend sin dependencias, conectado a Supabase mediante conexion.js.
   La sesión vive solo en memoria; los datos sensibles los filtra el servidor.
   ========================================================================== */
(function () {
  'use strict';

  const api = new LayayoAPI();
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const store = {
    state: null,
    route: '/inicio',
    lastSync: null,
    refreshing: false,
    refreshPromise: null,
    refreshError: null,
    deferredRender: false,
    mutating: false,
    loginMessage: null,
  };

  const ui = {
    search: {},
    tab: { '/proformas': 'all', '/pedidos': 'all', '/ventas': 'all', '/inventario': 'catalog', '/movimientos': 'all' },
    invCategory: 'all',
    invLow: false,
    invSearch: '',
    movSearch: '',
    reportsPeriod: '30d',
    auditSearch: '',
  };

  const KIND = {
    quotes: { key: 'quotes', label: 'Proforma', plural: 'Proformas', article: 'la', icon: 'file', tile: 'fresa', perm: 'quotes', numberPrefix: 'PRO' },
    orders: { key: 'orders', label: 'Pedido', plural: 'Pedidos', article: 'el', icon: 'clipboard', tile: 'mango', perm: 'orders', numberPrefix: 'PED' },
    sales: { key: 'sales', label: 'Venta', plural: 'Ventas', article: 'la', icon: 'receipt', tile: 'menta', perm: 'sales', numberPrefix: 'VTA' },
  };

  const PAYMENT_METHODS = [
    { value: 'Efectivo', hint: 'Cobro al contado', icon: 'banknote' },
    { value: 'Transferencia', hint: 'Pago bancario o QR', icon: 'card' },
    { value: 'Crédito', hint: 'Queda saldo por cobrar', icon: 'clock' },
  ];

  const PERMISSIONS = [
    { key: 'products', label: 'Ver catálogo', desc: 'Consulta productos y precios de venta.', group: 'Ventas' },
    { key: 'stock', label: 'Ver stock y movimientos', desc: 'Stock disponible, mínimos y kardex.', group: 'Ventas' },
    { key: 'quotes', label: 'Proformas', desc: 'Crear, convertir y anular proformas.', group: 'Ventas' },
    { key: 'orders', label: 'Pedidos', desc: 'Crear pedidos y convertirlos en venta.', group: 'Ventas' },
    { key: 'sales', label: 'Registrar ventas', desc: 'Vender y ver sus propias ventas.', group: 'Ventas' },
    { key: 'allSales', label: 'Ventas de todo el equipo', desc: 'Ve las ventas de todos los usuarios.', group: 'Ventas' },
    { key: 'cancelSales', label: 'Anular ventas', desc: 'Anula ventas sin abonos y restaura stock.', group: 'Ventas' },
    { key: 'customers', label: 'Gestionar clientes', desc: 'Crear y editar fichas de clientes.', group: 'Catálogo y clientes' },
    { key: 'editProducts', label: 'Editar catálogo', desc: 'Crear y modificar productos.', group: 'Catálogo y clientes' },
    { key: 'purchases', label: 'Registrar compras', desc: 'Repone stock y actualiza costo promedio.', group: 'Catálogo y clientes' },
    { key: 'adjust', label: 'Ajustar inventario', desc: 'Corrige stock con motivo registrado.', group: 'Catálogo y clientes' },
    { key: 'cost', label: 'Ver costos', desc: 'Costos de productos, compras y ventas.', group: 'Finanzas y control' },
    { key: 'profit', label: 'Ver ganancias', desc: 'Márgenes y ganancia de las ventas.', group: 'Finanzas y control' },
    { key: 'finance', label: 'Caja, gastos y abonos', desc: 'Gastos, cobros y cuentas por cobrar.', group: 'Finanzas y control' },
    { key: 'reports', label: 'Reportes', desc: 'Estadísticas de ventas y equipo.', group: 'Finanzas y control' },
    { key: 'audit', label: 'Auditoría', desc: 'Historial de acciones del sistema.', group: 'Finanzas y control' },
  ];
  const PERM_BY_KEY = Object.fromEntries(PERMISSIONS.map((p) => [p.key, p]));
  const PERM_GROUPS = [
    { name: 'Ventas', icon: 'receipt', tile: 'fresa' },
    { name: 'Catálogo y clientes', icon: 'box', tile: 'mango' },
    { name: 'Finanzas y control', icon: 'wallet', tile: 'menta' },
  ];

  /* ------------------------------------------------------------------------
     Utilidades
     ------------------------------------------------------------------------ */
  const ICONS = {
    home: '<path d="M3 10.8 12 3l9 7.8"/><path d="M5.2 9.5V21h13.6V9.5"/><path d="M9.5 21v-6h5v6"/>',
    file: '<path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z"/><path d="M14 2.5V8h5.5"/><path d="M8 12.5h8M8 16.5h5.5M8 8.5h2.5"/>',
    clipboard: '<rect x="8" y="2.5" width="8" height="4" rx="1.2"/><path d="M16 4.5h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2h2"/><path d="M8 11h8M8 15h8M8 19h5"/>',
    receipt: '<path d="M5.5 3h13v18l-2.2-1.4L14 21l-2-1.4L10 21l-2.3-1.4L5.5 21z"/><path d="M9 8h6M9 12h6M9 16h3.5"/>',
    box: '<path d="m21 8-9-5-9 5v8l9 5 9-5z"/><path d="m3.3 7.4 8.7 5 8.7-5"/><path d="M12 22V12.4"/><path d="M7.5 5.2 16.7 10.5"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    wallet: '<path d="M20 12V8a2 2 0 0 0-2-2H5a2 2 0 0 1 0-4h13v4"/><path d="M3 6v12a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-6a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2z"/><circle cx="16.5" cy="14.5" r=".9" fill="currentColor" stroke="none"/>',
    chart: '<path d="M3 3v18h18"/><path d="M7 16v-5M12 16V8M17 16V5"/>',
    usercheck: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="m16 11 2 2 4-4"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    refresh: '<path d="M21 12a9 9 0 0 1-15.5 6.2L3 16"/><path d="M3 21v-5h5"/><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8"/><path d="M21 3v5h-5"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
    chevronright: '<path d="m9 18 6-6-6-6"/>',
    arrowright: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    arrowup: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    arrowdown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
    message: '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 8.6 8.6 0 0 1-3.8-.9L3 21l2-5.2A8.4 8.4 0 1 1 21 11.5z"/><path d="M8.5 11.5h.01M12 11.5h.01M15.5 11.5h.01"/>',
    check: '<path d="m5 12 4.5 4.5L19 7"/>',
    checkcircle: '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    alerttriangle: '<path d="M10.3 3.8 2.4 17.2A2 2 0 0 0 4.1 20h15.8a2 2 0 0 0 1.7-2.8L13.7 3.8a2 2 0 0 0-3.4 0z"/><path d="M12 9v4.5M12 17h.01"/>',
    alertcircle: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4.5M12 16h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    lock: '<rect x="4" y="10.5" width="16" height="10.5" rx="2.2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><path d="M12 14.5v2.5"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 5.8A9.7 9.7 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3 3.8M6.3 6.9C3.9 8.7 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3.1-.5 4.4-1.2"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
    phone: '<path d="M21 16.9v2.6a2 2 0 0 1-2.2 2 19.6 19.6 0 0 1-8.5-3 19.3 19.3 0 0 1-6-6 19.6 19.6 0 0 1-3-8.6A2 2 0 0 1 3.3 2H6a2 2 0 0 1 2 1.7c.1 1 .4 2 .7 2.9a2 2 0 0 1-.5 2.1L7 9.9a16 16 0 0 0 6 6l1.2-1.2a2 2 0 0 1 2.1-.4c.9.3 1.9.6 2.9.7a2 2 0 0 1 1.8 2z"/>',
    mappin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
    pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3"/><path d="M1 14h6M9 8h6M17 16h6"/>',
    bag: '<path d="M6 7h12l1.2 13.2a1.5 1.5 0 0 1-1.5 1.8H6.3a1.5 1.5 0 0 1-1.5-1.8z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/>',
    banknote: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6 12h.01M18 12h.01"/>',
    card: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M2.5 10h19"/><path d="M6.5 15h3"/>',
    trendup: '<path d="m3 17 6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    packageplus: '<path d="m21 8-9-5-9 5v8l9 5 9-5z"/><path d="m3.3 7.4 8.7 5 8.7-5"/><path d="M12 22V12.4"/><path d="M19 14v5M16.5 16.5h5"/>',
    userplus: '<path d="M15 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><path d="M19 8v6M16 11h6"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    fileplus: '<path d="M14 2.5H6.5a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V8z"/><path d="M14 2.5V8h5.5"/><path d="M12 11v6M9 14h6"/>',
    shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
    minus: '<path d="M5 12h14"/>',
    external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    inbox: '<path d="M4 4h16l2 10v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-5z"/><path d="M2 14h6l1.5 2h5L16 14h6"/>',
  };

  function icon(name, size = 18, extraClass = '') {
    return `<svg${extraClass ? ` class="${extraClass}"` : ''} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
  }

  function brandMarkSVG() {
    return `<svg viewBox="0 0 64 64" role="img" aria-label="LaYayo"><rect width="64" height="64" rx="15" fill="#1c1428"/><rect x="28" y="43" width="8" height="15" rx="4" fill="#f2d7a4"/><path d="M17.5 30c0-11 6.3-18.5 14.5-18.5S46.5 19 46.5 30v4c0 6-4 8.5-8.5 8.5H26c-4.5 0-8.5-2.5-8.5-8.5z" fill="#ef3b5b"/><path d="M17.5 30c0-3 .4-5.9 1.2-8.5h30.6c.8 2.6 1.2 5.5 1.2 8.5v2.2h-33z" fill="#f6a81c"/><path d="M21.2 40.6c1.6 1.6 4.2 2.1 6.6 2.1h8.4c2.4 0 5-.5 6.6-2.1-1 3.4-4 4.6-7.6 4.6h-6.4c-3.6 0-6.6-1.2-7.6-4.6z" fill="#0f9f78"/></svg>`;
  }

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }

  const nfMoney = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nfInt = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 0 });

  function fmtMoney(cents, opts = {}) {
    if (typeof cents !== 'number' || !Number.isFinite(cents)) return '—';
    const abs = Math.abs(cents) / 100;
    const body = `${opts.noDecimals ? nfInt.format(Math.round(abs)) : nfMoney.format(abs)}`;
    return `${cents < 0 ? '−' : ''}${opts.noSymbol ? '' : 'Bs '}${body}`;
  }

  function fmtInt(n) {
    if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
    return nfInt.format(n);
  }

  function normalizeMoneyString(raw) {
    let s = String(raw ?? '').trim().replace(/\s/g, '');
    if (!s) return null;
    if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(s)) s = s.replace(/,/g, '');
    else if (/^\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
    if (!/^(\d+(\.\d{1,2})?|\.\d{1,2})$/.test(s)) return null;
    const [a, b = ''] = s.split('.');
    const whole = String(Number(a || '0'));
    const dec = (b + '00').slice(0, 2);
    const normalized = `${whole}.${dec}`;
    if (Number(normalized) * 100 > 100000000000) return null;
    return normalized;
  }

  function parseMoneyCents(raw) {
    const s = normalizeMoneyString(raw);
    if (s === null) return null;
    const [a, b] = s.split('.');
    return Number(a) * 100 + Number(b);
  }

  function parseInteger(raw, min = 0, max = 1000000) {
    const s = String(raw ?? '').trim();
    if (!/^\d{1,7}$/.test(s)) return null;
    const n = Number(s);
    if (!Number.isSafeInteger(n) || n < min || n > max) return null;
    return n;
  }

  function uuid() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
    return `${hex.slice(0, 4).join('')}-${hex.slice(4, 6).join('')}-${hex.slice(6, 8).join('')}-${hex.slice(8, 10).join('')}-${hex.slice(10).join('')}`;
  }

  function toDate(value) {
    if (value instanceof Date) return value;
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function fmtDate(value, style = 'short') {
    const d = toDate(value);
    if (!d) return '—';
    if (style === 'long') {
      const s = d.toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      return s.charAt(0).toUpperCase() + s.slice(1);
    }
    if (style === 'day') return d.toLocaleDateString('es-BO', { day: '2-digit', month: 'short' });
    if (style === 'full') return d.toLocaleDateString('es-BO', { day: '2-digit', month: '2-digit', year: 'numeric' });
    return d.toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function fmtTime(value) {
    const d = toDate(value);
    if (!d) return '—';
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function fmtDateTime(value) {
    const d = toDate(value);
    if (!d) return '—';
    return `${fmtDate(d, 'day')} · ${fmtTime(d)}`;
  }

  function startOfDay(value = new Date()) {
    const d = new Date(value);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  function startOfMonth(value = new Date()) {
    const d = new Date(value);
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
  }
  function sameDay(a, b) {
    const da = toDate(a), db = toDate(b);
    if (!da || !db) return false;
    return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
  }
  function dayKey(value) {
    const d = toDate(value);
    if (!d) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function lastNDays(n) {
    const out = [];
    const base = startOfDay(new Date());
    for (let i = n - 1; i >= 0; i -= 1) {
      const d = new Date(base);
      d.setDate(base.getDate() - i);
      out.push(d);
    }
    return out;
  }

  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function firstName(name) {
    const first = String(name || '').trim().split(/\s+/)[0] || '';
    return first;
  }

  function hashText(text) {
    let h = 0;
    for (let i = 0; i < text.length; i += 1) h = ((h << 5) - h + text.charCodeAt(i)) | 0;
    return Math.abs(h);
  }
  const AVATAR_TONES = ['fresa', 'mango', 'menta', 'uva', 'cielo', 'ink'];
  function avatarTone(name) {
    return AVATAR_TONES[hashText(String(name || '')) % AVATAR_TONES.length];
  }
  function categoryTone(cat) {
    return ['fresa', 'mango', 'menta', 'uva', 'cielo'][hashText(String(cat || 'Otros')) % 5];
  }

  function cleanPhoneDigits(phone) {
    let digits = String(phone || '').replace(/\D/g, '');
    if (digits.length === 8) digits = `591${digits}`;
    return digits;
  }

  function friendlyError(err) {
    const raw = String(err && err.message ? err.message : err || '').trim();
    const status = err && err.status;
    const rules = [
      [/invalid login credentials/i, 'Correo o contraseña incorrectos. Revisa los datos e inténtalo de nuevo.'],
      [/email not confirmed/i, 'Tu correo aún no está confirmado. Pide al administrador que lo confirme en Supabase.'],
      [/user already registered/i, 'Ese correo ya tiene una cuenta.'],
      [/email rate limit|rate limit/i, 'Demasiados intentos seguidos. Espera un momento antes de volver a intentar.'],
      [/usuario sin acceso a layayo/i, 'Esta cuenta no tiene un perfil activo en LaYayo. Pide al administrador que la vincule.'],
      [/no tienes permiso/i, 'Tu perfil no tiene permiso para realizar esta acción.'],
      [/solo administrador/i, 'Solo un administrador puede realizar esta acción.'],
      [/jwt expired|invalid jwt|refresh token|invalid claim/i, 'Tu sesión venció. Vuelve a iniciar sesión.'],
      [/failed to fetch|networkerror|load failed|fetch failed/i, 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo otra vez.'],
      [/tiempo de conexión agotado/i, raw],
      [/identificador de solicitud reutilizado/i, 'Ese intento ya se usó con otros datos. Cierra el formulario y vuelve a abrir la operación.'],
      [/producto no disponible|producto no encontrado/i, raw || 'El producto ya no está disponible.'],
      [/stock insuficiente/i, raw],
    ];
    for (const [re, msg] of rules) if (re.test(raw)) return msg;
    if (status === 401 || status === 403) return raw || 'No tienes autorización para realizar esta acción.';
    if (status >= 500) return raw || 'El servidor no respondió correctamente. Inténtalo de nuevo en unos segundos.';
    return raw || 'No se pudo completar la operación. Inténtalo de nuevo.';
  }

  function docStatusTone(status) {
    return { Pendiente: 'warn', Convertida: 'uva', Anulada: 'danger', Confirmada: 'ok' }[status] || 'neutral';
  }
  function docStatusLabel(status) {
    return status === 'Confirmada' ? 'Confirmada' : status === 'Anulada' ? 'Anulada' : status === 'Convertida' ? 'Convertida' : status === 'Pendiente' ? 'Pendiente' : status || '—';
  }
  function badge(text, tone = 'neutral', dot = true) {
    return `<span class="badge ${tone}${dot ? '' : ' no-dot'}">${esc(text)}</span>`;
  }

  /* ------------------------------------------------------------------------
     Estado derivado y permisos
     ------------------------------------------------------------------------ */
  function state() { return store.state; }
  function getMe() {
    if (!store.state) return null;
    return store.state.users.find((u) => u.id === store.state.currentUser) || null;
  }
  function isAdmin() {
    const m = getMe();
    return !!m && m.role === 'admin';
  }
  function can(perm) {
    const m = getMe();
    if (!m) return false;
    return m.role === 'admin' || (Array.isArray(m.permissions) && m.permissions.includes(perm));
  }
  function scopeAllSales() { return isAdmin() || can('allSales'); }
  function canSeeExpenses() { return can('finance') || (can('profit') && scopeAllSales()); }
  function hasStockAccess() { return can('stock'); }
  function hasCostAccess() { return can('cost'); }
  function hasProfitAccess() { return can('profit'); }
  function roleLabel(user) {
    if (!user) return '';
    return user.role === 'admin' ? 'Administrador' : 'Vendedor';
  }
  function activeProducts() {
    return (store.state?.products || []).filter((p) => p.active).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }
  function activeCustomers() {
    return (store.state?.customers || []).slice().sort((a, b) => Number(b.isGeneral) - Number(a.isGeneral) || a.name.localeCompare(b.name, 'es'));
  }
  function defaultCustomerId() {
    const list = activeCustomers();
    return (list.find((c) => c.isGeneral) || list[0] || {}).id || '';
  }
  function allDocuments() {
    const s = store.state;
    if (!s) return [];
    const rows = [];
    for (const kind of ['quotes', 'orders', 'sales']) {
      for (const doc of s[kind] || []) rows.push({ kind, doc });
    }
    return rows.sort((a, b) => new Date(b.doc.date) - new Date(a.doc.date));
  }
  function getDoc(kind, id) {
    return (store.state?.[kind] || []).find((d) => d.id === id) || null;
  }
  function findDocByNumber(number) {
    if (!store.state || !number) return null;
    for (const kind of ['quotes', 'orders', 'sales']) {
      const found = (store.state[kind] || []).find((d) => d.number === number);
      if (found) return { kind, doc: found };
    }
    return null;
  }
  function findDocById(id) {
    if (!store.state || !id) return null;
    for (const kind of ['quotes', 'orders', 'sales']) {
      const found = (store.state[kind] || []).find((d) => d.id === id);
      if (found) return { kind, doc: found };
    }
    return null;
  }
  function salesFor(saleId) {
    return (store.state?.payments || []).filter((p) => p.saleId === saleId);
  }
  function pendingCounts() {
    const s = store.state || {};
    return {
      quotes: (s.quotes || []).filter((d) => d.status === 'Pendiente').length,
      orders: (s.orders || []).filter((d) => d.status === 'Pendiente').length,
    };
  }
  function lowStockProducts() {
    if (!store.state || !hasStockAccess()) return [];
    return (store.state.products || [])
      .filter((p) => p.active && typeof p.stock === 'number' && typeof p.minStock === 'number' && p.stock <= p.minStock)
      .sort((a, b) => (a.stock - a.minStock) - (b.stock - b.minStock) || a.name.localeCompare(b.name, 'es'));
  }
  function pendingDocs() {
    const s = store.state || {};
    const rows = [];
    for (const doc of s.quotes || []) if (doc.status === 'Pendiente') rows.push({ kind: 'quotes', doc });
    for (const doc of s.orders || []) if (doc.status === 'Pendiente') rows.push({ kind: 'orders', doc });
    return rows.sort((a, b) => new Date(b.doc.date) - new Date(a.doc.date));
  }

  /* ------------------------------------------------------------------------
     Toasts y diálogos
     ------------------------------------------------------------------------ */
  function toast(message, type = 'ok') {
    const root = $('#toast-root');
    if (!root) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `${icon(type === 'error' ? 'alertcircle' : type === 'info' ? 'info' : 'checkcircle', 18)}<span>${esc(message)}</span>`;
    root.appendChild(el);
    setTimeout(() => {
      el.classList.add('leaving');
      setTimeout(() => el.remove(), 240);
    }, type === 'error' ? 6500 : 4200);
  }

  function syncBodyScroll() {
    const hasDialog = !!$('#modal-root dialog[open]');
    const navOpen = !!$('#app-shell.nav-open');
    document.body.classList.toggle('no-scroll', hasDialog || navOpen);
  }

  let dialogSeq = 0;
  function openDialog({ title, subtitle = '', body = '', footer = '', size = '', onMount = null, onClose = null, dismissible = true, className = '' }) {
    const dlg = document.createElement('dialog');
    dialogSeq += 1;
    const titleId = `dialog-title-${dialogSeq}`;
    dlg.className = `modal ${size === 'wide' ? 'modal-wide' : size === 'sm' ? 'modal-sm' : ''} ${className}`.trim();
    dlg.setAttribute('aria-labelledby', titleId);
    dlg.innerHTML = `
      <div class="modal-head">
        <div class="modal-head-copy">
          <h2 id="${titleId}">${title}</h2>
          ${subtitle ? `<p>${subtitle}</p>` : ''}
        </div>
        <button class="modal-close" type="button" aria-label="Cerrar" ${dismissible ? '' : 'hidden'}>${icon('x', 18)}</button>
      </div>
      <div class="modal-body">${body}</div>
      ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
    `;
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      try { dlg.close(); } catch (_) { /* noop */ }
      // Se retira de inmediato: el evento close se encola como tarea aparte y,
      // mientras tanto, un diálogo cerrado con los mismos ids (p. ej. #product-form)
      // podría confundir el formOwner de los botones con atributo form="…".
      dlg.remove();
      syncBodyScroll();
    };
    dlg.__close = close;
    dlg.addEventListener('close', () => {
      if (dlg.isConnected) dlg.remove();
      syncBodyScroll();
      if (typeof onClose === 'function') onClose();
      if (!document.querySelector('#modal-root dialog[open]') && store.deferredRender) {
        store.deferredRender = false;
        if (store.state) renderView({ animate: false });
      }
    });
    const closeBtn = $('.modal-close', dlg);
    if (closeBtn) closeBtn.addEventListener('click', () => { if (!dlg.classList.contains('is-busy')) close(); });
    dlg.addEventListener('cancel', (e) => {
      if (dlg.classList.contains('is-busy') || !dismissible) e.preventDefault();
    });
    let downOnBackdrop = false;
    dlg.addEventListener('pointerdown', (e) => { downOnBackdrop = e.target === dlg; });
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg && downOnBackdrop && dismissible && !dlg.classList.contains('is-busy')) close();
    });
    // Restos de diálogos cerrados con Escape que aún esperan su evento close.
    $$('#modal-root dialog:not([open])').forEach((stale) => stale.remove());
    $('#modal-root').appendChild(dlg);
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
    syncBodyScroll();
    if (typeof onMount === 'function') onMount(dlg, close);
    return dlg;
  }

  function closeAllDialogs() {
    $$('#modal-root dialog[open]').forEach((dlg) => { try { if (dlg.__close) dlg.__close(); else dlg.close(); } catch (_) { /* noop */ } });
    setTimeout(syncBodyScroll, 0);
  }

  function confirmDialog({ title, message, confirmLabel = 'Confirmar', cancelLabel = 'Cancelar', tone = 'primary', note = '' }) {
    return new Promise((resolve) => {
      let answered = false;
      const answer = (value) => { if (!answered) { answered = true; resolve(value); } };
      openDialog({
        size: 'sm',
        title,
        body: `<div class="confirm-body"><p class="confirm-message">${message}</p>${note ? `<div class="form-note confirm-note">${icon('info', 16)}<div>${note}</div></div>` : ''}</div>`,
        footer: `<button type="button" class="btn btn-secondary" data-confirm="no">${esc(cancelLabel)}</button><button type="button" class="btn ${tone === 'danger' ? 'btn-danger' : tone === 'accent' ? 'btn-accent' : 'btn-primary'}" data-confirm="yes">${esc(confirmLabel)}</button>`,
        onMount(dlg, close) {
          const no = $('[data-confirm="no"]', dlg);
          const yes = $('[data-confirm="yes"]', dlg);
          no.focus();
          no.addEventListener('click', () => { answer(false); close(); });
          yes.addEventListener('click', () => { answer(true); close(); });
        },
        onClose() { answer(false); },
      });
    });
  }

  async function exclusive(fn) {
    if (store.mutating) {
      toast('Espera a que termine la operación en curso.', 'info');
      return undefined;
    }
    store.mutating = true;
    try { return await fn(); } finally { store.mutating = false; }
  }

  async function afterWrite({ message = '', tone = 'ok', closeAll = false, closeEl = null, open = null } = {}) {
    store.deferredRender = false;
    if (closeAll) closeAllDialogs();
    else if (closeEl && typeof closeEl.__close === 'function') closeEl.__close();
    const synced = await refresh({ silent: true, rerender: false });
    if (!document.querySelector('#modal-root dialog[open]')) renderView({ animate: false, preserveScroll: true });
    else store.deferredRender = true;
    if (message) toast(message, tone);
    if (synced && open && open.kind && open.id) openDocDetail(open.kind, open.id);
    return synced;
  }

  /* ------------------------------------------------------------------------
     Arranque y sesión
     ------------------------------------------------------------------------ */
  function parseHash() {
    const raw = location.hash.replace(/^#/, '');
    return raw.startsWith('/') ? raw : '';
  }

  function loginPosterHTML() {
    return `
      <section class="login-poster" aria-label="LaYayo Pops Industries">
        <a class="poster-brand brand" href="#/inicio" aria-label="LaYayo Pops Industries">
          <span class="brand-mark">${brandMarkSVG()}</span>
          <span class="brand-text"><span class="brand-name">LaYayo</span><span class="brand-sub">Pops Industries</span></span>
        </a>
        <div class="poster-copy">
          <span class="poster-kicker"><span class="pulse-dot"></span>Mostrador digital · Bolivia</span>
          <h1>Tu negocio,<br>en un solo<br><em>mostrador.</em></h1>
          <p>Cotizaciones, pedidos, ventas, stock y ganancias trabajando juntos. Sin cuadernos sueltos ni cuentas que no cuadran.</p>
        </div>
        <div class="poster-ribbon" aria-hidden="true">
          <div class="ribbon-item">${icon('file', 21)}<b>Proformas</b><span>que se vuelven pedidos</span></div>
          <div class="ribbon-item">${icon('receipt', 21)}<b>Ventas</b><span>con stock y caja al día</span></div>
          <div class="ribbon-item">${icon('box', 21)}<b>Inventario</b><span>siempre cuadrado</span></div>
          <div class="ribbon-item">${icon('chart', 21)}<b>Ganancias</b><span>claras, sin adivinar</span></div>
        </div>
        <div class="poster-foot">
          <span>LaYayo Pops Industries · Sistema de gestión</span>
          <span>Acceso privado por invitación</span>
        </div>
      </section>`;
  }

  function renderLogin(message = '', tone = 'error') {
    closeAllDialogs();
    store.state = null;
    store.route = '/inicio';
    store.lastSync = null;
    document.title = 'Acceso · LaYayo Pops Industries';
    const msgHTML = message
      ? `<div class="form-error login-error" role="alert" id="login-error">${icon('alertcircle', 17)}<span>${esc(message)}</span></div>`
      : `<div class="form-error login-error" role="alert" id="login-error"></div>`;
    $('#root').innerHTML = `
      <div class="login">
        ${loginPosterHTML()}
        <section class="login-panel" aria-label="Iniciar sesión">
          <div class="login-card">
            <a class="login-mobile-brand" href="#/inicio" aria-label="LaYayo Pops Industries">
              <span class="brand-mark">${brandMarkSVG()}</span>
              <span class="brand-text"><span class="brand-name">LaYayo</span><span class="brand-sub">Pops Industries</span></span>
            </a>
            <div class="login-card-top">
              <span class="login-badge">${icon('shield', 14)} Acceso privado</span>
            </div>
            <h2>Entra a tu mostrador.</h2>
            <p class="lede">Usa la cuenta que el administrador creó y vinculó para ti. Cada perfil ve solo lo que le corresponde.</p>
            <form class="login-form" id="login-form" novalidate>
              <div class="field">
                <label for="login-email">Correo electrónico</label>
                <input class="input" id="login-email" name="email" type="email" autocomplete="username" inputmode="email" placeholder="tunombre@empresa.com" required>
              </div>
              <div class="field">
                <label for="login-password">Contraseña</label>
                <div class="input-wrap">
                  <input class="input" id="login-password" name="password" type="password" autocomplete="current-password" placeholder="Tu contraseña" required>
                  <button class="input-action" id="toggle-password" type="button" aria-label="Mostrar contraseña">${icon('eye', 17)}</button>
                </div>
              </div>
              ${msgHTML}
              <button class="btn btn-primary btn-lg btn-block" id="login-submit" type="submit">Entrar al mostrador ${icon('arrowright', 18)}</button>
            </form>
            <div class="login-help">
              ${icon('lock', 18)}
              <div><b>Tu sesión no se guarda en este dispositivo.</b> Al recargar la página o cerrar sesión tendrás que ingresar otra vez. No hay registro público de cuentas.</div>
            </div>
            <div class="login-foot">
              <span>¿Problemas para entrar? Pide apoyo al administrador.</span>
              <a href="verificar-conexion.html">Diagnóstico de conexión</a>
            </div>
          </div>
        </section>
      </div>`;
    bindLogin();
    const emailInput = $('#login-email');
    const passInput = $('#login-password');
    const toggle = $('#toggle-password');
    toggle.addEventListener('click', () => {
      const show = passInput.type === 'password';
      passInput.type = show ? 'text' : 'password';
      toggle.innerHTML = icon(show ? 'eyeoff' : 'eye', 17);
      toggle.setAttribute('aria-label', show ? 'Ocultar contraseña' : 'Mostrar contraseña');
      passInput.focus();
    });
    $('#login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = emailInput.value.trim();
      const password = passInput.value;
      const errorBox = $('#login-error');
      const submit = $('#login-submit');
      if (!email || !password) {
        errorBox.innerHTML = `${icon('alertcircle', 17)}<span>Escribe tu correo y tu contraseña.</span>`;
        (!email ? emailInput : passInput).focus();
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errorBox.innerHTML = `${icon('alertcircle', 17)}<span>Revisa el formato del correo electrónico.</span>`;
        emailInput.focus();
        return;
      }
      errorBox.innerHTML = '';
      submit.disabled = true;
      submit.innerHTML = `<span class="spinner"></span>Verificando acceso…`;
      emailInput.disabled = true;
      passInput.disabled = true;
      toggle.disabled = true;
      try {
        const data = await api.login(email, password);
        store.state = data;
        store.lastSync = new Date();
        store.refreshError = null;
        passInput.value = '';
        const requested = parseHash() || '/inicio';
        renderApp(requested);
      } catch (err) {
        const message = friendlyError(err);
        if ($('#login-form')) {
          errorBox.innerHTML = `${icon('alertcircle', 17)}<span>${esc(message)}</span>`;
          emailInput.disabled = false;
          passInput.disabled = false;
          passInput.value = '';
          toggle.disabled = false;
          submit.disabled = false;
          submit.innerHTML = `Entrar al mostrador ${icon('arrowright', 18)}`;
          passInput.focus();
        }
      }
    });
    if (message) {
      emailInput.focus();
    } else {
      emailInput.focus();
    }
  }

  function bindLogin() {
    /* Los listeners se enlazan en renderLogin para mantener el estado local. */
  }

  /* ------------------------------------------------------------------------
     Navegación, shell y sincronización
     ------------------------------------------------------------------------ */
  const ROUTES = {
    '/inicio': { label: 'Inicio', section: 'Operación', render: pageDashboard, allow: () => true },
    '/proformas': { label: 'Proformas', section: 'Operación', render: pageQuotes, after: afterQuotes, allow: () => can('quotes') },
    '/pedidos': { label: 'Pedidos', section: 'Operación', render: pageOrders, after: afterOrders, allow: () => can('orders') },
    '/ventas': {
      label: 'Ventas', section: 'Operación', render: pageSales, after: afterSales,
      allow: () => isAdmin() || can('sales') || can('allSales') || can('reports') || can('finance') || can('cancelSales') || can('profit'),
    },
    '/inventario': {
      label: 'Inventario', section: 'Operación', render: pageInventory, after: afterInventory,
      allow: () => isAdmin() || can('products') || can('stock') || can('purchases') || can('adjust') || can('editProducts'),
    },
    '/clientes': {
      label: 'Clientes', section: 'Operación', render: pageCustomers, after: afterCustomers,
      allow: () => isAdmin() || can('customers') || can('quotes') || can('orders') || can('sales') || can('finance'),
    },
    '/finanzas': { label: 'Finanzas', section: 'Análisis', render: pageFinance, allow: () => can('finance') },
    '/reportes': {
      label: 'Reportes', section: 'Análisis', render: pageReports, after: afterReports,
      allow: () => isAdmin() || can('reports') || can('finance') || can('profit') || can('allSales') || can('cancelSales') || can('sales'),
    },
    '/usuarios': { label: 'Usuarios', section: 'Administración', render: pageUsers, allow: () => isAdmin() },
    '/auditoria': { label: 'Auditoría', section: 'Administración', render: pageAudit, after: afterAudit, allow: () => isAdmin() || can('audit') },
  };

  function getNavSections() {
    const counts = pendingCounts();
    const lowCount = lowStockProducts().length;
    const sections = [
      {
        label: 'Operación',
        items: [
          { route: '/inicio', label: 'Inicio', icon: 'home', show: true },
          { route: '/proformas', label: 'Proformas', icon: 'file', show: ROUTES['/proformas'].allow(), badge: counts.quotes },
          { route: '/pedidos', label: 'Pedidos', icon: 'clipboard', show: ROUTES['/pedidos'].allow(), badge: counts.orders },
          { route: '/ventas', label: 'Ventas', icon: 'receipt', show: ROUTES['/ventas'].allow() },
          { route: '/inventario', label: 'Inventario', icon: 'box', show: ROUTES['/inventario'].allow(), badge: lowCount, badgeTone: 'soft' },
          { route: '/clientes', label: 'Clientes', icon: 'users', show: ROUTES['/clientes'].allow() },
        ],
      },
      {
        label: 'Análisis',
        items: [
          { route: '/finanzas', label: 'Finanzas', icon: 'wallet', show: ROUTES['/finanzas'].allow() },
          { route: '/reportes', label: 'Reportes', icon: 'chart', show: ROUTES['/reportes'].allow() },
        ],
      },
      {
        label: 'Administración',
        items: [
          { route: '/usuarios', label: 'Usuarios', icon: 'usercheck', show: ROUTES['/usuarios'].allow() },
          { route: '/auditoria', label: 'Auditoría', icon: 'history', show: ROUTES['/auditoria'].allow() },
        ],
      },
    ];
    return sections.map((s) => ({ ...s, items: s.items.filter((i) => i.show) })).filter((s) => s.items.length);
  }

  function sidebarFootHTML() {
    const m = getMe();
    if (!m) return '';
    const roleCopy = m.role === 'admin' ? 'Administrador' : `Vendedor · ${m.permissions.length} permiso${m.permissions.length === 1 ? '' : 's'}`;
    return `
      <div class="side-user">
        <span class="avatar ${m.role === 'admin' ? '' : avatarTone(m.name)}">${esc(initials(m.name))}</span>
        <div class="side-user-info">
          <span class="side-user-name" title="${esc(m.name)}">${esc(m.name)}</span>
          <span class="side-user-role">${esc(roleCopy)}</span>
        </div>
        <button class="side-logout" id="logout-btn" type="button" aria-label="Cerrar sesión" title="Cerrar sesión">${icon('logout', 18)}</button>
      </div>
      <p class="side-note">Sesión en memoria. Al recargar la página tendrás que ingresar otra vez.</p>`;
  }

  function updateNavActive() {
    $$('#side-nav .nav-item').forEach((link) => {
      const active = link.dataset.route === store.route;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function refreshNav() {
    const nav = $('#side-nav');
    if (!nav) return;
    const sections = getNavSections();
    nav.innerHTML = sections.map((section) => `
      <div class="nav-group">
        <div class="nav-group-label">${esc(section.label)}</div>
        ${section.items.map((item) => `
          <a class="nav-item${item.route === store.route ? ' active' : ''}" href="#${item.route}" data-route="${item.route}"${item.route === store.route ? ' aria-current="page"' : ''}>
            ${icon(item.icon, 19, 'nav-icon')}
            <span class="nav-label">${esc(item.label)}</span>
            ${item.badge ? `<span class="nav-badge ${item.badgeTone || ''}">${item.badge > 99 ? '99+' : item.badge}</span>` : ''}
          </a>`).join('')}
      </div>`).join('');
    const foot = $('#sidebar-foot');
    if (foot) foot.innerHTML = sidebarFootHTML();
  }

  function updateTopbar() {
    const meta = ROUTES[store.route];
    const sectionEl = $('#topbar-section');
    if (sectionEl && meta) sectionEl.textContent = meta.allow() ? meta.section : 'Acceso restringido';
    updateSyncUI();
  }

  function updateSyncUI() {
    const box = $('#sync-state');
    if (!box) return;
    const longEl = $('#sync-text');
    const shortEl = $('#sync-text-short');
    const btn = $('#refresh-btn');
    const stale = store.lastSync && (Date.now() - store.lastSync.getTime() > 120000);
    box.classList.toggle('is-off', !!store.refreshError);
    box.classList.toggle('is-stale', !store.refreshError && !!stale);
    let longText = 'Al día';
    let shortText = 'Al día';
    if (store.refreshError) {
      longText = 'Sin conexión';
      shortText = 'Sin conexión';
    } else if (store.refreshing) {
      longText = 'Actualizando…';
      shortText = '…';
    } else if (store.lastSync) {
      longText = `Actualizado ${fmtTime(store.lastSync)}`;
      shortText = fmtTime(store.lastSync);
    }
    if (longEl) longEl.textContent = longText;
    if (shortEl) shortEl.textContent = shortText;
    box.title = store.refreshError ? friendlyError(store.refreshError) : 'Los datos se actualizan automáticamente cada 45 segundos.';
    if (btn) {
      btn.classList.toggle('is-spinning', store.refreshing);
      btn.disabled = store.refreshing;
    }
  }

  function renderShell() {
    const m = getMe();
    const today = new Date().toLocaleDateString('es-BO', { weekday: 'short', day: 'numeric', month: 'short' });
    $('#root').innerHTML = `
      <div class="app-shell" id="app-shell">
        <div class="nav-scrim" id="nav-scrim" aria-hidden="true"></div>
        <aside class="sidebar" id="sidebar" aria-label="Navegación principal">
          <div class="sidebar-head">
            <a class="brand" href="#/inicio" aria-label="LaYayo, ir al inicio">
              <span class="brand-mark">${brandMarkSVG()}</span>
              <span class="brand-text"><span class="brand-name">LaYayo</span><span class="brand-sub">Pops Industries</span></span>
            </a>
            <button class="sidebar-close" id="sidebar-close" type="button" aria-label="Cerrar menú">${icon('x', 18)}</button>
          </div>
          <nav class="side-nav" id="side-nav" aria-label="Secciones"></nav>
          <div class="sidebar-foot" id="sidebar-foot"></div>
        </aside>
        <div class="main">
          <header class="topbar">
            <div class="topbar-left">
              <button class="icon-btn topbar-menu" id="menu-btn" type="button" aria-label="Abrir menú" aria-controls="sidebar" aria-expanded="false">${icon('menu', 19)}</button>
              <a class="topbar-mobile-brand" href="#/inicio" aria-label="LaYayo, ir al inicio">
                <span class="brand-mark">${brandMarkSVG()}</span><b>LaYayo</b>
              </a>
              <div class="topbar-context">
                <b id="topbar-section">${esc(ROUTES[store.route]?.section || 'Operación')}</b>
                <span class="topbar-dot"></span>
                <span>${esc(today)}</span>
              </div>
            </div>
            <div class="topbar-right">
              <span class="sync-state" id="sync-state"><span class="sync-dot"></span><span class="sync-long" id="sync-text">Al día</span><span class="sync-short" id="sync-text-short">Al día</span></span>
              <button class="icon-btn" id="refresh-btn" type="button" aria-label="Actualizar datos" title="Actualizar datos">${icon('refresh', 18)}</button>
            </div>
          </header>
          <main class="view" id="view" tabindex="-1"></main>
        </div>
      </div>`;
    refreshNav();
    bindShell();
    updateTopbar();
  }

  function openNav() {
    const shell = $('#app-shell');
    if (!shell) return;
    shell.classList.add('nav-open');
    const btn = $('#menu-btn');
    if (btn) btn.setAttribute('aria-expanded', 'true');
    syncBodyScroll();
    setTimeout(() => { const closeBtn = $('#sidebar-close'); if (closeBtn) closeBtn.focus(); }, 60);
  }
  function closeNav() {
    const shell = $('#app-shell');
    if (!shell) return;
    shell.classList.remove('nav-open');
    const btn = $('#menu-btn');
    if (btn) btn.setAttribute('aria-expanded', 'false');
    syncBodyScroll();
  }

  function bindShell() {
    const shell = $('#app-shell');
    const menuBtn = $('#menu-btn');
    const refreshBtn = $('#refresh-btn');
    const sidebar = $('#sidebar');
    const scrim = $('#nav-scrim');
    if (menuBtn) menuBtn.addEventListener('click', openNav);
    if (scrim) scrim.addEventListener('click', closeNav);
    if (refreshBtn) refreshBtn.addEventListener('click', () => refresh({ manual: true }));
    if (sidebar) {
      sidebar.addEventListener('click', (e) => {
        if (e.target.closest('#sidebar-close')) closeNav();
        if (e.target.closest('#logout-btn')) askLogout();
        const link = e.target.closest('.nav-item');
        if (link && link.dataset.route === store.route) closeNav();
      });
    }
    $('#view').addEventListener('click', onViewClick);
  }

  function renderApp(initialPath) {
    const path = ROUTES[initialPath] ? initialPath : '/inicio';
    if (location.hash !== `#${path}`) history.replaceState(null, '', `#${path}`);
    renderShell();
    applyRoute(path, { animate: true });
  }

  function applyRoute(path, { animate = false } = {}) {
    if (!ROUTES[path]) path = '/inicio';
    closeNav();
    store.route = path;
    document.title = `${ROUTES[path].label} · LaYayo Pops Industries`;
    updateNavActive();
    updateTopbar();
    renderView({ animate });
    window.scrollTo(0, 0);
  }

  function navigate(path, { replace = false } = {}) {
    if (!store.state) {
      history.replaceState(null, '', `#${path}`);
      return;
    }
    if (!ROUTES[path]) path = '/inicio';
    const targetHash = `#${path}`;
    if (location.hash === targetHash) {
      if (replace) history.replaceState(null, '', targetHash);
      applyRoute(path, { animate: false });
      return;
    }
    if (replace) {
      history.replaceState(null, '', targetHash);
      applyRoute(path, { animate: false });
    } else {
      location.hash = targetHash;
    }
  }

  function forbiddenHTML(meta) {
    return `
      <div class="forbidden view-enter">
        <div class="forbidden-card">
          <div class="empty-icon">${icon('lock', 23)}</div>
          <h2>Esta sección no está habilitada para tu perfil</h2>
          <p>Tu cuenta no tiene el permiso necesario para abrir <b>${esc(meta.label)}</b>. Si necesitas acceso, pide al administrador que ajuste tus permisos.</p>
          <button class="btn btn-primary" type="button" data-action="go" data-route="/inicio">${icon('home', 17)} Volver al inicio</button>
        </div>
      </div>`;
  }

  function renderView({ animate = false, preserveScroll = false } = {}) {
    const view = $('#view');
    if (!view) return;
    const meta = ROUTES[store.route] || ROUTES['/inicio'];
    if (!meta.allow()) {
      view.innerHTML = forbiddenHTML(meta);
    } else {
      const scrollY = window.scrollY;
      view.innerHTML = meta.render();
      if (meta.after) meta.after();
      if (preserveScroll) window.scrollTo(0, scrollY);
    }
    if (animate) {
      view.classList.remove('view-enter');
      void view.offsetWidth;
      view.classList.add('view-enter');
    } else {
      view.classList.remove('view-enter');
    }
  }

  async function refresh({ silent = false, rerender = true, manual = false } = {}) {
    if (!store.state) return false;
    if (store.refreshPromise) return store.refreshPromise;
    store.refreshing = true;
    updateSyncUI();
    const run = (async () => {
      try {
        const data = await api.state();
        store.state = data;
        store.lastSync = new Date();
        store.refreshError = null;
        refreshNav();
        updateTopbar();
        const meta = ROUTES[store.route];
        if (!meta) {
          navigate('/inicio', { replace: true });
        } else if (!meta.allow()) {
          renderView({ animate: false, preserveScroll: true });
        } else if (rerender) {
          if ($('#modal-root dialog[open]')) store.deferredRender = true;
          else renderView({ animate: false, preserveScroll: true });
        }
        if (manual) toast('Datos actualizados.', 'ok');
        return true;
      } catch (err) {
        store.refreshError = err;
        const msg = String(err?.message || '');
        const sessionLost = err?.status === 401 || err?.status === 403 || /usuario sin acceso|jwt|sesi[oó]n|invalid refresh/i.test(msg);
        if (sessionLost) {
          closeAllDialogs();
          store.state = null;
          store.lastSync = null;
          renderLogin(friendlyError(err));
          toast('Tu sesión terminó. Ingresa de nuevo.', 'error');
          return false;
        }
        if (manual) toast(friendlyError(err), 'error');
        return false;
      } finally {
        store.refreshing = false;
        updateSyncUI();
      }
    })();
    store.refreshPromise = run;
    try { return await run; } finally { if (store.refreshPromise === run) store.refreshPromise = null; }
  }

  async function askLogout() {
    const ok = await confirmDialog({
      title: '¿Cerrar sesión?',
      message: 'Tu sesión vive solo en esta pestaña. Al cerrarla tendrás que ingresar de nuevo con tu correo y contraseña.',
      confirmLabel: 'Cerrar sesión',
      cancelLabel: 'Seguir aquí',
      tone: 'danger',
    });
    if (!ok) return;
    try { await api.logout(); } catch (_) { /* la sesión local se limpia igualmente */ }
    closeAllDialogs();
    store.state = null;
    store.lastSync = null;
    store.refreshError = null;
    history.replaceState(null, '', location.pathname + location.search);
    renderLogin();
    toast('Sesión cerrada. Vuelve pronto.', 'ok');
  }

  /* ------------------------------------------------------------------------
     Piezas compartidas de interfaz
     ------------------------------------------------------------------------ */
  function pageHeadHTML({ title, subtitle = '', actions = '' }) {
    return `
      <header class="page-head">
        <div class="page-head-copy">
          <h1>${esc(title)}</h1>
          ${subtitle ? `<p>${subtitle}</p>` : ''}
        </div>
        ${actions ? `<div class="page-head-actions">${actions}</div>` : ''}
      </header>`;
  }

  function emptyStateHTML({ iconName = 'inbox', title, text = '', action = '', compact = false }) {
    return `
      <div class="empty${compact ? ' compact' : ''}">
        <div class="empty-icon">${icon(iconName, 23)}</div>
        <h3>${esc(title)}</h3>
        ${text ? `<p>${esc(text)}</p>` : ''}
        ${action}
      </div>`;
  }

  function searchBoxHTML(id, placeholder, value = '') {
    return `<div class="search-box">${icon('search', 16)}<input class="input" id="${id}" type="search" placeholder="${esc(placeholder)}" value="${esc(value)}" autocomplete="off" aria-label="${esc(placeholder)}"></div>`;
  }

  function sumBy(list, fn) {
    return (list || []).reduce((total, item) => total + (Number(fn(item)) || 0), 0);
  }

  function pluralize(count, singular, plural) {
    return `${fmtInt(count)} ${count === 1 ? singular : plural}`;
  }

  function bindSearchInput(input, handler) {
    if (!input) return;
    input.addEventListener('input', () => { handler(input.value); });
  }

  function productNameById(id) {
    const p = (store.state?.products || []).find((x) => x.id === id);
    return p ? p.name : 'Producto';
  }

  /* ------------------------------------------------------------------------
     Inicio
     ------------------------------------------------------------------------ */
  function pageDashboard() {
    const m = getMe();
    const s = store.state;
    const now = new Date();
    const hour = now.getHours();
    const greeting = hour < 12 ? 'Buenos días' : hour < 19 ? 'Buenas tardes' : 'Buenas noches';
    const allScope = scopeAllSales();
    const confirmed = (s.sales || []).filter((x) => x.status === 'Confirmada');
    const todaySales = confirmed.filter((x) => sameDay(x.date, now));
    const todayTotal = sumBy(todaySales, (x) => x.total);
    const todayAvg = todaySales.length ? Math.round(todayTotal / todaySales.length) : 0;
    const monthSales = confirmed.filter((x) => toDate(x.date) >= startOfMonth(now));
    const monthTotal = sumBy(monthSales, (x) => x.total);
    const days = lastNDays(7);
    const weekSeries = days.map((d) => ({
      date: d,
      label: d.toLocaleDateString('es-BO', { weekday: 'narrow' }).slice(0, 1).toUpperCase(),
      value: sumBy(confirmed.filter((x) => sameDay(x.date, d)), (x) => x.total),
      isToday: sameDay(d, now),
      full: d.toLocaleDateString('es-BO', { weekday: 'long', day: 'numeric', month: 'short' }),
    }));
    const weekMax = Math.max(1, ...weekSeries.map((d) => d.value));
    const weekTotal = sumBy(weekSeries, (d) => d.value);

    const creditSales = confirmed.filter((x) => x.method === 'Crédito' && (x.total - (x.paid || 0)) > 0);
    const receivable = sumBy(creditSales, (x) => x.total - (x.paid || 0));
    const pending = pendingCounts();
    const low = lowStockProducts();
    const active = activeProducts();
    const monthExpenses = canSeeExpenses()
      ? sumBy((s.expenses || []).filter((x) => toDate(x.date) >= startOfMonth(now)), (x) => x.amount)
      : 0;
    const monthProfit = hasProfitAccess() ? sumBy(monthSales, (x) => x.profit || 0) : 0;
    const net = monthProfit - monthExpenses;
    const inventoryValue = (hasCostAccess() && hasStockAccess())
      ? sumBy(s.products || [], (p) => (Number(p.stock) || 0) * (Number(p.cost) || 0))
      : null;

    const kpis = [];
    if (hasProfitAccess()) {
      if (canSeeExpenses()) {
        kpis.push({ label: 'Utilidad del mes', value: fmtMoney(net), sub: `Ganancia bruta ${fmtMoney(monthProfit)} · Gastos ${fmtMoney(monthExpenses)}`, icon: 'trendup', tone: 'menta' });
      } else {
        kpis.push({ label: 'Ganancia bruta del mes', value: fmtMoney(monthProfit), sub: `Ventas del mes ${fmtMoney(monthTotal)}`, icon: 'trendup', tone: 'menta' });
      }
    } else {
      const totalPending = pending.quotes + pending.orders;
      kpis.push({ label: 'Documentos pendientes', value: fmtInt(totalPending), sub: `${pending.quotes} proforma${pending.quotes === 1 ? '' : 's'} · ${pending.orders} pedido${pending.orders === 1 ? '' : 's'} por cerrar`, icon: 'file', tone: 'uva' });
    }
    kpis.push({
      label: 'Por cobrar', value: fmtMoney(receivable),
      sub: creditSales.length ? `${pluralize(creditSales.length, 'venta a crédito', 'ventas a crédito')} con saldo` : 'Sin saldos pendientes',
      icon: 'clock', tone: 'mango',
    });
    if (hasStockAccess()) {
      kpis.push({
        label: 'Stock bajo', value: fmtInt(low.length),
        sub: low.length ? 'Productos en o bajo su mínimo' : 'Todo el inventario sobre el mínimo',
        icon: low.length ? 'alerttriangle' : 'checkcircle', tone: low.length ? 'fresa' : 'menta', alert: low.length > 0,
      });
    } else {
      kpis.push({ label: 'Productos activos', value: fmtInt(active.length), sub: 'Disponibles para cotizar y vender', icon: 'box', tone: 'uva' });
    }
    if (inventoryValue !== null) {
      kpis.push({ label: 'Valor de inventario', value: fmtMoney(inventoryValue), sub: `${pluralize((s.products || []).length, 'producto', 'productos')} en el catálogo · costo promedio`, icon: 'box', tone: 'uva' });
    } else {
      kpis.push({ label: 'Ticket promedio de hoy', value: fmtMoney(todayAvg), sub: `${pluralize(todaySales.length, 'venta confirmada', 'ventas confirmadas')} hoy`, icon: 'receipt', tone: 'fresa' });
    }

    const actions = [];
    if (can('quotes')) actions.push(`<button class="btn btn-accent" type="button" data-action="new-quote">${icon('fileplus', 17)} Nueva proforma</button>`);
    if (can('sales')) actions.push(`<button class="btn btn-primary" type="button" data-action="new-sale">${icon('receipt', 17)} Registrar venta</button>`);

    const quickDefs = [
      { show: can('quotes'), action: 'new-quote', tone: 'fresa', icon: 'file', title: 'Nueva proforma', sub: 'Cotiza y comparte' },
      { show: can('orders'), action: 'new-order', tone: 'mango', icon: 'clipboard', title: 'Nuevo pedido', sub: 'Aparta sin mover stock' },
      { show: can('sales'), action: 'new-sale', tone: 'menta', icon: 'receipt', title: 'Registrar venta', sub: 'Descuenta stock y cobra' },
      { show: can('customers'), action: 'new-customer', tone: 'uva', icon: 'userplus', title: 'Nuevo cliente', sub: 'Guarda sus datos' },
      { show: can('purchases'), action: 'new-purchase', tone: 'cielo', icon: 'bag', title: 'Registrar compra', sub: 'Repón stock y costo' },
      { show: can('finance'), action: 'new-expense', tone: 'fresa', icon: 'wallet', title: 'Registrar gasto', sub: 'Controla salidas de caja' },
    ].filter((q) => q.show).slice(0, 4);

    const recent = allDocuments().slice(0, 6);
    const recentRows = recent.map(({ kind, doc }) => {
      const meta = KIND[kind];
      return `
        <button class="doc-row" type="button" data-action="open-doc" data-kind="${kind}" data-id="${esc(doc.id)}">
          <span class="tile ${meta.tile}">${icon(meta.icon, 18)}</span>
          <span class="doc-row-main">
            <span class="doc-row-title"><span class="doc-code">${esc(doc.number)}</span><span class="doc-row-kind">${esc(meta.label)}</span></span>
            <span class="doc-row-meta">${esc(doc.customer)} · ${esc(fmtRelative(doc.date))}</span>
          </span>
          <span class="doc-row-side">
            <span class="doc-row-amount">${fmtMoney(doc.total)}</span>
            ${badge(docStatusLabel(doc.status), docStatusTone(doc.status))}
          </span>
        </button>`;
    }).join('');

    const recentEmptyAction = can('quotes')
      ? `<button class="btn btn-secondary btn-sm" type="button" data-action="new-quote">${icon('plus', 15)} Crear primera proforma</button>`
      : can('sales')
        ? `<button class="btn btn-secondary btn-sm" type="button" data-action="new-sale">${icon('plus', 15)} Registrar primera venta</button>`
        : '';
    const recentPanel = `
      <article class="panel recent-panel">
        <div class="panel-head">
          <div>
            <h2 class="panel-title">Últimos documentos</h2>
            <p class="panel-sub">${allScope ? 'Movimiento reciente de proformas, pedidos y ventas.' : 'Tus proformas, pedidos y ventas más recientes.'}</p>
          </div>
          ${ROUTES['/ventas'].allow() ? `<a class="panel-action-link" href="#/ventas">Ver ventas ${icon('chevronright', 14)}</a>` : ''}
        </div>
        <div class="panel-body panel-body-flush doc-list">
          ${recentRows || emptyStateHTML({ iconName: 'file', title: 'Todavía no hay documentos', text: allScope ? 'Crea una proforma o registra la primera venta para empezar a mover el mostrador.' : 'Cuando crees una proforma o registres una venta, aparecerá aquí.', action: recentEmptyAction })}
        </div>
      </article>`;

    const sidePanels = [];
    if (hasStockAccess()) {
      const lowRows = low.slice(0, 5).map((p) => {
        const ratio = p.minStock > 0 ? Math.min(100, Math.max(4, Math.round((p.stock / Math.max(p.minStock * 2, 1)) * 100))) : 5;
        return `
          <button class="stock-item" type="button" data-action="go" data-route="/inventario">
            <span class="stock-item-top">
              <span class="stock-item-name">${esc(p.name)}<small>${esc(p.sku)}</small></span>
              <span class="stock-item-qty${p.stock > p.minStock ? ' ok' : ''}">${fmtInt(p.stock)} paq. · mín. ${fmtInt(p.minStock)}</span>
            </span>
            <span class="stock-bar"><i class="${p.stock > p.minStock ? 'ok' : ''}" style="width:${ratio}%"></i></span>
          </button>`;
      }).join('');
      sidePanels.push(`
        <article class="panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Stock bajo</h2>
              <p class="panel-sub">${low.length ? 'Repón pronto estos productos.' : 'Ningún producto está en su mínimo.'}</p>
            </div>
            <a class="panel-action-link" href="#/inventario">Ver inventario ${icon('chevronright', 14)}</a>
          </div>
          <div class="panel-body panel-body-flush stock-list">
            ${lowRows || emptyStateHTML({ iconName: 'checkcircle', title: 'Inventario bajo control', text: 'Todos los productos activos están por encima de su stock mínimo.', compact: true })}
          </div>
        </article>`);
    }

    const pendingItems = [];
    if (ROUTES['/proformas'].allow()) {
      const pendingQuotes = (s.quotes || []).filter((d) => d.status === 'Pendiente');
      pendingItems.push({ route: '/proformas', label: 'Proformas pendientes', count: pendingQuotes.length, amount: sumBy(pendingQuotes, (d) => d.total) });
    }
    if (ROUTES['/pedidos'].allow()) {
      const pendingOrders = (s.orders || []).filter((d) => d.status === 'Pendiente');
      pendingItems.push({ route: '/pedidos', label: 'Pedidos pendientes', count: pendingOrders.length, amount: sumBy(pendingOrders, (d) => d.total) });
    }
    if (pendingItems.length) {
      sidePanels.push(`
        <article class="panel">
          <div class="panel-head">
            <div>
              <h2 class="panel-title">Pendientes por cerrar</h2>
              <p class="panel-sub">Lo que aún espera convertirse en venta.</p>
            </div>
          </div>
          <div class="panel-body panel-body-flush">
            <div class="pending-list" style="grid-template-columns: repeat(${pendingItems.length}, minmax(0, 1fr));">
              ${pendingItems.map((p) => `
                <button class="pending-item" type="button" data-action="go" data-route="${p.route}">
                  <span>${esc(p.label)}</span>
                  <b>${fmtInt(p.count)}</b>
                  <small>${fmtMoney(p.amount)} en juego</small>
                </button>`).join('')}
            </div>
          </div>
        </article>`);
    }

    const barsHTML = weekSeries.map((d) => {
      const pct = d.value > 0 ? Math.max(10, Math.round((d.value / weekMax) * 100)) : 0;
      const title = `${d.full}: ${fmtMoney(d.value)}`;
      return `<div class="hero-bar-col${d.isToday ? ' is-today' : ''}" title="${esc(title)}"><div class="hero-bar-track"><div class="hero-bar${d.value > 0 ? ' has-value' : ''}${d.isToday ? ' today' : ''}" style="height:${pct}%"></div></div><span>${esc(d.label)}</span></div>`;
    }).join('');

    const greetingLine = `${greeting}, ${firstName(m.name)}.`;
    const scopeText = allScope ? 'Mostrando la operación completa del negocio.' : 'Mostrando tu actividad: ventas y documentos propios.';

    return `
      ${pageHeadHTML({
        title: greetingLine,
        subtitle: `Este es el pulso de LaYayo hoy, ${esc(fmtDate(now, 'long').toLowerCase())}. <span class="scope-tag">${allScope ? 'Vista completa' : 'Vista personal'}</span>`,
        actions: actions.join(''),
      })}
      <section class="dash-top" aria-label="Resumen del día">
        <article class="hero-card">
          <div class="hero-top">
            <div class="hero-top-left">
              <span class="hero-label">${allScope ? 'Hoy en el mostrador' : 'Tus ventas de hoy'}</span>
              <span class="hero-scope">${allScope ? 'Todo el equipo' : 'Solo tu actividad'}</span>
            </div>
            <span class="hero-date">${esc(now.toLocaleDateString('es-BO', { weekday: 'short', day: 'numeric', month: 'short' }))}</span>
          </div>
          <div class="hero-main">
            <div class="hero-figure">
              <div class="hero-amount">${fmtMoney(todayTotal)}</div>
              <div class="hero-meta">
                <span><b>${fmtInt(todaySales.length)}</b> ${todaySales.length === 1 ? 'venta confirmada' : 'ventas confirmadas'}</span>
                <span class="mini-sep"></span>
                <span>Ticket promedio <b>${fmtMoney(todayAvg)}</b></span>
              </div>
              ${todaySales.length === 0 ? '<p class="hero-hint">Aún no registras ventas hoy. Cuando confirmes la primera, aparecerá aquí.</p>' : ''}
            </div>
            <div class="hero-chart" role="img" aria-label="Ventas confirmadas de los últimos siete días: ${esc(fmtMoney(weekTotal))}">
              <div class="hero-bars">${barsHTML}</div>
              <div class="hero-chart-caption"><span>Últimos 7 días</span><span>${fmtMoney(weekTotal)}</span></div>
            </div>
          </div>
          <div class="hero-foot">
            <span class="hero-foot-item">${icon('chart', 14)} ${allScope ? 'Ventas de 7 días' : 'Tus ventas de 7 días'}: <b>${fmtMoney(weekTotal)}</b></span>
            ${ROUTES['/reportes'].allow() ? `<button class="hero-link" type="button" data-action="go" data-route="/reportes">Ver reportes ${icon('arrowright', 14)}</button>` : ''}
          </div>
        </article>
        <div class="kpi-grid">
          ${kpis.slice(0, 4).map((k) => `
            <article class="kpi-card${k.alert ? ' is-alert' : ''}">
              <div class="kpi-top"><span class="tile ${k.tone}">${icon(k.icon, 16)}</span><span class="kpi-label">${esc(k.label)}</span></div>
              <div class="kpi-value">${esc(k.value)}</div>
              <div class="kpi-sub">${esc(k.sub)}</div>
            </article>`).join('')}
        </div>
      </section>

      ${quickDefs.length ? `
        <section class="quick-grid" aria-label="Accesos rápidos">
          ${quickDefs.map((q) => `
            <button class="quick-card" type="button" data-action="${q.action}">
              <span class="tile ${q.tone}">${icon(q.icon, 19)}</span>
              <span class="quick-card-copy"><b>${esc(q.title)}</b><small>${esc(q.sub)}</small></span>
              ${icon('arrowright', 17)}
            </button>`).join('')}
        </section>` : ''}

      <section class="dash-lists">
        ${recentPanel}
        <div class="dash-side-col">${sidePanels.join('')}</div>
      </section>
      <div class="dash-foot-note">
        <span>${esc(scopeText)}</span>
        <span class="sync-inline">${icon('lock', 13)} Datos filtrados por el servidor según tu perfil.</span>
      </div>`;
  }

  /* ------------------------------------------------------------------------
     Proformas, pedidos y ventas
     ------------------------------------------------------------------------ */
  function truncate(text, max = 48) {
    const s = String(text ?? '');
    return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
  }

  function docTabs(kind) {
    const list = store.state[kind] || [];
    if (kind === 'sales') {
      return [
        { key: 'all', label: 'Todas', count: list.length },
        { key: 'Confirmada', label: 'Confirmadas', count: list.filter((d) => d.status === 'Confirmada').length },
        { key: 'credit', label: 'Crédito con saldo', count: list.filter((d) => d.status === 'Confirmada' && d.method === 'Crédito' && (d.total - (d.paid || 0)) > 0).length },
        { key: 'Anulada', label: 'Anuladas', count: list.filter((d) => d.status === 'Anulada').length },
      ];
    }
    return [
      { key: 'all', label: 'Todas', count: list.length },
      { key: 'Pendiente', label: 'Pendientes', count: list.filter((d) => d.status === 'Pendiente').length },
      { key: 'Convertida', label: 'Convertidas', count: list.filter((d) => d.status === 'Convertida').length },
      { key: 'Anulada', label: 'Anuladas', count: list.filter((d) => d.status === 'Anulada').length },
    ];
  }

  function normalizeText(value) {
    return String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  function filterDocs(kind, tab, query) {
    const route = `/${kind}`;
    const q = normalizeText(query);
    let rows = (store.state[kind] || []).slice().sort((a, b) => new Date(b.date) - new Date(a.date));
    if (tab && tab !== 'all') {
      if (kind === 'sales' && tab === 'credit') rows = rows.filter((d) => d.status === 'Confirmada' && d.method === 'Crédito' && (d.total - (d.paid || 0)) > 0);
      else rows = rows.filter((d) => d.status === tab);
    }
    if (q) {
      rows = rows.filter((d) => normalizeText([d.number, d.customer, d.user, d.notes, d.method].join(' ')).includes(q));
    }
    void route;
    return rows;
  }

  function docListHTML(kind) {
    const meta = KIND[kind];
    const route = `/${kind}`;
    const tab = ui.tab[route] || 'all';
    const search = ui.search[route] || '';
    const all = store.state[kind] || [];
    const rows = filterDocs(kind, tab, search);
    if (!rows.length) {
      const hasAny = all.length > 0;
      const filtered = hasAny && (tab !== 'all' || search.trim());
      if (!filtered) {
        const newAction = kind === 'quotes'
          ? `<button class="btn btn-primary btn-sm" type="button" data-action="new-quote">${icon('plus', 15)} Crear proforma</button>`
          : kind === 'orders'
            ? `<button class="btn btn-primary btn-sm" type="button" data-action="new-order">${icon('plus', 15)} Crear pedido</button>`
            : can('sales') ? `<button class="btn btn-primary btn-sm" type="button" data-action="new-sale">${icon('plus', 15)} Registrar venta</button>` : '';
        return emptyStateHTML({
          iconName: meta.icon,
          title: kind === 'quotes' ? 'Aún no hay proformas' : kind === 'orders' ? 'Aún no hay pedidos' : 'Aún no hay ventas',
          text: kind === 'quotes'
            ? 'Crea una proforma con los productos y el cliente. Podrás imprimirla, compartirla y convertirla en pedido o venta.'
            : kind === 'orders'
              ? 'Crea un pedido para apartar productos sin mover stock. Cuando esté listo, confírmalo como venta.'
              : 'Las ventas confirmadas descuentan stock y alimentan tus reportes y finanzas.',
          action: newAction,
        });
      }
      return emptyStateHTML({
        iconName: 'search',
        title: 'Sin resultados con ese filtro',
        text: 'Prueba con otro término de búsqueda o vuelve a ver todos los documentos.',
        action: `<button class="btn btn-secondary btn-sm" type="button" data-action="clear-doc-filters" data-kind="${kind}">${icon('refresh', 15)} Limpiar filtros</button>`,
      });
    }

    const head = kind === 'sales'
      ? `<tr><th>Documento</th><th>Cliente</th><th>Fecha</th><th>Método</th><th class="num">Total</th>${hasProfitAccess() ? '<th class="num">Ganancia</th>' : ''}<th>Estado</th><th style="text-align:right">Acciones</th></tr>`
      : `<tr><th>Documento</th><th>Cliente</th><th>Fecha</th><th class="num">Total</th><th>Estado</th><th style="text-align:right">Acciones</th></tr>`;

    const body = rows.map((doc) => {
      const isCanceled = doc.status === 'Anulada';
      const firstCell = `
        <td class="cell-primary">
          <button class="link-quiet" type="button" data-action="open-doc" data-kind="${kind}" data-id="${esc(doc.id)}"><span class="doc-code">${esc(doc.number)}</span></button>
          <div class="cell-sub">${esc(doc.user)} · ${esc(fmtTime(doc.date))}</div>
        </td>`;
      const customerCell = `<td data-label="Cliente"><div class="cell-title">${esc(doc.customer)}</div>${doc.notes ? `<div class="cell-sub">${esc(truncate(doc.notes, 46))}</div>` : ''}</td>`;
      const dateCell = `<td data-label="Fecha" class="nowrap">${esc(fmtDate(doc.date, 'short'))}</td>`;
      let extra = '';
      if (kind === 'sales') {
        const balance = Math.max(0, doc.total - (doc.paid || 0));
        const methodTone = doc.method === 'Efectivo' ? 'ok' : doc.method === 'Transferencia' ? 'info' : 'warn';
        extra += `<td data-label="Método"><span class="badge ${methodTone}">${esc(doc.method || '—')}</span></td>`;
        extra += `<td class="num" data-label="Total"><span class="strong">${fmtMoney(doc.total)}</span>${doc.status === 'Confirmada' && doc.method === 'Crédito' && balance > 0 ? `<div class="cell-sub">Saldo ${fmtMoney(balance)}</div>` : ''}</td>`;
        if (hasProfitAccess()) {
          extra += `<td class="num" data-label="Ganancia">${doc.status === 'Confirmada' && typeof doc.profit === 'number' ? fmtMoney(doc.profit) : '<span class="muted">—</span>'}</td>`;
        }
      } else {
        extra += `<td class="num" data-label="Total"><span class="strong">${fmtMoney(doc.total)}</span></td>`;
      }
      const statusCell = `<td data-label="Estado">${badge(docStatusLabel(doc.status), docStatusTone(doc.status))}</td>`;
      let actions = '';
      if (kind === 'sales' && doc.status === 'Confirmada' && doc.method === 'Crédito' && (doc.total - (doc.paid || 0)) > 0 && can('finance')) {
        actions += `<button class="btn btn-primary btn-sm" type="button" data-action="collect" data-id="${esc(doc.id)}">Cobrar</button>`;
      }
      actions += `<button class="btn btn-secondary btn-sm" type="button" data-action="open-doc" data-kind="${kind}" data-id="${esc(doc.id)}">Abrir</button>`;
      const actionsCell = `<td class="cell-actions-cell"><div class="cell-actions">${actions}</div></td>`;
      return `<tr class="${isCanceled ? 'row-muted' : ''}">${firstCell}${customerCell}${dateCell}${extra}${statusCell}${actionsCell}</tr>`;
    }).join('');

    return `
      <div class="table-wrap">
        <table class="data-table" aria-label="${esc(meta.plural)}">
          <thead>${head}</thead>
          <tbody>${body}</tbody>
        </table>
      </div>
      <div class="table-foot-note">Mostrando ${fmtInt(rows.length)} de ${fmtInt(all.length)} ${all.length === 1 ? 'documento' : 'documentos'}.</div>`;
  }

  function docToolbarHTML(kind) {
    const route = `/${kind}`;
    const tab = ui.tab[route] || 'all';
    const tabs = docTabs(kind);
    return `
      <div class="toolbar">
        <div class="toolbar-left">
          <div class="tabs" role="tablist" aria-label="Filtrar ${esc(KIND[kind].plural.toLowerCase())}">
            ${tabs.map((t) => `<button class="tab${t.key === tab ? ' active' : ''}" type="button" role="tab" aria-selected="${t.key === tab}" data-action="doc-tab" data-kind="${kind}" data-tab="${esc(t.key)}">${esc(t.label)} <span class="count">${t.count}</span></button>`).join('')}
          </div>
        </div>
        <div class="toolbar-right">
          ${searchBoxHTML(`search-${kind}`, 'Buscar número, cliente o vendedor…', ui.search[route] || '')}
        </div>
      </div>`;
  }

  function bindDocSearch(kind) {
    const route = `/${kind}`;
    bindSearchInput($(`#search-${kind}`), (value) => {
      ui.search[route] = value;
      const host = $('#doc-list-host');
      if (host) host.innerHTML = docListHTML(kind);
    });
  }

  function afterQuotes() { bindDocSearch('quotes'); }
  function afterOrders() { bindDocSearch('orders'); }
  function afterSales() { bindDocSearch('sales'); }

  function pageQuotes() {
    const list = store.state.quotes || [];
    const pending = list.filter((d) => d.status === 'Pendiente');
    const converted = list.filter((d) => d.status === 'Convertida');
    return `
      ${pageHeadHTML({
        title: 'Proformas',
        subtitle: 'Cotizaciones claras que se convierten en pedidos o ventas sin volver a escribir los productos.',
        actions: `<button class="btn btn-accent" type="button" data-action="new-quote">${icon('fileplus', 17)} Nueva proforma</button>`,
      })}
      <div class="quick-stats">
        <span class="quick-stat"><b>${fmtInt(pending.length)}</b> pendientes</span>
        <span class="quick-stat accent"><b>${fmtMoney(sumBy(pending, (d) => d.total))}</b> por convertir</span>
        <span class="quick-stat"><b>${fmtInt(converted.length)}</b> convertidas</span>
      </div>
      ${docToolbarHTML('quotes')}
      <section class="panel" aria-label="Listado de proformas">
        <div id="doc-list-host">${docListHTML('quotes')}</div>
      </section>`;
  }

  function pageOrders() {
    const list = store.state.orders || [];
    const pending = list.filter((d) => d.status === 'Pendiente');
    const converted = list.filter((d) => d.status === 'Convertida');
    return `
      ${pageHeadHTML({
        title: 'Pedidos',
        subtitle: 'Pedidos que esperan su confirmación. No mueven stock ni suman a caja hasta convertirse en venta.',
        actions: `<button class="btn btn-mango" type="button" data-action="new-order">${icon('clipboard', 17)} Nuevo pedido</button>`,
      })}
      <div class="quick-stats">
        <span class="quick-stat"><b>${fmtInt(pending.length)}</b> pendientes</span>
        <span class="quick-stat accent"><b>${fmtMoney(sumBy(pending, (d) => d.total))}</b> en pedidos abiertos</span>
        <span class="quick-stat"><b>${fmtInt(converted.length)}</b> convertidos en venta</span>
      </div>
      ${docToolbarHTML('orders')}
      <section class="panel" aria-label="Listado de pedidos">
        <div id="doc-list-host">${docListHTML('orders')}</div>
      </section>`;
  }

  function pageSales() {
    const list = store.state.sales || [];
    const confirmed = list.filter((d) => d.status === 'Confirmada');
    const credit = confirmed.filter((d) => d.method === 'Crédito' && (d.total - (d.paid || 0)) > 0);
    const canCreate = can('sales');
    const stats = [
      `<span class="quick-stat"><b>${fmtInt(confirmed.length)}</b> confirmadas</span>`,
      `<span class="quick-stat"><b>${fmtMoney(sumBy(confirmed, (d) => d.total))}</b> vendido</span>`,
      `<span class="quick-stat accent"><b>${fmtMoney(sumBy(credit, (d) => d.total - (d.paid || 0)))}</b> por cobrar</span>`,
    ];
    if (hasProfitAccess()) stats.push(`<span class="quick-stat"><b>${fmtMoney(sumBy(confirmed, (d) => d.profit || 0))}</b> ganancia bruta</span>`);
    return `
      ${pageHeadHTML({
        title: 'Ventas',
        subtitle: scopeAllSales()
          ? 'Cada venta confirmada descuenta stock, registra su costo y alimenta la caja del negocio.'
          : 'Cada venta confirmada descuenta stock y alimenta la caja. Aquí ves tus propias ventas.',
        actions: canCreate ? `<button class="btn btn-primary" type="button" data-action="new-sale">${icon('receipt', 17)} Registrar venta</button>` : '',
      })}
      <div class="quick-stats">${stats.join('')}</div>
      ${docToolbarHTML('sales')}
      <section class="panel" aria-label="Listado de ventas">
        <div id="doc-list-host">${docListHTML('sales')}</div>
      </section>`;
  }

  /* ------------------------------------------------------------------------
     Inventario
     ------------------------------------------------------------------------ */
  function productCategories() {
    return Array.from(new Set((store.state.products || []).map((p) => p.category || 'Otros'))).sort((a, b) => a.localeCompare(b, 'es'));
  }

  function filteredProducts() {
    const q = normalizeText(ui.invSearch);
    const cat = ui.invCategory;
    return (store.state.products || [])
      .filter((p) => {
        if (cat !== 'all' && (p.category || 'Otros') !== cat) return false;
        if (ui.invLow && hasStockAccess() && !(p.active && typeof p.stock === 'number' && p.stock <= p.minStock)) return false;
        if (q && !normalizeText([p.name, p.sku, p.category].join(' ')).includes(q)) return false;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  function catalogTableHTML() {
    const products = store.state.products || [];
    const rows = filteredProducts();
    if (!rows.length) {
      const filtered = products.length > 0 && (ui.invSearch.trim() || ui.invCategory !== 'all' || ui.invLow);
      if (!filtered) {
        return emptyStateHTML({
          iconName: 'box',
          title: 'Aún no hay productos en el catálogo',
          text: can('editProducts') && can('cost')
            ? 'Crea tu primer producto con su precio, costo y stock mínimo para empezar a cotizar y vender.'
            : 'Cuando el administrador agregue productos, aparecerán aquí.',
          action: can('editProducts') && can('cost') ? `<button class="btn btn-primary btn-sm" type="button" data-action="new-product">${icon('plus', 15)} Crear producto</button>` : '',
        });
      }
      return emptyStateHTML({
        iconName: 'search',
        title: 'Sin productos con ese filtro',
        text: 'Prueba con otra categoría, revisa la búsqueda o desactiva el filtro de stock bajo.',
        action: `<button class="btn btn-secondary btn-sm" type="button" data-action="clear-inv-filters">${icon('refresh', 15)} Limpiar filtros</button>`,
      });
    }
    const showCost = hasCostAccess();
    const showStock = hasStockAccess();
    const showActions = can('purchases') || can('adjust') || can('editProducts');
    const head = `
      <tr>
        <th>Producto</th>
        <th>Presentación</th>
        <th class="num">Precio venta</th>
        ${showCost ? '<th class="num">Costo</th>' : ''}
        ${showStock ? '<th class="num">Stock</th>' : ''}
        <th>Estado</th>
        ${showActions ? '<th style="text-align:right">Acciones</th>' : ''}
      </tr>`;
    const body = rows.map((p) => {
      const low = showStock && p.active && typeof p.stock === 'number' && p.stock <= p.minStock;
      const statusBadge = !p.active ? badge('Inactivo', 'neutral') : low ? badge('Stock bajo', 'warn') : badge('Activo', 'ok');
      const actions = showActions ? `
        <td class="cell-actions-cell">
          <div class="cell-actions">
            ${can('purchases') && p.active ? `<button class="btn btn-secondary btn-sm btn-icon" type="button" data-action="purchase" data-id="${esc(p.id)}" title="Registrar compra" aria-label="Registrar compra de ${esc(p.name)}">${icon('bag', 15)}</button>` : ''}
            ${can('adjust') ? `<button class="btn btn-secondary btn-sm btn-icon" type="button" data-action="adjust" data-id="${esc(p.id)}" title="Ajustar stock" aria-label="Ajustar stock de ${esc(p.name)}">${icon('sliders', 15)}</button>` : ''}
            ${can('editProducts') ? `<button class="btn btn-secondary btn-sm btn-icon" type="button" data-action="edit-product" data-id="${esc(p.id)}" title="Editar producto" aria-label="Editar ${esc(p.name)}">${icon('pencil', 15)}</button>` : ''}
          </div>
        </td>` : '';
      return `
        <tr class="${!p.active ? 'row-muted' : low ? 'row-low' : ''}">
          <td class="cell-primary">
            <div class="cell-title">${esc(p.name)}</div>
            <div class="cell-sub">${esc(p.sku)} · ${esc(p.category || 'Otros')}</div>
          </td>
          <td data-label="Presentación" class="nowrap">${fmtInt(p.units)} u / paquete</td>
          <td class="num" data-label="Precio venta"><span class="strong">${fmtMoney(p.price)}</span></td>
          ${showCost ? `<td class="num" data-label="Costo">${fmtMoney(p.cost)}</td>` : ''}
          ${showStock ? `<td class="num" data-label="Stock"><div class="stock-cell${low ? ' is-low' : ''}"><b>${fmtInt(p.stock)} paq.</b><small>mín. ${fmtInt(p.minStock)}</small></div></td>` : ''}
          <td data-label="Estado">${statusBadge}</td>
          ${actions}
        </tr>`;
    }).join('');
    return `
      <section class="panel" aria-label="Catálogo de productos">
        <div class="table-wrap">
          <table class="data-table">
            <thead>${head}</thead>
            <tbody>${body}</tbody>
          </table>
        </div>
        <div class="table-foot-note">Mostrando ${fmtInt(rows.length)} de ${fmtInt(products.length)} productos.${showStock ? ' Stock en paquetes completos.' : ''}${!showCost ? ' Los costos están ocultos para tu perfil.' : ''}</div>
      </section>`;
  }

  const MOV_TYPES = [
    { key: 'all', label: 'Todos' },
    { key: 'Venta', label: 'Ventas' },
    { key: 'Compra', label: 'Compras' },
    { key: 'Ajuste', label: 'Ajustes' },
    { key: 'Anulación', label: 'Anulaciones' },
    { key: 'Saldo inicial demo', label: 'Inicial' },
  ];
  const MOV_META = {
    'Venta': { cls: 'venta', icon: 'receipt' },
    'Compra': { cls: 'compra', icon: 'bag' },
    'Ajuste': { cls: 'ajuste', icon: 'sliders' },
    'Anulación': { cls: 'anulacion', icon: 'undo' },
    'Saldo inicial demo': { cls: 'demo', icon: 'box' },
  };

  function filteredMovements() {
    const q = normalizeText(ui.movSearch);
    const type = ui.tab['/movimientos'] || 'all';
    return (store.state.movements || [])
      .filter((mv) => {
        if (type !== 'all' && mv.type !== type) return false;
        if (q && !normalizeText([mv.product, mv.type, mv.ref, mv.user].join(' ')).includes(q)) return false;
        return true;
      })
      .sort((a, b) => new Date(b.date) - new Date(a.date));
  }

  function movementsTableHTML() {
    const all = store.state.movements || [];
    const rows = filteredMovements();
    if (!all.length) {
      return emptyStateHTML({
        iconName: 'history',
        title: 'Todavía no hay movimientos de stock',
        text: 'Las ventas, compras, ajustes y anulaciones aparecerán aquí con su saldo resultante.',
      });
    }
    if (!rows.length) {
      return emptyStateHTML({
        iconName: 'search',
        title: 'Sin movimientos con ese filtro',
        text: 'Cambia el tipo de movimiento o prueba con otra búsqueda.',
        action: `<button class="btn btn-secondary btn-sm" type="button" data-action="clear-mov-filters">${icon('refresh', 15)} Limpiar filtros</button>`,
      });
    }
    const body = rows.map((mv) => {
      const meta = MOV_META[mv.type] || { cls: 'demo', icon: 'box' };
      const positive = mv.qty > 0;
      return `
        <tr>
          <td class="cell-primary">
            <div class="cell-title">${esc(mv.product)}</div>
            <div class="cell-sub">${esc(fmtDateTime(mv.date))}</div>
          </td>
          <td data-label="Movimiento"><span class="mov-type ${meta.cls}">${icon(meta.icon, 15)} ${esc(mv.type)}</span></td>
          <td class="num" data-label="Cantidad"><span class="movement-qty ${positive ? 'plus' : 'minus'}">${positive ? '+' : '−'}${fmtInt(Math.abs(mv.qty))} paq.</span></td>
          <td class="num" data-label="Saldo">${fmtInt(mv.balance)} paq.</td>
          <td data-label="Referencia">${esc(mv.ref)}</td>
          <td data-label="Usuario">${esc(mv.user || 'Sistema')}</td>
        </tr>`;
    }).join('');
    return `
      <section class="panel" aria-label="Movimientos de inventario">
        <div class="table-wrap">
          <table class="data-table">
            <thead><tr><th>Producto</th><th>Movimiento</th><th class="num">Cantidad</th><th class="num">Saldo</th><th>Referencia</th><th>Usuario</th></tr></thead>
            <tbody>${body}</tbody>
          </table>
        </div>
        <div class="table-foot-note">Mostrando ${fmtInt(rows.length)} de ${fmtInt(all.length)} movimientos.</div>
      </section>`;
  }

  function inventoryFiltersRowHTML(tab) {
    if (tab === 'movements') {
      const all = store.state.movements || [];
      const current = ui.tab['/movimientos'] || 'all';
      const tabs = MOV_TYPES.map((t) => ({
        key: t.key,
        label: t.label,
        count: t.key === 'all' ? all.length : all.filter((m) => m.type === t.key).length,
      }));
      return `
        <div class="tabs" role="tablist" aria-label="Tipo de movimiento" style="margin-bottom:14px">
          ${tabs.map((t) => `<button class="tab${t.key === current ? ' active' : ''}" type="button" role="tab" aria-selected="${t.key === current}" data-action="mov-tab" data-tab="${esc(t.key)}">${esc(t.label)} <span class="count">${t.count}</span></button>`).join('')}
        </div>`;
    }
    const cats = productCategories();
    if (ui.invCategory !== 'all' && !cats.includes(ui.invCategory)) ui.invCategory = 'all';
    return `
      <div class="toolbar" style="margin-bottom:12px">
        <div class="toolbar-left">
          <select class="select filter-select" id="inv-category" aria-label="Filtrar por categoría">
            <option value="all"${ui.invCategory === 'all' ? ' selected' : ''}>Todas las categorías</option>
            ${cats.map((c) => `<option value="${esc(c)}"${ui.invCategory === c ? ' selected' : ''}>${esc(c)}</option>`).join('')}
          </select>
          ${hasStockAccess() ? `<label class="check-row" style="padding:8px 4px"><input type="checkbox" id="inv-low"${ui.invLow ? ' checked' : ''}><span>Solo stock bajo</span></label>` : ''}
        </div>
        <div class="toolbar-right">
          <span class="readonly-note">${icon('lock', 14)} ${hasCostAccess() ? 'Los costos se actualizan con cada compra.' : 'Costos ocultos para tu perfil.'}</span>
        </div>
      </div>`;
  }

  function inventoryListHTML() {
    const tab = ui.tab['/inventario'] === 'movements' && hasStockAccess() ? 'movements' : 'catalog';
    return `
      ${inventoryFiltersRowHTML(tab)}
      <div id="inv-table-host">${tab === 'catalog' ? catalogTableHTML() : movementsTableHTML()}</div>`;
  }

  function pageInventory() {
    const products = store.state.products || [];
    const acts = [];
    if (can('purchases')) acts.push(`<button class="btn btn-secondary" type="button" data-action="new-purchase">${icon('bag', 17)} Registrar compra</button>`);
    if (can('editProducts') && can('cost')) acts.push(`<button class="btn btn-primary" type="button" data-action="new-product">${icon('packageplus', 17)} Nuevo producto</button>`);
    const stats = [`<span class="quick-stat"><b>${fmtInt(products.length)}</b> productos</span>`];
    if (hasStockAccess()) {
      stats.push(`<span class="quick-stat"><b>${fmtInt(sumBy(products, (p) => p.stock || 0))}</b> paquetes en stock</span>`);
      const low = lowStockProducts();
      stats.push(`<span class="quick-stat${low.length ? ' accent' : ''}"><b>${fmtInt(low.length)}</b> con stock bajo</span>`);
    }
    if (hasCostAccess() && hasStockAccess()) {
      stats.push(`<span class="quick-stat"><b>${fmtMoney(sumBy(products, (p) => (p.stock || 0) * (p.cost || 0)))}</b> valorizado al costo</span>`);
    }
    const tab = ui.tab['/inventario'] === 'movements' && hasStockAccess() ? 'movements' : 'catalog';
    const searchVal = tab === 'movements' ? ui.movSearch : ui.invSearch;
    const searchPlaceholder = tab === 'movements' ? 'Buscar producto, ref. o usuario…' : 'Buscar producto, SKU o categoría…';
    const movementsCount = (store.state.movements || []).length;
    return `
      ${pageHeadHTML({
        title: 'Inventario',
        subtitle: 'Catálogo, stock y movimientos en un solo lugar. Cada paquete que entra o sale queda registrado.',
        actions: acts.join(''),
      })}
      <div class="quick-stats">${stats.join('')}</div>
      <div class="toolbar">
        <div class="toolbar-left">
          <div class="tabs" role="tablist" aria-label="Vista de inventario">
            <button class="tab${tab === 'catalog' ? ' active' : ''}" type="button" role="tab" aria-selected="${tab === 'catalog'}" data-action="inv-tab" data-tab="catalog">Catálogo <span class="count">${products.length}</span></button>
            ${hasStockAccess() ? `<button class="tab${tab === 'movements' ? ' active' : ''}" type="button" role="tab" aria-selected="${tab === 'movements'}" data-action="inv-tab" data-tab="movements">Movimientos <span class="count">${movementsCount}</span></button>` : ''}
          </div>
        </div>
        <div class="toolbar-right">
          ${searchBoxHTML('inventory-search', searchPlaceholder, searchVal)}
        </div>
      </div>
      <div id="inv-list-host">${inventoryListHTML()}</div>`;
  }

  function afterInventory() {
    const tab = ui.tab['/inventario'] === 'movements' && hasStockAccess() ? 'movements' : 'catalog';
    const searchInput = $('#inventory-search');
    if (searchInput) {
      bindSearchInput(searchInput, (value) => {
        if (tab === 'movements') ui.movSearch = value;
        else ui.invSearch = value;
        const host = $('#inv-table-host');
        if (host) host.innerHTML = tab === 'catalog' ? catalogTableHTML() : movementsTableHTML();
      });
    }
    if (tab === 'catalog') {
      const cat = $('#inv-category');
      if (cat) cat.addEventListener('change', () => {
        ui.invCategory = cat.value;
        const host = $('#inv-table-host');
        if (host) host.innerHTML = catalogTableHTML();
      });
      const low = $('#inv-low');
      if (low) low.addEventListener('change', () => {
        ui.invLow = low.checked;
        const host = $('#inv-table-host');
        if (host) host.innerHTML = catalogTableHTML();
      });
    }
  }

  /* ------------------------------------------------------------------------
     Clientes
     ------------------------------------------------------------------------ */
  function filteredCustomers() {
    const q = normalizeText(ui.search['/clientes']);
    return (store.state.customers || [])
      .filter((c) => !q || normalizeText([c.name, c.phone, c.nit, c.address].join(' ')).includes(q))
      .sort((a, b) => Number(b.isGeneral) - Number(a.isGeneral) || a.name.localeCompare(b.name, 'es'));
  }

  function customersTableHTML() {
    const all = store.state.customers || [];
    const rows = filteredCustomers();
    const canManage = can('customers');
    if (!rows.length) {
      if (!all.length) {
        return emptyStateHTML({
          iconName: 'users',
          title: 'Aún no hay clientes',
          text: canManage ? 'Crea la primera ficha para agilizar proformas, pedidos y ventas.' : 'Cuando se registren clientes, aparecerán aquí.',
          action: canManage ? `<button class="btn btn-primary btn-sm" type="button" data-action="new-customer">${icon('plus', 15)} Nuevo cliente</button>` : '',
        });
      }
      return emptyStateHTML({
        iconName: 'search',
        title: 'Sin clientes con esa búsqueda',
        text: 'Prueba con otro nombre, NIT o número de teléfono.',
        action: `<button class="btn btn-secondary btn-sm" type="button" data-action="clear-customer-search">${icon('refresh', 15)} Limpiar búsqueda</button>`,
      });
    }
    const body = rows.map((c) => {
      const digits = cleanPhoneDigits(c.phone);
      const wa = digits ? `https://wa.me/${digits}?text=${encodeURIComponent('Hola ' + c.name + ', te escribimos de LaYayo Pops Industries.')}` : '';
      return `
        <tr>
          <td class="cell-primary">
            <div class="customer-cell">
              <span class="customer-mono${c.isGeneral ? ' general' : ''}">${esc(initials(c.name))}</span>
              <div class="cell-text">
                <div class="cell-title">${esc(c.name)} ${c.isGeneral ? badge('General', 'warn', false) : ''}</div>
                <div class="cell-sub">${c.isGeneral ? 'Cliente por defecto para ventas rápidas' : 'Cliente registrado'}</div>
              </div>
            </div>
          </td>
          <td data-label="Teléfono">${c.phone ? `<a class="contact-link" href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}">${esc(c.phone)}</a>` : '<span class="muted">Sin teléfono</span>'}</td>
          <td data-label="NIT">${c.nit ? esc(c.nit) : '<span class="muted">—</span>'}</td>
          <td data-label="Dirección">${c.address ? `<span class="addr-text" title="${esc(c.address)}">${esc(c.address)}</span>` : '<span class="muted">—</span>'}</td>
          ${(canManage || wa) ? `
            <td class="cell-actions-cell">
              <div class="cell-actions">
                ${wa ? `<a class="btn btn-secondary btn-sm btn-icon" href="${esc(wa)}" target="_blank" rel="noopener" title="Escribir por WhatsApp" aria-label="Escribir a ${esc(c.name)} por WhatsApp">${icon('message', 15)}</a>` : ''}
                ${canManage ? `<button class="btn btn-secondary btn-sm" type="button" data-action="edit-customer" data-id="${esc(c.id)}">${icon('pencil', 14)} Editar</button>` : ''}
              </div>
            </td>` : ''}
        </tr>`;
    }).join('');
    return `
      <section class="panel" aria-label="Listado de clientes">
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr><th>Cliente</th><th>Teléfono</th><th>NIT</th><th>Dirección</th>${(canManage || rows.some((c) => c.phone)) ? '<th style="text-align:right">Acciones</th>' : ''}</tr>
            </thead>
            <tbody>${body}</tbody>
          </table>
        </div>
        <div class="table-foot-note">Mostrando ${fmtInt(rows.length)} de ${fmtInt(all.length)} clientes.</div>
      </section>`;
  }

  function pageCustomers() {
    const all = store.state.customers || [];
    const withPhone = all.filter((c) => c.phone).length;
    return `
      ${pageHeadHTML({
        title: 'Clientes',
        subtitle: 'Fichas ordenadas para cotizar y vender más rápido. Guarda teléfono, NIT y dirección; tú controlas quién puede editarlas.',
        actions: can('customers') ? `<button class="btn btn-primary" type="button" data-action="new-customer">${icon('userplus', 17)} Nuevo cliente</button>` : '',
      })}
      <div class="quick-stats">
        <span class="quick-stat"><b>${fmtInt(all.length)}</b> clientes</span>
        <span class="quick-stat"><b>${fmtInt(withPhone)}</b> con teléfono o WhatsApp</span>
        ${!can('customers') ? '<span class="quick-stat">Solo lectura: tu perfil no edita clientes</span>' : ''}
      </div>
      <div class="toolbar">
        <div class="toolbar-left"><span class="readonly-note">${icon('users', 14)} Clientes disponibles para proformas, pedidos y ventas.</span></div>
        <div class="toolbar-right">${searchBoxHTML('customers-search', 'Buscar nombre, NIT o teléfono…', ui.search['/clientes'] || '')}</div>
      </div>
      <div id="customers-host">${customersTableHTML()}</div>`;
  }

  function afterCustomers() {
    bindSearchInput($('#customers-search'), (value) => {
      ui.search['/clientes'] = value;
      const host = $('#customers-host');
      if (host) host.innerHTML = customersTableHTML();
    });
  }

  /* ------------------------------------------------------------------------
     Finanzas
     ------------------------------------------------------------------------ */
  function pageFinance() {
    const s = store.state;
    const now = new Date();
    const monthStart = startOfMonth(now);
    const confirmed = (s.sales || []).filter((x) => x.status === 'Confirmada');
    const monthSales = confirmed.filter((x) => toDate(x.date) >= monthStart);
    const monthExpenses = sumBy((s.expenses || []).filter((x) => toDate(x.date) >= monthStart), (x) => x.amount);
    const monthRevenue = sumBy(monthSales, (x) => x.total);
    const monthProfit = hasProfitAccess() ? sumBy(monthSales, (x) => x.profit || 0) : null;
    const monthNet = monthProfit === null ? null : monthProfit - monthExpenses;
    const collected = sumBy(confirmed, (x) => Math.min(x.total, x.paid || 0));
    const receivables = confirmed
      .filter((x) => x.method === 'Crédito' && (x.total - (x.paid || 0)) > 0)
      .sort((a, b) => new Date(a.date) - new Date(b.date));
    const totalReceivable = sumBy(receivables, (x) => x.total - (x.paid || 0));
    const allExpenses = (s.expenses || []).slice().sort((a, b) => new Date(b.date) - new Date(a.date));
    const payments = (s.payments || []).slice().sort((a, b) => new Date(b.date) - new Date(a.date));

    const firstCard = monthNet !== null
      ? `<article class="fin-kpi is-dark"><div class="fin-kpi-top"><span class="fin-kpi-icon">${icon('trendup', 15)}</span><span class="fin-kpi-label">Utilidad del mes</span></div><div class="fin-kpi-value">${fmtMoney(monthNet)}</div><div class="fin-kpi-sub">Ganancia bruta ${fmtMoney(monthProfit)} − gastos ${fmtMoney(monthExpenses)}</div></article>`
      : `<article class="fin-kpi is-dark"><div class="fin-kpi-top"><span class="fin-kpi-icon">${icon('receipt', 15)}</span><span class="fin-kpi-label">Ventas del mes</span></div><div class="fin-kpi-value">${fmtMoney(monthRevenue)}</div><div class="fin-kpi-sub">${pluralize(monthSales.length, 'venta confirmada', 'ventas confirmadas')} este mes</div></article>`;

    const receivableItems = receivables.map((sale) => {
      const balance = sale.total - (sale.paid || 0);
      const pct = sale.total > 0 ? Math.round(((sale.paid || 0) / sale.total) * 100) : 0;
      return `
        <div class="receivable-item">
          <div class="receivable-main">
            <div class="receivable-title">
              <button class="link-quiet" type="button" data-action="open-doc" data-kind="sales" data-id="${esc(sale.id)}"><span class="doc-code">${esc(sale.number)}</span></button>
              ${badge('Crédito', 'warn')}
            </div>
            <div class="receivable-meta">${esc(sale.customer)} · ${esc(fmtDate(sale.date, 'short'))}</div>
            <div class="progress-line" title="Pagado ${fmtMoney(sale.paid || 0)} de ${fmtMoney(sale.total)}"><i style="width:${Math.max(0, Math.min(100, pct))}%"></i></div>
          </div>
          <div class="receivable-amount">
            <b>${fmtMoney(balance)}</b>
            <small>de ${fmtMoney(sale.total)} · pagado ${fmtMoney(sale.paid || 0)}</small>
          </div>
          <button class="btn btn-primary btn-sm" type="button" data-action="collect" data-id="${esc(sale.id)}">${icon('banknote', 14)} Abonar</button>
        </div>`;
    }).join('');

    const expenseRows = allExpenses.map((x) => `
      <tr>
        <td class="cell-primary">
          <div class="cell-title">${esc(x.description)}</div>
          <div class="cell-sub">${esc(x.category)} · ${esc(x.user)}</div>
        </td>
        <td data-label="Fecha" class="nowrap">${esc(fmtDate(x.date, 'short'))}</td>
        <td class="num" data-label="Monto"><span class="strong">${fmtMoney(x.amount)}</span></td>
      </tr>`).join('');

    const paymentItems = payments.slice(0, 12).map((p) => `
      <div class="payment-item">
        <span class="tile menta sm">${icon('banknote', 15)}</span>
        <div class="payment-main">
          <div class="payment-title">Abono a ${esc(p.number || 'venta')}</div>
          <div class="payment-meta">${esc(p.user)} · ${esc(fmtDateTime(p.date))}</div>
        </div>
        <span class="payment-amount">+${fmtMoney(p.amount)}</span>
      </div>`).join('');

    return `
      ${pageHeadHTML({
        title: 'Finanzas',
        subtitle: 'Caja, cuentas por cobrar y gastos del negocio. Registra cada salida y abono para saber cuánto entra y cuánto queda.',
        actions: `<button class="btn btn-primary" type="button" data-action="new-expense">${icon('plus', 17)} Registrar gasto</button>`,
      })}
      <div class="fin-kpis">
        ${firstCard}
        <article class="fin-kpi">
          <div class="fin-kpi-top"><span class="fin-kpi-icon">${icon('banknote', 15)}</span><span class="fin-kpi-label">Cobrado acumulado</span></div>
          <div class="fin-kpi-value">${fmtMoney(collected)}</div>
          <div class="fin-kpi-sub">Contado y abonos de ventas confirmadas</div>
        </article>
        <article class="fin-kpi">
          <div class="fin-kpi-top"><span class="fin-kpi-icon">${icon('clock', 15)}</span><span class="fin-kpi-label">Por cobrar</span></div>
          <div class="fin-kpi-value">${fmtMoney(totalReceivable)}</div>
          <div class="fin-kpi-sub">${receivables.length ? pluralize(receivables.length, 'venta a crédito abierta', 'ventas a crédito abiertas') : 'Sin saldos pendientes'}</div>
        </article>
        <article class="fin-kpi">
          <div class="fin-kpi-top"><span class="fin-kpi-icon">${icon('wallet', 15)}</span><span class="fin-kpi-label">Gastos del mes</span></div>
          <div class="fin-kpi-value">${fmtMoney(monthExpenses)}</div>
          <div class="fin-kpi-sub">${pluralize((s.expenses || []).filter((x) => toDate(x.date) >= monthStart).length, 'gasto registrado', 'gastos registrados')} este mes</div>
        </article>
      </div>

      <div class="fin-grid">
        <div class="fin-col">
          <article class="panel">
            <div class="panel-head">
              <div>
                <h2 class="panel-title">Cuentas por cobrar</h2>
                <p class="panel-sub">Ventas a crédito con saldo pendiente.</p>
              </div>
              ${receivables.length ? `<span class="badge warn no-dot">${fmtMoney(totalReceivable)}</span>` : ''}
            </div>
            <div class="panel-body panel-body-flush receivable-list">
              ${receivableItems || emptyStateHTML({ iconName: 'checkcircle', title: 'No hay saldos pendientes', text: 'Todas las ventas a crédito están cobradas o aún no registras ventas con saldo.', compact: true })}
            </div>
          </article>

          <article class="panel">
            <div class="panel-head">
              <div>
                <h2 class="panel-title">Abonos recientes</h2>
                <p class="panel-sub">Los últimos pagos parciales recibidos.</p>
              </div>
            </div>
            <div class="panel-body panel-body-flush payment-list">
              ${paymentItems || emptyStateHTML({ iconName: 'banknote', title: 'Sin abonos registrados', text: 'Cuando cobres un abono de una venta a crédito, quedará listado aquí.', compact: true })}
            </div>
          </article>
        </div>

        <div class="fin-col">
          <article class="panel">
            <div class="panel-head">
              <div>
                <h2 class="panel-title">Gastos del negocio</h2>
                <p class="panel-sub">${allExpenses.length ? `${pluralize(allExpenses.length, 'gasto registrado', 'gastos registrados')} · ${fmtMoney(sumBy(allExpenses, (x) => x.amount))} en total` : 'Aún no hay gastos registrados.'}</p>
              </div>
              <button class="btn btn-secondary btn-sm" type="button" data-action="new-expense">${icon('plus', 14)} Nuevo gasto</button>
            </div>
            <div class="panel-body panel-body-flush">
              ${allExpenses.length ? `
                <div class="table-wrap">
                  <table class="data-table" aria-label="Gastos del negocio">
                    <thead><tr><th>Concepto</th><th>Fecha</th><th class="num">Monto</th></tr></thead>
                    <tbody>${expenseRows}</tbody>
                  </table>
                </div>` : emptyStateHTML({ iconName: 'wallet', title: 'Sin gastos registrados', text: 'Registra alquileres, servicios, transporte o insumos para conocer tu utilidad real.', action: `<button class="btn btn-primary btn-sm" type="button" data-action="new-expense">${icon('plus', 15)} Registrar gasto</button>`, compact: true })}
            </div>
          </article>
        </div>
      </div>

      <div class="banner info mt-16">
        ${icon('info', 18)}
        <div><b>Cómo se calcula:</b> utilidad del mes = ganancia bruta de ventas confirmadas del mes − gastos del mes. Los abonos suman a “cobrado” y reducen “por cobrar”, pero no vuelven a sumar ingresos.</div>
      </div>`;
  }

  /* ------------------------------------------------------------------------
     Utilidades de formularios, reportes e impresión
     ------------------------------------------------------------------------ */
  function fmtRelative(value) {
    const d = toDate(value);
    if (!d) return '—';
    const now = new Date();
    const diff = now.getTime() - d.getTime();
    if (diff >= 0 && diff < 60000) return 'hace un momento';
    const min = Math.floor(diff / 60000);
    if (diff >= 0 && min < 60) return `hace ${min} min`;
    if (sameDay(d, now)) return `hoy, ${fmtTime(d)}`;
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    if (sameDay(d, y)) return `ayer, ${fmtTime(d)}`;
    return fmtDate(d, 'short');
  }

  function moneyInputValue(cents) {
    if (typeof cents !== 'number' || !Number.isFinite(cents)) return '';
    return (cents / 100).toFixed(2).replace('.', ',');
  }

  function setBtnBusy(btn, busy, busyLabel = 'Procesando…') {
    if (!btn) return;
    if (busy) {
      if (!btn.dataset.idleHtml) btn.dataset.idleHtml = btn.innerHTML;
      btn.disabled = true;
      btn.classList.add('is-busy');
      btn.innerHTML = `<span class="spinner"></span>${esc(busyLabel)}`;
    } else {
      btn.disabled = false;
      btn.classList.remove('is-busy');
      if (btn.dataset.idleHtml) {
        btn.innerHTML = btn.dataset.idleHtml;
        delete btn.dataset.idleHtml;
      }
    }
  }

  function setFormError(box, message) {
    if (!box) return;
    box.innerHTML = message ? `${icon('alertcircle', 17)}<span>${esc(message)}</span>` : '';
  }

  function makeIdempotent() {
    let last = null;
    return async function run(action, payload) {
      const serialized = JSON.stringify(payload);
      if (!last || last.action !== action || last.serialized !== serialized) {
        last = { requestId: uuid(), action, serialized };
      }
      const result = await api.operation(last.requestId, action, payload);
      last = null;
      return result;
    };
  }

  const REPORT_PERIODS = [
    { key: '7d', label: '7 días', days: 7 },
    { key: '30d', label: '30 días', days: 30 },
    { key: '90d', label: '90 días', days: 90 },
    { key: 'all', label: 'Todo', days: null },
  ];

  function reportRange(period) {
    const def = REPORT_PERIODS.find((p) => p.key === period) || REPORT_PERIODS[1];
    const now = new Date();
    if (def.days == null) return { from: null, to: now, def };
    const from = startOfDay(now);
    from.setDate(from.getDate() - (def.days - 1));
    return { from, to: now, def };
  }

  function addDays(date, n) {
    const d = new Date(date);
    d.setDate(d.getDate() + n);
    return d;
  }

  function buildReportBuckets(period, allConfirmed, from) {
    const now = new Date();
    const today = startOfDay(now);
    const buckets = [];
    if (period === '7d' || period === '30d') {
      const days = period === '7d' ? 7 : 30;
      for (let i = days - 1; i >= 0; i -= 1) {
        const start = addDays(today, -i);
        const end = addDays(start, 1);
        const isToday = i === 0;
        let label = '';
        if (period === '7d') label = start.toLocaleDateString('es-BO', { weekday: 'narrow' }).slice(0, 1).toUpperCase();
        else if (i === 0 || i === days - 1 || i % 6 === 1) label = `${start.getDate()}/${start.getMonth() + 1}`;
        buckets.push({
          start, end, label, isToday,
          title: start.toLocaleDateString('es-BO', { weekday: 'short', day: 'numeric', month: 'short' }),
        });
      }
      return buckets;
    }
    if (period === '90d') {
      const start0 = addDays(today, -12 * 7);
      for (let k = 0; k < 13; k += 1) {
        const start = addDays(start0, k * 7);
        const end = addDays(start, 7);
        const isToday = k === 12;
        const label = (k % 3 === 0 || k === 12) ? `${start.getDate()}/${start.getMonth() + 1}` : '';
        buckets.push({
          start, end, isToday, label,
          title: `Semana del ${fmtDate(start, 'day')} al ${fmtDate(addDays(end, -1), 'day')}`,
        });
      }
      return buckets;
    }
    // Periodo "Todo": se adapta al rango real de ventas.
    const dates = allConfirmed.map((s) => toDate(s.date)).filter(Boolean);
    if (!dates.length) return buckets;
    let earliest = new Date(Math.min(...dates.map((d) => d.getTime())));
    earliest = startOfDay(earliest);
    const spanDays = Math.max(1, Math.round((today - earliest) / 86400000) + 1);
    if (spanDays <= 14) {
      for (let i = 0; i < spanDays; i += 1) {
        const start = addDays(earliest, i);
        const end = addDays(start, 1);
        const show = spanDays <= 8 || i % 2 === 0 || i === spanDays - 1;
        buckets.push({
          start, end, isToday: sameDay(start, today), label: show ? `${start.getDate()}/${start.getMonth() + 1}` : '',
          title: fmtDate(start, 'day'),
        });
      }
      return buckets;
    }
    if (spanDays <= 120) {
      const totalWeeks = Math.ceil(spanDays / 7);
      const labelEvery = totalWeeks <= 8 ? 1 : 2;
      for (let k = 0; k < totalWeeks; k += 1) {
        const start = addDays(earliest, k * 7);
        const end = addDays(start, 7);
        const label = (k % labelEvery === 0 || k === totalWeeks - 1) ? `${start.getDate()}/${start.getMonth() + 1}` : '';
        buckets.push({
          start, end, isToday: today >= start && today < end, label,
          title: `Semana del ${fmtDate(start, 'day')} al ${fmtDate(addDays(end, -1), 'day')}`,
        });
      }
      return buckets;
    }
    const firstMonth = new Date(earliest.getFullYear(), earliest.getMonth(), 1);
    const lastMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const months = [];
    for (let d = new Date(firstMonth); d <= lastMonth; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) months.push(new Date(d));
    const labelEvery = Math.max(1, Math.ceil(months.length / 8));
    months.forEach((start, k) => {
      const end = new Date(start.getFullYear(), start.getMonth() + 1, 1);
      const label = (k % labelEvery === 0 || k === months.length - 1)
        ? start.toLocaleDateString('es-BO', { month: 'short' }).replace('.', '')
        : '';
      buckets.push({
        start, end, isToday: today >= start && today < end, label,
        title: start.toLocaleDateString('es-BO', { month: 'long', year: 'numeric' }),
      });
    });
    return buckets;
  }

  function rankRowHTML({ name, sub = '', value, valueSub = '', pct, tone = 'uva' }) {
    const width = Math.max(2, Math.min(100, Math.round(pct || 0)));
    return `
      <div class="rank-row">
        <div class="rank-top">
          <div class="rank-name">${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ''}</div>
          <div class="rank-value">${esc(value)}${valueSub ? `<small>${esc(valueSub)}</small>` : ''}</div>
        </div>
        <div class="rank-bar ${tone}"><i style="width:${width}%"></i></div>
      </div>`;
  }

  /* ------------------------------------------------------------------------
     Reportes
     ------------------------------------------------------------------------ */
  function pageReports() {
    if (!REPORT_PERIODS.some((p) => p.key === ui.reportsPeriod)) ui.reportsPeriod = '30d';
    const period = ui.reportsPeriod;
    const { from, def } = reportRange(period);
    const s = store.state;
    const global = scopeAllSales();
    const allConfirmed = (s.sales || []).filter((x) => x.status === 'Confirmada');
    const inRange = (dateValue) => {
      if (!from) return true;
      const d = toDate(dateValue);
      return !!d && d >= from;
    };
    const sales = allConfirmed.filter((x) => inRange(x.date));
    const revenue = sumBy(sales, (x) => x.total);
    const ticket = sales.length ? Math.round(revenue / sales.length) : 0;
    const hasProfit = hasProfitAccess();
    const grossProfit = hasProfit ? sumBy(sales, (x) => x.profit || 0) : 0;
    const totalCost = hasProfit ? sumBy(sales, (x) => (typeof x.cost === 'number' ? x.cost : 0)) : 0;
    const totalQty = sumBy(sales, (x) => sumBy(x.lines || [], (l) => l.qty || 0));
    const margin = revenue > 0 ? Math.round((grossProfit / revenue) * 100) : 0;
    const expensesInRange = canSeeExpenses() ? (s.expenses || []).filter((x) => inRange(x.date)) : [];
    const expenseTotal = sumBy(expensesInRange, (x) => x.amount);
    const periodText = from ? `Del ${fmtDate(from, 'full')} al ${fmtDate(new Date(), 'full')}` : 'Todo el historial disponible';

    // Serie para el gráfico
    const buckets = buildReportBuckets(period, allConfirmed, from);
    const series = buckets.map((b) => ({
      ...b,
      value: sumBy(sales.filter((x) => { const d = toDate(x.date); return d && d >= b.start && d < b.end; }), (x) => x.total),
    }));
    const maxValue = Math.max(1, ...series.map((x) => x.value));
    const seriesTotal = sumBy(series, (x) => x.value);
    const cols = Math.max(1, series.length);
    const barsHTML = series.map((b) => {
      const pct = b.value > 0 ? Math.max(4, Math.round((b.value / maxValue) * 100)) : 2;
      const cls = b.value <= 0 ? 'is-zero' : b.isToday ? 'is-accent' : '';
      return `<div class="chart-bar-slot" title="${esc(`${b.title}: ${fmtMoney(b.value)}`)}"><div class="chart-bar ${cls}" style="height:${pct}%"></div></div>`;
    }).join('');
    const axisHTML = series.map((b) => `<span>${esc(b.label)}</span>`).join('');
    const chartHTML = series.length
      ? `<div class="chart"><div class="chart-plot" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${barsHTML}${sales.length === 0 ? '<div class="chart-empty-note">Sin ventas confirmadas en este periodo.</div>' : ''}</div><div class="chart-axis" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${axisHTML}</div></div>`
      : emptyStateHTML({ iconName: 'chart', title: 'Aún no hay ventas confirmadas', text: 'Cuando registres tu primera venta podrás ver aquí la tendencia del negocio.', compact: true });

    // Top productos
    const productMap = new Map();
    for (const sale of sales) {
      for (const ln of sale.lines || []) {
        const key = ln.productId || ln.name;
        const cur = productMap.get(key) || { name: ln.name, qty: 0, revenue: 0, profit: 0, hasProfitLine: false };
        cur.qty += Number(ln.qty) || 0;
        cur.revenue += Number(ln.total) || 0;
        if (typeof ln.profit === 'number') { cur.profit += ln.profit; cur.hasProfitLine = true; }
        productMap.set(key, cur);
      }
    }
    const topProducts = Array.from(productMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 6);
    const topMax = Math.max(1, ...topProducts.map((p) => p.revenue));
    const tones = ['uva', 'mango', 'menta', 'fresa', 'cielo'];
    const topHTML = topProducts.length
      ? `<div class="rank-list">${topProducts.map((p, i) => rankRowHTML({
        name: p.name,
        sub: `${fmtInt(p.qty)} paq. vendidos`,
        value: fmtMoney(p.revenue),
        valueSub: hasProfit && p.hasProfitLine ? `Ganancia ${fmtMoney(p.profit)}` : '',
        pct: (p.revenue / topMax) * 100,
        tone: tones[i % tones.length],
      })).join('')}</div>`
      : emptyStateHTML({ iconName: 'box', title: 'Sin productos vendidos en el periodo', text: 'Las ventas confirmadas del periodo desglosan aquí qué productos se mueven más.', compact: true });

    // Métodos de pago
    const methodRows = ['Efectivo', 'Transferencia', 'Crédito'].map((m) => {
      const list = sales.filter((x) => x.method === m);
      return { name: m, count: list.length, total: sumBy(list, (x) => x.total) };
    }).filter((m) => m.count > 0).sort((a, b) => b.total - a.total);
    const methodMax = Math.max(1, ...methodRows.map((m) => m.total));
    const methodTone = { Efectivo: 'menta', Transferencia: 'cielo', Crédito: 'mango' };
    const methodsHTML = methodRows.length
      ? `<div class="rank-list">${methodRows.map((m) => rankRowHTML({
        name: m.name,
        sub: `${pluralize(m.count, 'venta', 'ventas')} · ${revenue > 0 ? Math.round((m.total / revenue) * 100) : 0}% del ingreso`,
        value: fmtMoney(m.total),
        pct: (m.total / methodMax) * 100,
        tone: methodTone[m.name] || 'uva',
      })).join('')}</div>`
      : emptyStateHTML({ iconName: 'card', title: 'Sin cobros en el periodo', text: 'Aquí verás cuánto entra por efectivo, transferencia y crédito.', compact: true });

    // Ranking por vendedor (solo si ve ventas de todo el equipo)
    const sellerMap = new Map();
    if (global) {
      for (const sale of sales) {
        const key = sale.userId || sale.user || 'Sin vendedor';
        const cur = sellerMap.get(key) || { name: sale.user || 'Sin vendedor', count: 0, total: 0 };
        cur.count += 1;
        cur.total += sale.total;
        sellerMap.set(key, cur);
      }
    }
    const sellers = Array.from(sellerMap.values()).sort((a, b) => b.total - a.total);
    const sellerMax = Math.max(1, ...sellers.map((x) => x.total));
    const sellersHTML = sellers.length
      ? `<div class="rank-list">${sellers.map((x, i) => rankRowHTML({
        name: x.name,
        sub: `${pluralize(x.count, 'venta confirmada', 'ventas confirmadas')} · ticket ${fmtMoney(Math.round(x.total / x.count))}`,
        value: fmtMoney(x.total),
        pct: (x.total / sellerMax) * 100,
        tone: tones[i % tones.length],
      })).join('')}</div>`
      : emptyStateHTML({ iconName: 'users', title: 'Sin actividad del equipo en el periodo', text: 'Cuando el equipo confirme ventas, verás aquí el ranking por vendedor.', compact: true });

    // Gastos por categoría
    const expenseMap = new Map();
    for (const x of expensesInRange) {
      const key = x.category || 'Otros';
      expenseMap.set(key, (expenseMap.get(key) || 0) + x.amount);
    }
    const expenseCats = Array.from(expenseMap.entries()).map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);
    const expenseMax = Math.max(1, ...expenseCats.map((x) => x.total));
    const expenseTone = ['fresa', 'mango', 'uva', 'menta', 'cielo'];
    const expensesHTML = expenseCats.length
      ? `<div class="rank-list">${expenseCats.map((x, i) => rankRowHTML({
        name: x.name,
        sub: `${expenseTotal > 0 ? Math.round((x.total / expenseTotal) * 100) : 0}% de los gastos`,
        value: fmtMoney(x.total),
        pct: (x.total / expenseMax) * 100,
        tone: expenseTone[i % expenseTone.length],
      })).join('')}</div>`
      : emptyStateHTML({ iconName: 'wallet', title: 'Sin gastos en el periodo', text: 'Los gastos registrados en Finanzas se agrupan aquí por categoría.', compact: true });

    const kpis = [
      { dark: true, icon: 'trendup', label: 'Ingresos por ventas', value: fmtMoney(revenue), sub: `${pluralize(sales.length, 'venta confirmada', 'ventas confirmadas')} · ${def.label.toLowerCase()}` },
      { icon: 'receipt', label: 'Ventas confirmadas', value: fmtInt(sales.length), sub: sales.length ? `${fmtInt(totalQty)} paquetes vendidos` : 'Sin ventas en el periodo' },
      { icon: 'chart', label: 'Ticket promedio', value: fmtMoney(ticket), sub: sales.length ? `Ingreso medio por venta` : '—' },
    ];
    if (hasProfit) {
      kpis.push({ icon: 'wallet', label: 'Ganancia bruta', value: fmtMoney(grossProfit), sub: revenue > 0 ? `Margen ${margin}% · costo ${fmtMoney(totalCost)}` : 'Sin ventas en el periodo' });
    } else {
      kpis.push({ icon: 'box', label: 'Paquetes vendidos', value: fmtInt(totalQty), sub: productMap.size ? `${pluralize(productMap.size, 'producto distinto', 'productos distintos')}` : 'Sin ventas en el periodo' });
    }

    const gridPanels = [];
    if (global) {
      gridPanels.push(`
        <article class="panel report-panel">
          <div class="report-panel-head">
            <div><h2 class="report-panel-title">Ranking de vendedores</h2><p class="report-panel-sub">Ventas confirmadas por miembro del equipo.</p></div>
          </div>
          ${sellersHTML}
        </article>`);
    }
    if (canSeeExpenses()) {
      gridPanels.push(`
        <article class="panel report-panel">
          <div class="report-panel-head">
            <div><h2 class="report-panel-title">Gastos por categoría</h2><p class="report-panel-sub">${expenseTotal > 0 ? `Total ${fmtMoney(expenseTotal)} en el periodo` : 'Sin gastos en el periodo.'}${hasProfit && expenseTotal > 0 ? ` · Utilidad neta ${fmtMoney(grossProfit - expenseTotal)}` : ''}</p></div>
          </div>
          ${expensesHTML}
        </article>`);
    }

    return `
      ${pageHeadHTML({
        title: 'Reportes',
        subtitle: 'Estadísticas en tiempo real de ventas, productos, métodos de pago y equipo. Cambia el periodo para mirar el negocio desde otro ángulo.',
      })}
      <div class="report-toolbar">
        <div class="tabs" role="tablist" aria-label="Periodo del reporte">
          ${REPORT_PERIODS.map((p) => `<button class="tab${p.key === period ? ' active' : ''}" type="button" role="tab" aria-selected="${p.key === period}" data-action="report-period" data-period="${p.key}">${esc(p.label)}</button>`).join('')}
        </div>
        <span class="report-scope">${icon(global ? 'users' : 'lock', 15)} ${global ? 'Ventas de todo el equipo' : 'Solo tus ventas'} · ${esc(periodText)}</span>
      </div>
      ${!global ? `<div class="banner info no-access-banner">${icon('info', 18)}<div><b>Reporte personal.</b> Tu perfil no incluye “Ventas de todo el equipo”, así que estas cifras se calculan solo con las ventas que tú registraste.</div></div>` : ''}
      <div class="report-kpis">
        ${kpis.map((k) => `
          <article class="fin-kpi${k.dark ? ' is-dark' : ''}">
            <div class="fin-kpi-top"><span class="fin-kpi-icon">${icon(k.icon, 15)}</span><span class="fin-kpi-label">${esc(k.label)}</span></div>
            <div class="fin-kpi-value">${esc(k.value)}</div>
            <div class="fin-kpi-sub">${esc(k.sub)}</div>
          </article>`).join('')}
      </div>
      <section class="panel report-panel" aria-label="Tendencia de ventas">
        <div class="report-panel-head">
          <div><h2 class="report-panel-title">Tendencia de ventas confirmadas</h2><p class="report-panel-sub">${period === '7d' ? 'Últimos 7 días' : period === '30d' ? 'Últimos 30 días' : period === '90d' ? 'Últimas 13 semanas' : 'Evolución histórica'} · ${fmtMoney(seriesTotal)} en el periodo</p></div>
          <span class="badge neutral no-dot">${esc(def.label)}</span>
        </div>
        ${chartHTML}
      </section>
      <div class="report-grid">
        <article class="panel report-panel">
          <div class="report-panel-head">
            <div><h2 class="report-panel-title">Productos más vendidos</h2><p class="report-panel-sub">Ordenados por ingreso generado en el periodo.</p></div>
          </div>
          ${topHTML}
        </article>
        <article class="panel report-panel">
          <div class="report-panel-head">
            <div><h2 class="report-panel-title">Métodos de pago</h2><p class="report-panel-sub">Cómo te están pagando los clientes.</p></div>
          </div>
          ${methodsHTML}
        </article>
        ${gridPanels.join('')}
      </div>
      <div class="dash-foot-note">
        <span>Los importes de crédito cuentan como ingreso al confirmarse la venta; los abonos posteriores se reflejan en Finanzas.</span>
        <span class="sync-inline">${icon('refresh', 13)} Se recalcula con cada actualización de datos.</span>
      </div>`;
  }

  function afterReports() { /* Filtros por delegación en #view */ }

  /* ------------------------------------------------------------------------
     Usuarios
     ------------------------------------------------------------------------ */
  function userPermChipsHTML(u) {
    const perms = Array.isArray(u.permissions) ? u.permissions : [];
    if (u.role === 'admin') return '<span class="perm-chip" style="background:var(--ink);color:#fff;border-color:transparent">Acceso total</span>';
    if (!perms.length) return '<span class="perm-chips empty">Sin permisos asignados</span>';
    const shown = perms.slice(0, 7).map((k) => `<span class="perm-chip">${esc(PERM_BY_KEY[k]?.label || k)}</span>`).join('');
    return shown + (perms.length > 7 ? `<span class="perm-chip more">+${perms.length - 7} más</span>` : '');
  }

  function userCardHTML(u) {
    const isMe = u.id === store.state.currentUser;
    const perms = Array.isArray(u.permissions) ? u.permissions : [];
    return `
      <article class="user-card${u.active ? '' : ' is-inactive'}">
        <div class="user-card-head">
          <span class="avatar${u.role === 'admin' ? '' : ' ' + avatarTone(u.name)}">${esc(initials(u.name))}</span>
          <div class="user-card-id">
            <div class="user-card-name">${esc(u.name)}${isMe ? ' <span class="badge outline no-dot" style="vertical-align:middle">Tú</span>' : ''}</div>
            <div class="user-card-role">
              <span class="badge ${u.role === 'admin' ? 'ink' : 'uva'}">${esc(roleLabel(u))}</span>
              ${u.role === 'admin' ? '' : badge(u.active ? 'Activo' : 'Inactivo', u.active ? 'ok' : 'danger')}
            </div>
          </div>
        </div>
        <div class="user-card-body">
          <div class="user-card-label">${u.role === 'admin' ? 'Permisos de administrador' : `Permisos (${perms.length} de ${PERMISSIONS.length})`}</div>
          <div class="perm-chips">${userPermChipsHTML(u)}</div>
        </div>
        <div class="user-card-foot">
          ${u.role === 'seller'
            ? `<button class="btn btn-secondary btn-sm" type="button" data-action="edit-user" data-id="${esc(u.id)}">${icon('sliders', 15)} Editar permisos</button>`
            : `<span class="readonly-note">${icon('lock', 14)} Solo lectura</span>`}
        </div>
      </article>`;
  }

  function pageUsers() {
    const users = (store.state.users || []).slice().sort((a, b) => Number(b.role === 'admin') - Number(a.role === 'admin') || a.name.localeCompare(b.name, 'es'));
    const admins = users.filter((u) => u.role === 'admin');
    const sellers = users.filter((u) => u.role === 'seller');
    const activeSellers = sellers.filter((u) => u.active).length;
    const adminCards = admins.map(userCardHTML).join('');
    const sellerCards = sellers.map(userCardHTML).join('');
    return `
      ${pageHeadHTML({
        title: 'Usuarios',
        subtitle: 'Perfiles vinculados a LaYayo. Aquí ajustas el nombre, el estado y los permisos de los vendedores; las cuentas de acceso se crean en Supabase Auth.',
      })}
      <div class="quick-stats">
        <span class="quick-stat"><b>${fmtInt(users.length)}</b> perfiles</span>
        <span class="quick-stat"><b>${fmtInt(admins.length)}</b> ${admins.length === 1 ? 'administrador' : 'administradores'}</span>
        <span class="quick-stat"><b>${fmtInt(activeSellers)}</b> ${activeSellers === 1 ? 'vendedor activo' : 'vendedores activos'}</span>
      </div>
      <div class="banner uva no-access-banner">
        ${icon('shield', 18)}
        <div><b>Cómo se crean las cuentas:</b> el alta y la contraseña se gestionan en Supabase Auth (Authentication › Users). Luego el perfil se vincula con el SQL Editor usando <b>02_vincular_usuarios.sql</b>. Esta pantalla nunca crea cuentas, no ve correos ni contraseñas, y no modifica administradores.</div>
      </div>
      <section aria-label="Administradores" class="mt-8">
        <div class="section-head">
          <div><h2>Administración</h2><p>Acceso total al mostrador. El rol se define al vincular la cuenta.</p></div>
        </div>
        <div class="user-grid">${adminCards || emptyStateHTML({ iconName: 'shield', title: 'Sin administradores visibles', compact: true })}</div>
      </section>
      <section aria-label="Vendedores" class="mt-20">
        <div class="section-head">
          <div><h2>Ventas</h2><p>Perfiles de vendedor. Ajusta sus permisos según lo que necesita cada persona.</p></div>
        </div>
        ${sellerCards
          ? `<div class="user-grid">${sellerCards}</div>`
          : `<div class="panel">${emptyStateHTML({ iconName: 'users', title: 'Aún no hay vendedores vinculados', text: 'Crea la cuenta en Supabase Auth y vincúlala con 02_vincular_usuarios.sql. Al volver a iniciar sesión, el perfil aparecerá aquí.' })}</div>`}
      </section>`;
  }

  function openUserModal(userId) {
    if (!isAdmin()) { toast('Solo un administrador puede editar perfiles.', 'error'); return; }
    const user = (store.state.users || []).find((u) => u.id === userId);
    if (!user) { toast('El perfil ya no está disponible. Actualiza los datos.', 'error'); return; }
    if (user.role !== 'seller') { toast('Los perfiles de administrador no se editan desde esta pantalla.', 'info'); return; }
    const current = Array.isArray(user.permissions) ? user.permissions : [];
    const run = makeIdempotent();

    const groupsHTML = PERM_GROUPS.map((g) => {
      const perms = PERMISSIONS.filter((p) => p.group === g.name);
      return `
        <div class="perm-group">
          <div class="perm-group-title"><span class="tile ${g.tile}">${icon(g.icon, 13)}</span>${esc(g.name)}</div>
          ${perms.map((p) => `
            <label class="check-row">
              <input type="checkbox" name="perm" value="${p.key}" id="perm-${p.key}"${current.includes(p.key) ? ' checked' : ''}>
              <span><b>${esc(p.label)}</b><small>${esc(p.desc)}</small></span>
            </label>`).join('')}
        </div>`;
    }).join('');

    openDialog({
      size: 'wide',
      title: 'Editar permisos',
      subtitle: `${esc(user.name)} · ${esc(roleLabel(user))}`,
      body: `
        <form id="user-form" novalidate>
          <div class="form-stack">
            <div class="field">
              <label for="user-name">Nombre visible</label>
              <input class="input" id="user-name" name="name" type="text" maxlength="120" autocomplete="off" value="${esc(user.name)}" required>
              <span class="help">Aparece en documentos, auditoría y reportes.</span>
            </div>
            <label class="check-row">
              <input type="checkbox" id="user-active"${user.active ? ' checked' : ''}>
              <span><b>Perfil activo</b><small>Si se desactiva, la persona no podrá usar LaYayo aunque su cuenta de Supabase siga existiendo. El servidor lo valida en cada operación.</small></span>
            </label>
            <div>
              <div class="modal-section-title">Permisos del vendedor</div>
              <div class="perm-groups" id="perm-groups">${groupsHTML}</div>
              <div class="perm-note-list">
                <div class="perm-note-item">${icon('info', 15)}<span>El rol es fijo: un vendedor nunca se convierte en administrador desde aquí.</span></div>
                <div class="perm-note-item">${icon('lock', 15)}<span>Para ocultar costos y ganancias, desactiva <b>ambos</b> permisos: con solo uno, el otro puede revelarlos por cálculo.</span></div>
                <div class="perm-note-item">${icon('info', 15)}<span>Los cambios se aplican de inmediato: si la persona está conectada, su próxima operación ya usará los permisos nuevos.</span></div>
              </div>
            </div>
            <div class="form-error" id="user-form-error" role="alert"></div>
          </div>
        </form>`,
      footer: `
        <button type="button" class="btn btn-secondary" data-role="cancel">Cancelar</button>
        <button type="submit" form="user-form" class="btn btn-primary" id="user-save">Guardar permisos</button>`,
      onMount(dlg, close) {
        const form = $('#user-form', dlg);
        const nameInput = $('#user-name', dlg);
        const activeInput = $('#user-active', dlg);
        const errorBox = $('#user-form-error', dlg);
        const saveBtn = $('#user-save', dlg);
        const cancelBtn = $('[data-role="cancel"]', dlg);
        cancelBtn.addEventListener('click', () => { if (!dlg.classList.contains('is-busy')) close(); });
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (dlg.classList.contains('is-busy')) return;
          const name = nameInput.value.trim();
          if (!name) {
            setFormError(errorBox, 'Escribe el nombre visible del vendedor.');
            nameInput.focus();
            return;
          }
          const permissions = $$('input[name="perm"]:checked', dlg).map((el) => el.value);
          const payload = { id: user.id, name, permissions, active: activeInput.checked };
          setFormError(errorBox, '');
          dlg.classList.add('is-busy');
          setBtnBusy(saveBtn, true, 'Guardando…');
          try {
            await run('saveUser', payload);
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            await afterWrite({ closeEl: dlg, message: `Permisos de ${name} actualizados.` });
          } catch (err) {
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            setFormError(errorBox, friendlyError(err));
          }
        });
      },
    });
  }

  /* ------------------------------------------------------------------------
     Auditoría
     ------------------------------------------------------------------------ */
  const AUDIT_META = {
    'Venta confirmada': { icon: 'receipt', tile: 'menta' },
    'Venta anulada': { icon: 'undo', tile: 'fresa' },
    'Proforma creada': { icon: 'file', tile: 'fresa' },
    'Pedido creado': { icon: 'clipboard', tile: 'mango' },
    'Documento anulado': { icon: 'undo', tile: 'uva' },
    'Compra registrada': { icon: 'bag', tile: 'cielo' },
    'Ajuste de inventario': { icon: 'sliders', tile: 'mango' },
    'Producto guardado': { icon: 'box', tile: 'uva' },
    'Cliente guardado': { icon: 'users', tile: 'uva' },
    'Gasto registrado': { icon: 'wallet', tile: 'fresa' },
    'Abono registrado': { icon: 'banknote', tile: 'menta' },
    'Permisos actualizados': { icon: 'shield', tile: 'uva' },
  };

  function filteredAudit() {
    const q = normalizeText(ui.auditSearch);
    return (store.state.audit || [])
      .filter((a) => !q || normalizeText([a.action, a.detail, a.user].join(' ')).includes(q))
      .slice()
      .sort((a, b) => new Date(b.date) - new Date(a.date));
  }

  function auditListHTML() {
    const all = store.state.audit || [];
    const rows = filteredAudit();
    if (!all.length) {
      return emptyStateHTML({
        iconName: 'history',
        title: 'Todavía no hay acciones registradas',
        text: 'Cada venta, compra, ajuste o cambio de permisos queda firmado con su usuario y fecha. Aparecerán aquí en cuanto ocurran.',
      });
    }
    if (!rows.length) {
      return emptyStateHTML({
        iconName: 'search',
        title: 'Sin acciones que coincidan con la búsqueda',
        text: 'Prueba con otro nombre de usuario, acción o número de documento.',
        action: `<button class="btn btn-secondary btn-sm" type="button" data-action="clear-audit-search">${icon('refresh', 15)} Limpiar búsqueda</button>`,
      });
    }
    return `
      <div class="audit-list">
        ${rows.map((a) => {
          const meta = AUDIT_META[a.action] || { icon: 'history', tile: 'ink' };
          return `
            <div class="audit-item">
              <span class="tile ${meta.tile} sm">${icon(meta.icon, 15)}</span>
              <div class="audit-main">
                <div class="audit-action">${esc(a.action)}</div>
                <div class="audit-detail">${esc(a.detail || '—')}</div>
              </div>
              <div class="audit-meta"><b>${esc(a.user || 'Sistema')}</b>${esc(fmtDate(a.date, 'short'))} · ${esc(fmtTime(a.date))}</div>
            </div>`;
        }).join('')}
      </div>
      <div class="table-foot-note">Mostrando ${fmtInt(rows.length)} de ${fmtInt(all.length)} ${all.length === 1 ? 'registro' : 'registros'}.</div>`;
  }

  function pageAudit() {
    const all = store.state.audit || [];
    const today = all.filter((a) => sameDay(a.date, new Date())).length;
    return `
      ${pageHeadHTML({
        title: 'Auditoría',
        subtitle: 'Historial firmado de lo que pasa en el mostrador: quién hizo qué y cuándo. Útil para cuadrar inventario, cobros y permisos.',
      })}
      <div class="quick-stats">
        <span class="quick-stat"><b>${fmtInt(all.length)}</b> acciones registradas</span>
        <span class="quick-stat"><b>${fmtInt(today)}</b> hoy</span>
        <span class="quick-stat"><span class="readonly-note">${icon('lock', 14)} Solo se muestran las acciones visibles para tu perfil</span></span>
      </div>
      <div class="toolbar">
        <div class="toolbar-left"><span class="readonly-note">${icon('history', 14)} El registro más reciente aparece primero.</span></div>
        <div class="toolbar-right">${searchBoxHTML('audit-search', 'Buscar usuario, acción o detalle…', ui.auditSearch || '')}</div>
      </div>
      <section class="panel" aria-label="Registro de auditoría">
        <div id="audit-host">${auditListHTML()}</div>
      </section>`;
  }

  function afterAudit() {
    bindSearchInput($('#audit-search'), (value) => {
      ui.auditSearch = value;
      const host = $('#audit-host');
      if (host) host.innerHTML = auditListHTML();
    });
  }

  /* ------------------------------------------------------------------------
     Formularios simples: cliente y gasto
     ------------------------------------------------------------------------ */
  function openCustomerModal(customerId = null, opts = {}) {
    const editing = !!customerId;
    const customer = editing ? (store.state.customers || []).find((c) => c.id === customerId) : null;
    if (editing && !customer) { toast('El cliente ya no está disponible. Actualiza los datos.', 'error'); return; }
    if (!can('customers')) { toast('Tu perfil no tiene permiso para gestionar clientes.', 'error'); return; }
    const run = makeIdempotent();

    openDialog({
      title: editing ? 'Editar cliente' : 'Nuevo cliente',
      subtitle: editing ? 'Actualiza los datos de contacto del cliente.' : 'Guárdalo una vez y reutilízalo en proformas, pedidos y ventas.',
      body: `
        <form id="customer-form" novalidate>
          <div class="form-stack">
            <div class="form-grid">
              <div class="field span-2">
                <label for="customer-name">Nombre o razón social</label>
                <input class="input" id="customer-name" name="name" type="text" maxlength="120" autocomplete="off" placeholder="Ej. Cafetería Central" value="${esc(customer?.name || '')}" required>
              </div>
              <div class="field">
                <label for="customer-phone">Teléfono / WhatsApp</label>
                <input class="input" id="customer-phone" name="phone" type="tel" inputmode="tel" maxlength="40" autocomplete="off" placeholder="Ej. 71234567" value="${esc(customer?.phone || '')}">
                <span class="help">Si tiene 8 dígitos, WhatsApp agrega el código 591 de Bolivia.</span>
              </div>
              <div class="field">
                <label for="customer-nit">NIT / CI</label>
                <input class="input" id="customer-nit" name="nit" type="text" maxlength="40" autocomplete="off" placeholder="Opcional" value="${esc(customer?.nit || '')}">
              </div>
              <div class="field span-2">
                <label for="customer-address">Dirección</label>
                <input class="input" id="customer-address" name="address" type="text" maxlength="200" autocomplete="off" placeholder="Opcional: zona, calle, número" value="${esc(customer?.address || '')}">
              </div>
            </div>
            ${customer?.isGeneral ? `<div class="form-note">${icon('info', 16)}<div>Este es el <b>cliente general</b> que se usa por defecto en ventas rápidas. Puedes ajustar su nombre y datos, pero se mantiene como cliente general.</div></div>` : ''}
            <div class="form-error" id="customer-form-error" role="alert"></div>
          </div>
        </form>`,
      footer: `
        <button type="button" class="btn btn-secondary" data-role="cancel">Cancelar</button>
        <button type="submit" form="customer-form" class="btn btn-primary" id="customer-save">${editing ? 'Guardar cambios' : 'Crear cliente'}</button>`,
      onMount(dlg, close) {
        const form = $('#customer-form', dlg);
        const nameInput = $('#customer-name', dlg);
        const errorBox = $('#customer-form-error', dlg);
        const saveBtn = $('#customer-save', dlg);
        $('[data-role="cancel"]', dlg).addEventListener('click', () => { if (!dlg.classList.contains('is-busy')) close(); });
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (dlg.classList.contains('is-busy')) return;
          const name = nameInput.value.trim();
          if (!name) {
            setFormError(errorBox, 'Escribe el nombre del cliente.');
            nameInput.focus();
            return;
          }
          const payload = {
            name,
            phone: $('#customer-phone', dlg).value.trim(),
            nit: $('#customer-nit', dlg).value.trim(),
            address: $('#customer-address', dlg).value.trim(),
          };
          if (editing) payload.id = customer.id;
          setFormError(errorBox, '');
          dlg.classList.add('is-busy');
          setBtnBusy(saveBtn, true, 'Guardando…');
          try {
            const res = await run('saveCustomer', payload);
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            const synced = await afterWrite({ closeEl: dlg, message: editing ? 'Cliente actualizado.' : `Cliente “${name}” creado.` });
            if (synced && typeof opts.onSaved === 'function') opts.onSaved(res?.id || customer?.id || '', payload);
          } catch (err) {
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            setFormError(errorBox, friendlyError(err));
          }
        });
      },
    });
  }

  const EXPENSE_CATEGORIES = ['Operación', 'Insumos y empaques', 'Alquiler', 'Servicios', 'Transporte', 'Marketing', 'Impuestos', 'Otros'];

  function openExpenseModal() {
    if (!can('finance')) { toast('Tu perfil no tiene permiso para registrar gastos.', 'error'); return; }
    const run = makeIdempotent();
    openDialog({
      title: 'Registrar gasto',
      subtitle: 'Anota cada salida de dinero para conocer la utilidad real del negocio.',
      body: `
        <form id="expense-form" novalidate>
          <div class="form-stack">
            <div class="form-grid">
              <div class="field span-2">
                <label for="expense-description">Concepto</label>
                <input class="input" id="expense-description" name="description" type="text" maxlength="200" autocomplete="off" placeholder="Ej. Alquiler del local, transporte de insumos…" required>
              </div>
              <div class="field">
                <label for="expense-amount">Importe</label>
                <div class="input-affix">
                  <span class="affix">Bs</span>
                  <input class="input" id="expense-amount" name="amount" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" required>
                </div>
              </div>
              <div class="field">
                <label for="expense-category">Categoría</label>
                <select class="select" id="expense-category" name="category">
                  ${EXPENSE_CATEGORIES.map((c) => `<option value="${esc(c)}"${c === 'Operación' ? ' selected' : ''}>${esc(c)}</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="form-note">${icon('info', 16)}<div>Los gastos se restan de la ganancia bruta para calcular la <b>utilidad</b> en Inicio, Finanzas y Reportes. Quedan registrados con tu nombre y la fecha.</div></div>
            <div class="form-error" id="expense-form-error" role="alert"></div>
          </div>
        </form>`,
      footer: `
        <button type="button" class="btn btn-secondary" data-role="cancel">Cancelar</button>
        <button type="submit" form="expense-form" class="btn btn-primary" id="expense-save">Registrar gasto</button>`,
      onMount(dlg, close) {
        const form = $('#expense-form', dlg);
        const descInput = $('#expense-description', dlg);
        const amountInput = $('#expense-amount', dlg);
        const errorBox = $('#expense-form-error', dlg);
        const saveBtn = $('#expense-save', dlg);
        $('[data-role="cancel"]', dlg).addEventListener('click', () => { if (!dlg.classList.contains('is-busy')) close(); });
        descInput.focus();
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (dlg.classList.contains('is-busy')) return;
          const description = descInput.value.trim();
          if (!description) {
            setFormError(errorBox, 'Escribe el concepto del gasto.');
            descInput.focus();
            return;
          }
          const amountStr = normalizeMoneyString(amountInput.value);
          const amountCents = parseMoneyCents(amountInput.value);
          if (amountStr === null || amountCents === null || amountCents <= 0) {
            setFormError(errorBox, 'Escribe un importe válido mayor a cero (ej. 120,50).');
            amountInput.focus();
            return;
          }
          const payload = { description, amount: amountStr, category: $('#expense-category', dlg).value };
          setFormError(errorBox, '');
          dlg.classList.add('is-busy');
          setBtnBusy(saveBtn, true, 'Registrando…');
          try {
            await run('expense', payload);
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            await afterWrite({ closeEl: dlg, message: `Gasto de ${fmtMoney(amountCents)} registrado.` });
          } catch (err) {
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            setFormError(errorBox, friendlyError(err));
          }
        });
      },
    });
  }

  /* ------------------------------------------------------------------------
     Documentos: detalle, impresión, WhatsApp, anulación, conversión y abonos
     ------------------------------------------------------------------------ */
  function docWhatsAppMessage(kind, doc) {
    const meta = KIND[kind];
    const lines = [];
    lines.push('*LaYayo Pops Industries*');
    lines.push(`${meta.label} *${doc.number}* · ${docStatusLabel(doc.status)}`);
    lines.push(`Cliente: ${doc.customer}`);
    lines.push(`Fecha: ${fmtDateTime(doc.date)}`);
    lines.push('');
    for (const ln of doc.lines || []) {
      lines.push(`• ${ln.qty} × ${ln.name} (${ln.units} u/paq) — ${fmtMoney(ln.total)}`);
    }
    lines.push('');
    lines.push(`*Total: ${fmtMoney(doc.total)}*`);
    if (kind === 'sales') {
      if (doc.method) lines.push(`Método de pago: ${doc.method}`);
      const paid = Number(doc.paid) || 0;
      const balance = Math.max(0, doc.total - paid);
      if (doc.status === 'Confirmada' && doc.method === 'Crédito') {
        lines.push(`Pagado: ${fmtMoney(paid)}`);
        if (balance > 0) lines.push(`Saldo pendiente: ${fmtMoney(balance)}`);
      }
    }
    if (kind === 'quotes') lines.push('Cotización sujeta a disponibilidad de stock.');
    if (doc.notes) {
      lines.push('');
      lines.push(`Notas: ${doc.notes}`);
    }
    lines.push('');
    lines.push('¡Gracias por tu preferencia!');
    return lines.join('\n');
  }

  function openWhatsAppDoc(kind, id) {
    const doc = getDoc(kind, id);
    if (!doc) { toast('El documento ya no está disponible.', 'error'); return; }
    const customer = (store.state.customers || []).find((c) => c.id === doc.customerId) || null;
    const digits = customer && customer.phone ? cleanPhoneDigits(customer.phone) : '';
    const text = encodeURIComponent(docWhatsAppMessage(kind, doc));
    const url = digits ? `https://wa.me/${digits}?text=${text}` : `https://wa.me/?text=${text}`;
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (!digits) toast('El cliente no tiene teléfono guardado: WhatsApp abrirá para que elijas el contacto.', 'info');
  }

  function buildPrintHTML(kind, doc) {
    const meta = KIND[kind];
    const isSale = kind === 'sales';
    const paid = Number(doc.paid) || 0;
    const balance = Math.max(0, doc.total - paid);
    const rows = (doc.lines || []).map((ln) => `
      <tr>
        <td>
          <div class="print-line-name">${esc(ln.name)}</div>
          <div class="print-line-sub">Presentación: ${fmtInt(ln.units)} u / paquete</div>
        </td>
        <td class="num">${fmtInt(ln.qty)}</td>
        <td class="num">${fmtMoney(ln.price)}</td>
        <td class="num">${fmtMoney(ln.total)}</td>
      </tr>`).join('');
    const metaItems = [
      ['Cliente', doc.customer || '—'],
      ['Atendido por', doc.user || '—'],
      ['Fecha', fmtDateTime(doc.date)],
    ];
    if (doc.sourceId) {
      const src = findDocById(doc.sourceId);
      metaItems.push(['Documento origen', src ? `${KIND[src.kind].label} ${src.doc.number}` : 'Documento anterior']);
    }
    if (doc.convertedTo) metaItems.push(['Convertido en', doc.convertedTo]);
    if (isSale && doc.method) metaItems.push(['Método de pago', doc.method]);

    const totals = [];
    if (isSale && doc.method === 'Crédito' && doc.status === 'Confirmada') {
      totals.push(`<div class="print-total-row"><span>Pagado</span><b>${fmtMoney(paid)}</b></div>`);
      totals.push(`<div class="print-total-row"><span>Saldo pendiente</span><b>${fmtMoney(balance)}</b></div>`);
    }
    totals.push(`<div class="print-total-row grand"><span>Total</span><b>${fmtMoney(doc.total)}</b></div>`);

    return `
      <div class="print-sheet">
        <div class="print-head">
          <div class="print-brand">
            <div class="print-brand-mark">${brandMarkSVG()}</div>
            <div>
              <div class="print-brand-name">LaYayo</div>
              <div class="print-brand-sub">Pops Industries · Mostrador digital</div>
            </div>
          </div>
          <div class="print-doc">
            <div class="print-doc-kind">${esc(meta.label)}</div>
            <div class="print-doc-number">${esc(doc.number)}</div>
            <span class="print-doc-status">${esc(docStatusLabel(doc.status))}</span>
          </div>
        </div>
        <div class="print-meta">
          ${metaItems.map(([label, value]) => `<div><div class="print-meta-label">${esc(label)}</div><div class="print-meta-value">${esc(value)}</div></div>`).join('')}
        </div>
        <table class="print-table">
          <thead><tr><th>Producto</th><th class="num">Cant.</th><th class="num">P. unit.</th><th class="num">Importe</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="print-bottom">
          <div class="print-notes">
            <div class="print-notes-label">Notas</div>
            <div class="print-notes-text">${doc.notes ? esc(doc.notes) : 'Sin notas adicionales.'}</div>
          </div>
          <div class="print-totals">${totals.join('')}</div>
        </div>
        <div class="print-foot">
          <span>LaYayo Pops Industries · ${esc(meta.label)} ${esc(doc.number)}<br>Documento interno de control; no constituye factura fiscal.</span>
          <span>Generado el ${esc(fmtDate(new Date(), 'full'))} a las ${esc(fmtTime(new Date()))}</span>
        </div>
        <div class="print-color-bar"></div>
      </div>`;
  }

  function printDoc(kind, id) {
    const doc = getDoc(kind, id);
    if (!doc) { toast('El documento ya no está disponible.', 'error'); return; }
    const root = $('#print-root');
    if (!root) return;
    root.innerHTML = buildPrintHTML(kind, doc);
    try {
      window.print();
    } catch (_) {
      toast('No se pudo abrir el diálogo de impresión en este navegador.', 'error');
    }
  }

  function openDocDetail(kind, id) {
    const meta = KIND[kind];
    const doc = getDoc(kind, id);
    if (!meta || !doc) { toast('El documento ya no está disponible. Actualiza los datos.', 'error'); return; }

    const isSale = kind === 'sales';
    const isPending = doc.status === 'Pendiente';
    const isCanceled = doc.status === 'Anulada';
    const paid = Number(doc.paid) || 0;
    const balance = Math.max(0, doc.total - paid);
    const source = doc.sourceId ? findDocById(doc.sourceId) : null;
    const converted = doc.convertedTo ? findDocByNumber(doc.convertedTo) : null;
    const payments = isSale ? salesFor(doc.id).slice().sort((a, b) => new Date(b.date) - new Date(a.date)) : [];
    const showSaleNumbers = isSale && doc.status === 'Confirmada';
    const showCost = showSaleNumbers && hasCostAccess();
    const showProfit = showSaleNumbers && hasProfitAccess();

    const canConfirmSale = isPending && can('sales') && can(meta.perm);
    const canConvertToOrder = kind === 'quotes' && isPending && can('quotes') && can('orders');
    const canCancelDoc = !isSale && isPending && can(meta.perm);
    const canCancelSale = isSale && doc.status === 'Confirmada' && can('cancelSales');
    const canCollect = isSale && doc.status === 'Confirmada' && doc.method === 'Crédito' && balance > 0 && can('finance');

    const metaItems = [
      ['Cliente', doc.customer || '—'],
      ['Vendedor', doc.user || '—'],
      ['Fecha', fmtDateTime(doc.date)],
    ];
    if (isSale) metaItems.push(['Método de pago', doc.method || '—']);
    if (isSale && doc.method === 'Crédito' && doc.status === 'Confirmada') {
      metaItems.push(['Pagado', fmtMoney(paid)]);
      metaItems.push(['Saldo pendiente', balance > 0 ? fmtMoney(balance) : 'Cobrado por completo']);
    }
    if (doc.sourceId) metaItems.push(['Documento origen', source ? `${KIND[source.kind].label} ${source.doc.number}` : 'Documento anterior']);
    if (doc.convertedTo) metaItems.push(['Convertida en', doc.convertedTo]);

    const lineRows = (doc.lines || []).map((ln) => `
      <tr>
        <td>
          <div class="doc-line-name">${esc(ln.name)}</div>
          <div class="doc-line-sub">${fmtInt(ln.units)} u / paquete${showProfit && typeof ln.profit === 'number' ? ` · ganancia ${fmtMoney(ln.profit)}` : ''}</div>
        </td>
        <td class="num">${fmtInt(ln.qty)}</td>
        <td class="num">${fmtMoney(ln.price)}</td>
        ${showCost ? `<td class="num">${fmtMoney(ln.cost)}</td>` : ''}
        <td class="num"><b>${fmtMoney(ln.total)}</b></td>
      </tr>`).join('');

    const headCells = `<tr><th>Producto</th><th class="num">Cant.</th><th class="num">P. unit.</th>${showCost ? '<th class="num">Costo</th>' : ''}<th class="num">Importe</th></tr>`;

    const totalRows = [];
    if (showCost) totalRows.push(`<div class="doc-total-row"><span>Costo total</span><b>${fmtMoney(doc.cost)}</b></div>`);
    if (showProfit) totalRows.push(`<div class="doc-total-row profit"><span>Ganancia bruta</span><b>${fmtMoney(doc.profit)}</b></div>`);
    if (isSale && doc.status === 'Confirmada' && doc.method === 'Crédito') {
      totalRows.push(`<div class="doc-total-row"><span>Pagado</span><b>${fmtMoney(paid)}</b></div>`);
      totalRows.push(`<div class="doc-total-row"><span>${balance > 0 ? 'Saldo pendiente' : 'Estado de cobro'}</span><b>${balance > 0 ? fmtMoney(balance) : 'Cobrado'}</b></div>`);
    }
    totalRows.push(`<div class="doc-total-row grand"><span>Total</span><b>${fmtMoney(doc.total)}</b></div>`);

    const methodBadge = isSale && doc.method
      ? `<span class="badge ${doc.method === 'Efectivo' ? 'ok' : doc.method === 'Transferencia' ? 'info' : 'warn'} no-dot">${esc(doc.method)}</span>`
      : '';

    const banners = [];
    if (isCanceled) {
      banners.push(`<div class="banner danger doc-inline-note">${icon('alerttriangle', 18)}<div><b>${isSale ? 'Venta anulada.' : 'Documento anulado.'}</b> ${isSale ? 'El stock fue devuelto al inventario al anularla y el documento permanece en el historial.' : 'Ya no puede convertirse ni usarse como origen de una venta.'}</div></div>`);
    }
    if (kind === 'orders' && isPending) {
      banners.push(`<div class="banner info doc-inline-note">${icon('info', 18)}<div>Los pedidos <b>no reservan stock</b>: al confirmar la venta, el servidor valida las existencias disponibles.</div></div>`);
    }
    if (isSale && doc.status === 'Confirmada' && doc.method === 'Crédito' && balance <= 0) {
      banners.push(`<div class="banner ok doc-inline-note">${icon('checkcircle', 18)}<div>Esta venta a crédito está <b>cobrada por completo</b>.</div></div>`);
    }

    const linkCards = [];
    if (doc.sourceId) {
      linkCards.push(`
        <div class="doc-link-card">
          <span>${icon('file', 15)} Proviene de ${source ? `<b>${esc(KIND[source.kind].label)} ${esc(source.doc.number)}</b>` : 'un documento anterior'}</span>
          ${source ? `<button type="button" data-open-linked="${esc(source.kind)}:${esc(source.doc.id)}">Abrir origen ${icon('arrowright', 14)}</button>` : ''}
        </div>`);
    }
    if (doc.convertedTo) {
      linkCards.push(`
        <div class="doc-link-card">
          <span>${icon('arrowright', 15)} Convertida en <b>${esc(doc.convertedTo)}</b></span>
          ${converted ? `<button type="button" data-open-linked="${esc(converted.kind)}:${esc(converted.doc.id)}">Abrir ${esc(KIND[converted.kind].label.toLowerCase())} ${icon('arrowright', 14)}</button>` : ''}
        </div>`);
    }

    const paymentsHTML = payments.length ? `
      <div class="mt-16">
        <div class="modal-section-title">Abonos registrados</div>
        <div style="border:1px solid var(--line);border-radius:14px;overflow:hidden">
          ${payments.map((p) => `
            <div class="payment-item" style="padding:10px 14px">
              <span class="tile menta sm">${icon('banknote', 15)}</span>
              <div class="payment-main">
                <div class="payment-title">${esc(fmtDate(p.date, 'short'))} · ${esc(fmtTime(p.date))}</div>
                <div class="payment-meta">Registrado por ${esc(p.user || '—')}</div>
              </div>
              <span class="payment-amount">+${fmtMoney(p.amount)}</span>
            </div>`).join('')}
        </div>
      </div>` : '';

    const footer = `
      <div class="modal-actions-left">
        <button type="button" class="btn btn-secondary btn-sm" data-foot="print">${icon('printer', 15)} Imprimir</button>
        <button type="button" class="btn btn-secondary btn-sm" data-foot="wa">${icon('message', 15)} WhatsApp</button>
      </div>
      ${canCancelDoc || canCancelSale ? `<button type="button" class="btn btn-danger-soft btn-sm" data-foot="cancel">${icon('undo', 15)} ${isSale ? 'Anular venta' : 'Anular'}</button>` : ''}
      ${canConvertToOrder ? `<button type="button" class="btn btn-mango btn-sm" data-foot="convert">${icon('clipboard', 15)} Convertir en pedido</button>` : ''}
      ${canConfirmSale ? `<button type="button" class="btn btn-primary btn-sm" data-foot="sale">${icon('receipt', 15)} Confirmar venta</button>` : ''}
      ${canCollect ? `<button type="button" class="btn btn-primary btn-sm" data-foot="collect">${icon('banknote', 15)} Registrar abono</button>` : ''}
      <button type="button" class="btn btn-secondary btn-sm" data-foot="close">Cerrar</button>`;

    openDialog({
      size: 'wide',
      title: `Detalle de ${meta.label.toLowerCase()}`,
      subtitle: `${esc(doc.number)} · ${esc(doc.customer || 'Cliente general')} · ${esc(fmtRelative(doc.date))}`,
      body: `
        <div class="doc-hero">
          <div>
            <div class="doc-hero-number">${esc(doc.number)}</div>
            <div class="doc-hero-kind">${icon(meta.icon, 14)} ${esc(meta.label)} · ${esc(doc.user || '—')} · ${esc(fmtDateTime(doc.date))}</div>
          </div>
          <div class="doc-hero-badges">
            ${badge(docStatusLabel(doc.status), docStatusTone(doc.status))}
            ${methodBadge}
            ${isSale && doc.status === 'Confirmada' && doc.method === 'Crédito' && balance > 0 ? `<span class="badge danger no-dot">Saldo ${fmtMoney(balance)}</span>` : ''}
          </div>
        </div>
        <div class="doc-meta-grid">
          ${metaItems.map(([label, value]) => `<div class="doc-meta-item"><span>${esc(label)}</span><b>${esc(value)}</b></div>`).join('')}
        </div>
        <div class="doc-lines-wrap">
          <table class="doc-lines" aria-label="Productos del documento">
            <thead>${headCells}</thead>
            <tbody>${lineRows || '<tr><td colspan="5"><span class="muted">Sin líneas registradas.</span></td></tr>'}</tbody>
          </table>
        </div>
        <div class="doc-summary">
          <div class="doc-total-box">${totalRows.join('')}</div>
        </div>
        ${doc.notes ? `<div class="doc-note"><span>Notas</span>${esc(doc.notes)}</div>` : ''}
        ${linkCards.join('')}
        ${banners.join('')}
        ${paymentsHTML}`,
      footer,
      onMount(dlg, close) {
        const bind = (name, handler) => {
          const btn = $(`[data-foot="${name}"]`, dlg);
          if (btn) btn.addEventListener('click', handler);
        };
        bind('close', close);
        bind('print', () => printDoc(kind, doc.id));
        bind('wa', () => openWhatsAppDoc(kind, doc.id));
        bind('cancel', () => askCancelDoc(kind, doc.id));
        bind('convert', () => convertQuoteToOrder(doc.id));
        bind('sale', () => openSaleFromSource(kind, doc.id));
        bind('collect', () => openCollectModal(doc.id));
        $$('[data-open-linked]', dlg).forEach((btn) => {
          btn.addEventListener('click', () => {
            const [linkKind, linkId] = String(btn.dataset.openLinked || '').split(':');
            if (!KIND[linkKind] || !linkId) return;
            close();
            openDocDetail(linkKind, linkId);
          });
        });
      },
    });
  }

  async function askCancelDoc(kind, id) {
    const doc = getDoc(kind, id);
    if (!doc) { toast('El documento ya no está disponible.', 'error'); return; }

    if (kind === 'sales') {
      if (!can('cancelSales')) { toast('Tu perfil no tiene permiso para anular ventas.', 'error'); return; }
      if (doc.status !== 'Confirmada') { toast('Esta venta ya no se puede anular.', 'info'); return; }
      const hasPayments = salesFor(doc.id).length > 0 || (Number(doc.paid) || 0) > 0;
      const ok = await confirmDialog({
        title: `¿Anular la venta ${doc.number}?`,
        message: `La venta de <b>${esc(doc.customer)}</b> por <b>${fmtMoney(doc.total)}</b> quedará <b>anulada</b>. El stock vuelve al inventario y el costo promedio se recalcula. El documento no se borra: permanece en el historial.`,
        note: hasPayments
          ? 'Esta venta registra abonos. El servidor rechazará la anulación si hay pagos aplicados: en ese caso primero hay que conciliar.'
          : 'Si algún producto cambió de presentación, el servidor pedirá una conciliación antes de anular.',
        confirmLabel: 'Anular venta',
        cancelLabel: 'No anular',
        tone: 'danger',
      });
      if (!ok) return;
      await exclusive(async () => {
        const run = makeIdempotent();
        try {
          await run('cancelSale', { id: doc.id });
          await afterWrite({ closeAll: true, message: `Venta ${doc.number} anulada. El stock fue restaurado.` });
        } catch (err) {
          toast(friendlyError(err), 'error');
        }
      });
      return;
    }

    const meta = KIND[kind];
    if (!can(meta.perm)) { toast('Tu perfil no tiene permiso para anular este documento.', 'error'); return; }
    if (doc.status !== 'Pendiente') { toast('Solo se pueden anular documentos pendientes.', 'info'); return; }
    const ok = await confirmDialog({
      title: kind === 'quotes' ? `¿Anular la proforma ${doc.number}?` : `¿Anular el pedido ${doc.number}?`,
      message: `El documento de <b>${esc(doc.customer)}</b> por <b>${fmtMoney(doc.total)}</b> quedará anulado y ya no podrá convertirse en ${kind === 'quotes' ? 'pedido ni venta' : 'venta'}.`,
      confirmLabel: kind === 'quotes' ? 'Anular proforma' : 'Anular pedido',
      cancelLabel: 'Conservar',
      tone: 'danger',
    });
    if (!ok) return;
    await exclusive(async () => {
      const run = makeIdempotent();
      try {
        await run('cancelDoc', { id: doc.id });
        await afterWrite({ closeAll: true, message: kind === 'quotes' ? `Proforma ${doc.number} anulada.` : `Pedido ${doc.number} anulado.` });
      } catch (err) {
        toast(friendlyError(err), 'error');
      }
    });
  }

  async function convertQuoteToOrder(quoteId) {
    const doc = getDoc('quotes', quoteId);
    if (!doc) { toast('La proforma ya no está disponible.', 'error'); return; }
    if (!can('quotes') || !can('orders')) { toast('Necesitas permisos de proformas y pedidos para convertir.', 'error'); return; }
    if (doc.status !== 'Pendiente') { toast('Solo las proformas pendientes se pueden convertir.', 'info'); return; }
    const ok = await confirmDialog({
      title: `¿Convertir ${doc.number} en pedido?`,
      message: `Se creará un <b>pedido nuevo</b> con los mismos productos, cantidades, precios y cliente de la proforma. La proforma quedará como <b>convertida</b>. El pedido no mueve stock hasta confirmarlo como venta.`,
      confirmLabel: 'Convertir en pedido',
      cancelLabel: 'Cancelar',
      tone: 'primary',
    });
    if (!ok) return;
    await exclusive(async () => {
      const run = makeIdempotent();
      try {
        const res = await run('convertOrder', { sourceId: doc.id });
        const number = res && res.number ? ` ${res.number}` : '';
        await afterWrite({
          closeAll: true,
          message: `Pedido${number} creado desde la proforma ${doc.number}.`,
          open: res && res.id ? { kind: 'orders', id: res.id } : null,
        });
      } catch (err) {
        toast(friendlyError(err), 'error');
      }
    });
  }

  function openCollectModal(saleId) {
    if (!can('finance')) { toast('Tu perfil no tiene permiso para registrar abonos.', 'error'); return; }
    const sale = getDoc('sales', saleId);
    if (!sale) { toast('La venta ya no está disponible.', 'error'); return; }
    const paid = Number(sale.paid) || 0;
    const balance = Math.max(0, sale.total - paid);
    if (sale.status !== 'Confirmada' || sale.method !== 'Crédito' || balance <= 0) {
      toast('Esta venta no tiene saldo pendiente por cobrar.', 'info');
      return;
    }
    const run = makeIdempotent();
    openDialog({
      size: 'sm',
      title: 'Registrar abono',
      subtitle: `${esc(sale.number)} · ${esc(sale.customer)}`,
      body: `
        <form id="collect-form" novalidate>
          <div class="form-stack">
            <div class="doc-total-box" style="width:100%">
              <div class="doc-total-row"><span>Total de la venta</span><b>${fmtMoney(sale.total)}</b></div>
              <div class="doc-total-row"><span>Pagado acumulado</span><b>${fmtMoney(paid)}</b></div>
              <div class="doc-total-row grand"><span>Saldo pendiente</span><b>${fmtMoney(balance)}</b></div>
            </div>
            <div class="field">
              <label for="collect-amount">Importe del abono <button type="button" class="text-link" id="collect-fill">Usar saldo total</button></label>
              <div class="input-affix">
                <span class="affix">Bs</span>
                <input class="input" id="collect-amount" name="amount" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${moneyInputValue(balance)}" required>
              </div>
              <span class="help">Máximo ${fmtMoney(balance)}. El abono queda registrado a tu nombre y actualiza el saldo al instante.</span>
            </div>
            <div class="form-error" id="collect-form-error" role="alert"></div>
          </div>
        </form>`,
      footer: `
        <button type="button" class="btn btn-secondary" data-role="cancel">Cancelar</button>
        <button type="submit" form="collect-form" class="btn btn-primary" id="collect-save">${icon('banknote', 16)} Registrar abono</button>`,
      onMount(dlg, close) {
        const form = $('#collect-form', dlg);
        const amountInput = $('#collect-amount', dlg);
        const errorBox = $('#collect-form-error', dlg);
        const saveBtn = $('#collect-save', dlg);
        const fillBtn = $('#collect-fill', dlg);
        $('[data-role="cancel"]', dlg).addEventListener('click', () => { if (!dlg.classList.contains('is-busy')) close(); });
        fillBtn.addEventListener('click', () => {
          amountInput.value = moneyInputValue(balance);
          amountInput.focus();
        });
        amountInput.addEventListener('focus', () => amountInput.select());
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (dlg.classList.contains('is-busy')) return;
          const amountStr = normalizeMoneyString(amountInput.value);
          const cents = parseMoneyCents(amountInput.value);
          if (amountStr === null || cents === null || cents <= 0) {
            setFormError(errorBox, 'Escribe un importe válido mayor a cero (ej. 20,00).');
            amountInput.focus();
            return;
          }
          if (cents > balance) {
            setFormError(errorBox, `El abono no puede superar el saldo pendiente (${fmtMoney(balance)}).`);
            amountInput.focus();
            return;
          }
          setFormError(errorBox, '');
          dlg.classList.add('is-busy');
          setBtnBusy(saveBtn, true, 'Registrando…');
          try {
            await run('collect', { saleId: sale.id, amount: amountStr });
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            await afterWrite({
              closeAll: true,
              message: `Abono de ${fmtMoney(cents)} registrado en ${sale.number}.`,
              open: { kind: 'sales', id: sale.id },
            });
          } catch (err) {
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            setFormError(errorBox, friendlyError(err));
          }
        });
      },
    });
  }

  /* ------------------------------------------------------------------------
     Formularios de documentos: proforma, pedido, venta directa y venta desde origen
     ------------------------------------------------------------------------ */
  function methodPickerHTML(selected = 'Efectivo') {
    return `
      <div class="method-picker" role="radiogroup" aria-label="Método de pago">
        ${PAYMENT_METHODS.map((m) => `
          <label class="method-option${m.value === selected ? ' is-checked' : ''}">
            <input type="radio" name="method" value="${esc(m.value)}"${m.value === selected ? ' checked' : ''}>
            <span class="method-ico">${icon(m.icon, 14)}</span>
            <span><b>${esc(m.value)}</b><small>${esc(m.hint)}</small></span>
          </label>`).join('')}
      </div>`;
  }

  function bindMethodPicker(root, onChange) {
    const radios = $$('input[name="method"]', root);
    radios.forEach((radio) => {
      radio.addEventListener('change', () => {
        radios.forEach((r) => {
          const option = r.closest('.method-option');
          if (option) option.classList.toggle('is-checked', r.checked);
        });
        if (typeof onChange === 'function') {
          const checked = radios.find((r) => r.checked);
          onChange(checked ? checked.value : 'Efectivo');
        }
      });
    });
  }

  function getSelectedMethod(root) {
    const checked = $('input[name="method"]:checked', root);
    return checked ? checked.value : 'Efectivo';
  }

  function openDocForm(kind) {
    const meta = KIND[kind];
    const isSale = kind === 'sales';
    if (!can(meta.perm)) {
      const verb = kind === 'quotes' ? 'crear proformas' : kind === 'orders' ? 'crear pedidos' : 'registrar ventas';
      toast(`Tu perfil no tiene permiso para ${verb}.`, 'error');
      return;
    }
    const products = activeProducts();
    const customers = activeCustomers();
    const initialCustomer = defaultCustomerId();
    const canQuickCustomer = can('customers');
    const stockAccess = hasStockAccess();
    const showMargin = hasCostAccess() && hasProfitAccess();
    const run = makeIdempotent();
    const selection = new Map();

    const title = kind === 'quotes' ? 'Nueva proforma' : kind === 'orders' ? 'Nuevo pedido' : 'Registrar venta';
    const subtitle = kind === 'quotes'
      ? 'Arma la cotización con productos del catálogo. No mueve stock ni suma a caja.'
      : kind === 'orders'
        ? 'Aparta productos para un cliente. No mueve stock ni suma a caja hasta confirmarlo como venta.'
        : 'Descuenta stock y suma a caja al confirmar. El precio y las existencias se validan en el servidor.';
    const submitLabel = kind === 'quotes' ? 'Crear proforma' : kind === 'orders' ? 'Crear pedido' : 'Confirmar venta';
    const submitClass = kind === 'quotes' ? 'btn-accent' : kind === 'orders' ? 'btn-mango' : 'btn-primary';
    const submitIcon = kind === 'quotes' ? 'fileplus' : kind === 'orders' ? 'clipboard' : 'receipt';
    const actionName = kind === 'quotes' ? 'makeQuote' : kind === 'orders' ? 'makeOrder' : 'sale';

    const pickerRows = products.map((p) => {
      const stockKnown = stockAccess && typeof p.stock === 'number';
      const low = stockKnown && typeof p.minStock === 'number' && p.stock <= p.minStock;
      const marginNote = showMargin && typeof p.cost === 'number' ? `<small>Ganancia ${fmtMoney(p.price - p.cost)} / paq.</small>` : '';
      return `
        <div class="picker-row" data-product-id="${esc(p.id)}" data-search="${esc(normalizeText([p.name, p.sku, p.category].join(' ')))}" data-name="${esc(p.name)}" data-price="${p.price}" data-stock="${stockKnown ? p.stock : ''}">
          <div class="picker-info">
            <div class="picker-name">${esc(p.name)}</div>
            <div class="picker-meta">
              <span>${fmtInt(p.units)} u/paquete</span>
              <span class="sep"></span>
              <span>${esc(p.category || 'Otros')}</span>
              ${stockKnown ? `<span class="sep"></span><span class="${low ? 'low' : 'okline'}">${low ? 'Stock bajo' : 'Stock'}: ${fmtInt(p.stock)} paq.</span>` : (!stockAccess && isSale ? '<span class="sep"></span><span>Stock validado al confirmar</span>' : '')}
              <span class="over-wrap hidden"><span class="sep"></span><span class="low over-text"></span></span>
            </div>
          </div>
          <div class="picker-price">${fmtMoney(p.price)}${marginNote}</div>
          <div class="qty-row">
            <div class="qty">
              <button type="button" data-qty-step="-1" aria-label="Quitar un paquete de ${esc(p.name)}">−</button>
              <input type="text" inputmode="numeric" maxlength="7" value="0" data-qty-input autocomplete="off" aria-label="Cantidad de paquetes de ${esc(p.name)}">
              <button type="button" data-qty-step="1" aria-label="Agregar un paquete de ${esc(p.name)}">+</button>
            </div>
            <button type="button" class="qty-clear" data-qty-clear aria-label="Quitar ${esc(p.name)} del documento" style="display:none">${icon('x', 13)}</button>
          </div>
        </div>`;
    }).join('');

    openDialog({
      size: 'wide',
      title,
      subtitle,
      body: `
        <form id="doc-form" novalidate>
          <div class="form-stack">
            <div class="field">
              <div class="field-label">
                <label for="doc-customer">Cliente</label>
                ${canQuickCustomer ? `<button type="button" class="text-link" id="doc-quick-customer">${icon('userplus', 14)} Nuevo cliente</button>` : ''}
              </div>
              <select class="select" id="doc-customer" name="customerId">
                ${customers.length
                  ? customers.map((c) => `<option value="${esc(c.id)}"${c.id === initialCustomer ? ' selected' : ''}>${esc(c.name)}${c.isGeneral ? ' · cliente general' : ''}${c.phone ? ` · ${esc(c.phone)}` : ''}</option>`).join('')
                  : '<option value="">Cliente general</option>'}
              </select>
            </div>

            <div class="field">
              <div class="field-label"><span id="picker-label">Productos</span><span class="hint">Cantidades en paquetes completos</span></div>
              <div class="picker" id="doc-picker" aria-labelledby="picker-label">
                <div class="picker-head">
                  <div class="picker-title">Catálogo <small>${pluralize(products.length, 'producto activo', 'productos activos')}</small></div>
                  <div class="picker-search">${icon('search', 14)}<input class="input" id="doc-picker-search" type="search" placeholder="Buscar producto o SKU…" autocomplete="off" aria-label="Buscar producto"></div>
                </div>
                <div class="picker-list" id="doc-picker-list">
                  ${pickerRows || `<div class="picker-empty">No hay productos activos en el catálogo.${can('editProducts') ? ' Crea uno desde Inventario para poder armar documentos.' : ' Pide al administrador que agregue productos.'}</div>`}
                  ${pickerRows ? '<div class="picker-empty" id="doc-picker-empty" hidden>Ningún producto coincide con la búsqueda.</div>' : ''}
                </div>
                <div class="picker-summary-line"><span id="picker-summary">Sin productos seleccionados</span><span>Precios validados por el servidor</span></div>
              </div>
              <div class="form-warning" id="doc-stock-warning" style="display:none"></div>
            </div>

            ${isSale ? `
              <div class="field">
                <span class="field-label">Método de pago</span>
                ${methodPickerHTML('Efectivo')}
              </div>` : ''}

            <div class="field">
              <label for="doc-notes">Notas <span class="hint">Opcional · hasta 500 caracteres</span></label>
              <textarea class="textarea" id="doc-notes" name="notes" maxlength="500" placeholder="${kind === 'quotes' ? 'Ej. Cotización válida por 7 días, entrega incluida…' : kind === 'orders' ? 'Ej. Entrega el viernes por la tarde, abona la mitad…' : 'Ej. Entrega en tienda, datos de transferencia…'}"></textarea>
            </div>

            <div class="form-total-row">
              <div class="form-total-copy" id="doc-total-copy">Elige productos y cantidades para armar el documento.</div>
              <div class="form-total-value" id="doc-total-value">${fmtMoney(0)} <small>total</small></div>
            </div>
            <div class="form-note">${icon('info', 16)}<div>${kind === 'quotes'
              ? 'La proforma <b>no mueve stock ni suma a caja</b>. Podrás imprimirla, enviarla por WhatsApp y convertirla en pedido o venta.'
              : kind === 'orders'
                ? 'El pedido <b>no mueve stock ni suma a caja</b>. Cuando el cliente confirme, conviértelo en venta desde su detalle.'
                : 'La venta <b>descuenta stock</b> y suma a caja al confirmar. Si eliges <b>Crédito</b>, queda como cuenta por cobrar hasta registrar abonos.'}</div></div>
            <div class="form-error" id="doc-form-error" role="alert"></div>
          </div>
        </form>`,
      footer: `
        <div class="foot-info">${icon('lock', 13)} El servidor recalcula precios y valida stock al confirmar.</div>
        <button type="button" class="btn btn-secondary" data-role="cancel">Cancelar</button>
        <button type="submit" form="doc-form" class="btn ${submitClass}" id="doc-save">${icon(submitIcon, 16)} ${submitLabel}</button>`,
      onMount(dlg, close) {
        const listEl = $('#doc-picker-list', dlg);
        const rows = new Map();
        $$('.picker-row', dlg).forEach((row) => rows.set(row.dataset.productId, row));
        const totalValueEl = $('#doc-total-value', dlg);
        const totalCopyEl = $('#doc-total-copy', dlg);
        const summaryEl = $('#picker-summary', dlg);
        const warningEl = $('#doc-stock-warning', dlg);
        const searchInput = $('#doc-picker-search', dlg);
        const errorBox = $('#doc-form-error', dlg);
        const saveBtn = $('#doc-save', dlg);
        const cancelBtn = $('[data-role="cancel"]', dlg);

        function overStockRows() {
          const out = [];
          for (const [pid, qty] of selection) {
            const row = rows.get(pid);
            if (!row || row.dataset.stock === '') continue;
            const stock = Number(row.dataset.stock);
            if (qty > stock) out.push({ row, qty, stock });
          }
          return out;
        }

        function refreshTotals() {
          let count = 0;
          let qtyTotal = 0;
          let total = 0;
          for (const [pid, qty] of selection) {
            const row = rows.get(pid);
            if (!row) continue;
            count += 1;
            qtyTotal += qty;
            total += (Number(row.dataset.price) || 0) * qty;
          }
          totalValueEl.innerHTML = `${fmtMoney(total)} <small>total</small>`;
          totalCopyEl.innerHTML = count
            ? `<b>${pluralize(count, 'producto', 'productos')}</b> · ${pluralize(qtyTotal, 'paquete', 'paquetes')} seleccionados.`
            : 'Elige productos y cantidades para armar el documento.';
          summaryEl.textContent = count
            ? `${pluralize(count, 'producto', 'productos')} · ${pluralize(qtyTotal, 'paquete', 'paquetes')}`
            : 'Sin productos seleccionados';
          const over = overStockRows();
          if (warningEl) {
            if (over.length) {
              warningEl.style.display = 'flex';
              warningEl.innerHTML = `${icon('alerttriangle', 14)}<span>${over.length === 1 ? 'Un producto supera' : `${over.length} productos superan`} el stock disponible. ${isSale ? 'Ajusta las cantidades para poder confirmar la venta.' : 'Puedes continuar: este documento no reserva stock y la venta validará existencias.'}</span>`;
            } else {
              warningEl.style.display = 'none';
              warningEl.innerHTML = '';
            }
          }
        }

        function setQty(productId, rawQty, opts = {}) {
          const row = rows.get(productId);
          if (!row) return;
          const qty = Math.max(0, Math.min(1000000, Math.floor(Number(rawQty) || 0)));
          if (qty > 0) selection.set(productId, qty);
          else selection.delete(productId);
          const input = $('[data-qty-input]', row);
          if (opts.syncInput !== false && input && input.value !== String(qty)) input.value = String(qty);
          const stockKnown = row.dataset.stock !== '';
          const stock = stockKnown ? Number(row.dataset.stock) : null;
          const over = qty > 0 && stockKnown && qty > stock;
          row.classList.toggle('is-selected', qty > 0);
          row.classList.toggle('is-over', over);
          const overWrap = $('.over-wrap', row);
          if (overWrap) {
            overWrap.classList.toggle('hidden', !over);
            const overText = $('.over-text', row);
            if (overText) overText.textContent = isSale ? `Sin stock suficiente: hay ${fmtInt(stock)} paq.` : `Supera el stock disponible (${fmtInt(stock)} paq.)`;
          }
          const clearBtn = $('[data-qty-clear]', row);
          if (clearBtn) clearBtn.style.display = qty > 0 ? 'grid' : 'none';
        }

        if (cancelBtn) cancelBtn.addEventListener('click', () => { if (!dlg.classList.contains('is-busy')) close(); });
        if (searchInput) {
          searchInput.addEventListener('input', () => {
            const q = normalizeText(searchInput.value);
            let visible = 0;
            for (const [, row] of rows) {
              const match = !q || row.dataset.search.includes(q);
              row.classList.toggle('is-hidden', !match);
              if (match) visible += 1;
            }
            const emptyEl = $('#doc-picker-empty', dlg);
            if (emptyEl) emptyEl.hidden = visible > 0;
          });
        }
        if (listEl) {
          listEl.addEventListener('click', (e) => {
            const row = e.target.closest('.picker-row');
            if (!row) return;
            const pid = row.dataset.productId;
            const cur = selection.get(pid) || 0;
            const stepBtn = e.target.closest('[data-qty-step]');
            if (stepBtn) {
              setQty(pid, cur + (Number(stepBtn.dataset.qtyStep) || 0));
              refreshTotals();
              setFormError(errorBox, '');
              return;
            }
            if (e.target.closest('[data-qty-clear]')) {
              setQty(pid, 0);
              refreshTotals();
              return;
            }
            const input = e.target.closest('[data-qty-input]');
            if (input && typeof input.select === 'function') input.select();
          });
          listEl.addEventListener('input', (e) => {
            const input = e.target.closest('[data-qty-input]');
            if (!input) return;
            const row = input.closest('.picker-row');
            if (!row) return;
            const digits = String(input.value).replace(/[^\d]/g, '').slice(0, 7);
            if (digits !== input.value) input.value = digits;
            setQty(row.dataset.productId, digits ? Number(digits) : 0, { syncInput: false });
            refreshTotals();
          });
          listEl.addEventListener('focusout', (e) => {
            const input = e.target.closest('[data-qty-input]');
            if (!input) return;
            const row = input.closest('.picker-row');
            if (!row) return;
            input.value = String(selection.get(row.dataset.productId) || 0);
          });
        }
        bindMethodPicker(dlg);

        const quickBtn = $('#doc-quick-customer', dlg);
        if (quickBtn) {
          quickBtn.addEventListener('click', () => {
            openCustomerModal(null, {
              onSaved(savedId) {
                const select = $('#doc-customer', dlg);
                if (!select) return;
                const list = activeCustomers();
                const prev = savedId || select.value;
                select.innerHTML = list.length
                  ? list.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}${c.isGeneral ? ' · cliente general' : ''}${c.phone ? ` · ${esc(c.phone)}` : ''}</option>`).join('')
                  : '<option value="">Cliente general</option>';
                if (list.some((c) => c.id === prev)) select.value = prev;
              },
            });
          });
        }

        const form = $('#doc-form', dlg);
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (dlg.classList.contains('is-busy')) return;
          const lines = Array.from(selection.entries())
            .map(([productId, qty]) => ({ productId, qty }))
            .sort((a, b) => a.productId.localeCompare(b.productId));
          if (!lines.length) {
            setFormError(errorBox, 'Agrega al menos un producto con cantidad mayor a cero.');
            if (searchInput) searchInput.focus();
            return;
          }
          if (isSale) {
            const over = overStockRows();
            if (over.length) {
              const first = over[0];
              const hint = stockAccess ? ` Ajusta la cantidad (hay ${fmtInt(first.stock)} paq. disponibles).` : '';
              setFormError(errorBox, `Stock insuficiente: ${first.row.dataset.name}.${hint}`);
              if (typeof first.row.scrollIntoView === 'function') first.row.scrollIntoView({ block: 'nearest' });
              const input = $('[data-qty-input]', first.row);
              if (input) input.focus();
              return;
            }
          }
          const customerSelect = $('#doc-customer', dlg);
          const payload = {
            customerId: customerSelect ? customerSelect.value || '' : '',
            lines,
          };
          if (isSale) payload.method = getSelectedMethod(dlg);
          payload.notes = $('#doc-notes', dlg).value.trim();

          setFormError(errorBox, '');
          dlg.classList.add('is-busy');
          setBtnBusy(saveBtn, true, isSale ? 'Confirmando…' : 'Creando…');
          try {
            const res = await run(actionName, payload);
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            const numberPart = res && res.number ? ` ${res.number}` : '';
            const message = kind === 'quotes' ? `Proforma${numberPart} creada.` : kind === 'orders' ? `Pedido${numberPart} creado.` : `Venta${numberPart} confirmada.`;
            await afterWrite({
              closeEl: dlg,
              message,
              open: res && res.id ? { kind, id: res.id } : null,
            });
          } catch (err) {
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            setFormError(errorBox, friendlyError(err));
            if (isSale && /stock insuficiente/i.test(String(err && err.message || ''))) refresh({ silent: true, rerender: false });
          }
        });
      },
    });
  }

  function openSaleFromSource(kind, sourceId) {
    const meta = KIND[kind];
    const source = getDoc(kind, sourceId);
    if (!source || kind === 'sales') { toast('El documento origen ya no está disponible.', 'error'); return; }
    if (!can('sales') || !can(meta.perm)) { toast('Necesitas permisos de ventas y del documento origen para confirmar.', 'error'); return; }
    if (source.status !== 'Pendiente') { toast('Este documento ya fue procesado o anulado. Actualiza los datos.', 'info'); return; }
    const run = makeIdempotent();
    const products = store.state.products || [];
    const warnings = [];
    let totalQty = 0;
    for (const ln of source.lines || []) {
      totalQty += Number(ln.qty) || 0;
      const product = products.find((p) => p.id === ln.productId);
      if (!product) warnings.push(`${ln.name} ya no está en el catálogo.`);
      else if (!product.active) warnings.push(`${ln.name} está inactivo.`);
      else if (hasStockAccess() && typeof product.stock === 'number' && product.stock < ln.qty) {
        warnings.push(`${ln.name}: hay ${fmtInt(product.stock)} paq. disponibles y se necesitan ${fmtInt(ln.qty)}.`);
      }
    }
    const lineCount = (source.lines || []).length;
    const lineRows = (source.lines || []).map((ln) => `
      <tr>
        <td><div class="doc-line-name">${esc(ln.name)}</div><div class="doc-line-sub">${fmtInt(ln.units)} u / paquete</div></td>
        <td class="num">${fmtInt(ln.qty)}</td>
        <td class="num">${fmtMoney(ln.price)}</td>
        <td class="num"><b>${fmtMoney(ln.total)}</b></td>
      </tr>`).join('');

    openDialog({
      title: 'Confirmar venta',
      subtitle: `Convierte ${esc(source.number)} en venta. Se descuenta stock y se conservan los precios cotizados.`,
      body: `
        <form id="sale-source-form" novalidate>
          <div class="form-stack">
            <div class="source-card">
              <span class="tile ${meta.tile}">${icon(meta.icon, 18)}</span>
              <div class="source-card-copy">
                <div class="source-card-title">${esc(source.number)} · ${esc(meta.label)}</div>
                <div class="source-card-sub">${esc(source.customer)} · ${esc(fmtDateTime(source.date))} · ${esc(source.user)}</div>
              </div>
              ${badge(docStatusLabel(source.status), docStatusTone(source.status))}
            </div>
            <div class="source-lines">
              <div class="doc-lines-wrap">
                <table class="doc-lines" aria-label="Productos del documento origen">
                  <thead><tr><th>Producto</th><th class="num">Cant.</th><th class="num">P. unit.</th><th class="num">Importe</th></tr></thead>
                  <tbody>${lineRows}</tbody>
                </table>
              </div>
            </div>
            ${warnings.length ? `<div class="banner warn">${icon('alerttriangle', 18)}<div><b>Revisa antes de confirmar:</b><ul style="margin:6px 0 0;padding-left:18px">${warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div></div>` : ''}
            <div class="field">
              <span class="field-label">Método de pago</span>
              ${methodPickerHTML('Efectivo')}
            </div>
            <div class="field">
              <label for="sale-source-notes">Notas <span class="hint">Opcional · hasta 500 caracteres</span></label>
              <textarea class="textarea" id="sale-source-notes" maxlength="500" placeholder="Ej. Entrega en tienda, datos de transferencia…">${esc(source.notes || '')}</textarea>
            </div>
            <div class="form-total-row">
              <div class="form-total-copy"><b>${pluralize(totalQty, 'paquete', 'paquetes')}</b> en ${pluralize(lineCount, 'producto', 'productos')}. El stock se valida al confirmar.</div>
              <div class="form-total-value">${fmtMoney(source.total)} <small>total</small></div>
            </div>
            <div class="form-error" id="sale-source-error" role="alert"></div>
          </div>
        </form>`,
      footer: `
        <div class="foot-info">${icon('lock', 13)} El stock y los permisos se validan en el servidor.</div>
        <button type="button" class="btn btn-secondary" data-role="cancel">Cancelar</button>
        <button type="submit" form="sale-source-form" class="btn btn-primary" id="sale-source-save">${icon('receipt', 16)} Confirmar venta</button>`,
      onMount(dlg, close) {
        const form = $('#sale-source-form', dlg);
        const errorBox = $('#sale-source-error', dlg);
        const saveBtn = $('#sale-source-save', dlg);
        $('[data-role="cancel"]', dlg).addEventListener('click', () => { if (!dlg.classList.contains('is-busy')) close(); });
        bindMethodPicker(dlg);
        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (dlg.classList.contains('is-busy')) return;
          const payload = {
            sourceId: source.id,
            method: getSelectedMethod(dlg),
            notes: $('#sale-source-notes', dlg).value.trim(),
          };
          setFormError(errorBox, '');
          dlg.classList.add('is-busy');
          setBtnBusy(saveBtn, true, 'Confirmando…');
          try {
            const res = await run('sale', payload);
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            const numberPart = res && res.number ? ` ${res.number}` : '';
            await afterWrite({
              closeAll: true,
              message: `Venta${numberPart} confirmada desde ${source.number}.`,
              open: res && res.id ? { kind: 'sales', id: res.id } : null,
            });
          } catch (err) {
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            setFormError(errorBox, friendlyError(err));
            if (/stock insuficiente|producto no disponible|origen inválido/i.test(String(err && err.message || ''))) {
              refresh({ silent: true, rerender: false });
            }
          }
        });
      },
    });
  }

  /* ------------------------------------------------------------------------
     Inventario: producto, compra y ajuste
     ------------------------------------------------------------------------ */
  function centsToMoneyString(cents) {
    return (Number(cents) / 100).toFixed(2);
  }

  function openProductModal(productId = null) {
    if (!can('editProducts')) { toast('Tu perfil no tiene permiso para editar el catálogo.', 'error'); return; }
    const editing = !!productId;
    const product = editing ? (store.state.products || []).find((p) => p.id === productId) : null;
    if (editing && !product) { toast('El producto ya no está disponible. Actualiza los datos.', 'error'); return; }
    const showCost = can('cost');
    if (!editing && !showCost) { toast('Para crear un producto necesitas el permiso de ver costos.', 'error'); return; }
    const stockKnown = editing && hasStockAccess() && typeof product.stock === 'number';
    const stockPositive = stockKnown && product.stock > 0;
    const lockUnits = stockPositive;
    const lockCost = stockPositive && showCost;
    const minStockKnown = editing && hasStockAccess() && typeof product.minStock === 'number';
    const originalCost = editing && showCost && typeof product.cost === 'number' ? product.cost : null;
    const cats = productCategories();
    const run = makeIdempotent();

    const title = editing ? 'Editar producto' : 'Nuevo producto';
    const subtitle = editing
      ? 'Actualiza el catálogo. El stock solo cambia con compras, ventas o ajustes.'
      : 'Crea el producto con su precio de venta, costo y stock mínimo. El stock inicial se carga con una compra o un ajuste.';

    openDialog({
      title,
      subtitle,
      body: `
        <form id="product-form" novalidate>
          <div class="form-stack">
            <div class="form-grid">
              <div class="field span-2">
                <label for="product-name">Nombre del producto</label>
                <input class="input" id="product-name" name="name" type="text" maxlength="120" autocomplete="off" placeholder="Ej. Pops de fresa" value="${esc(product?.name || '')}" required>
              </div>
              <div class="field">
                <label for="product-sku">Código / SKU</label>
                <input class="input" id="product-sku" name="sku" type="text" maxlength="40" autocomplete="off" placeholder="Ej. POP-FRE-10" value="${esc(product?.sku || '')}" required>
              </div>
              <div class="field">
                <label for="product-category">Categoría</label>
                <input class="input" id="product-category" name="category" type="text" maxlength="120" autocomplete="off" list="product-cats" placeholder="Ej. Pops, Gomitas, Insumos" value="${esc(product?.category || '')}">
                <datalist id="product-cats">${cats.map((c) => `<option value="${esc(c)}"></option>`).join('')}</datalist>
              </div>
              <div class="field">
                <label for="product-units">Unidades por paquete</label>
                <input class="input" id="product-units" name="units" type="text" inputmode="numeric" maxlength="7" autocomplete="off" value="${product ? product.units : 12}"${lockUnits ? ' disabled' : ''}>
                <span class="help">${lockUnits ? 'Bloqueado: el producto tiene stock. Para cambiar la presentación, primero deja el stock en cero.' : 'Siempre se vende y compra por paquetes completos.'}</span>
              </div>
              <div class="field">
                <label for="product-minstock">Stock mínimo (paquetes)</label>
                <input class="input" id="product-minstock" name="minStock" type="text" inputmode="numeric" maxlength="7" autocomplete="off" placeholder="${editing && !hasStockAccess() ? 'Ej. 5' : '0'}" value="${minStockKnown ? product.minStock : (editing ? '' : 0)}" required>
                <span class="help">${editing && !hasStockAccess() ? 'Tu perfil no muestra el stock ni el mínimo actual: al guardar, el mínimo quedará con el valor que indiques aquí (0 si no lo cambias).' : 'Avisa en Inicio e Inventario cuando el stock llegue a este nivel.'}</span>
              </div>
              <div class="field${showCost ? '' : ' span-2'}">
                <label for="product-price">Precio de venta por paquete</label>
                <div class="input-affix">
                  <span class="affix">Bs</span>
                  <input class="input" id="product-price" name="price" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${product ? moneyInputValue(product.price) : ''}" required>
                </div>
              </div>
              ${showCost ? `
                <div class="field">
                  <label for="product-cost">Costo por paquete</label>
                  <div class="input-affix">
                    <span class="affix">Bs</span>
                    <input class="input" id="product-cost" name="cost" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${product ? moneyInputValue(product.cost) : ''}"${lockCost ? ' disabled' : ''}${editing ? '' : ' required'}>
                  </div>
                  <span class="help">${lockCost ? 'Bloqueado: el costo con stock se actualiza registrando una compra.' : 'Se usa para calcular ganancias y el costo promedio en compras.'}</span>
                </div>` : ''}
              <div class="field span-2">
                <label class="check-row">
                  <input type="checkbox" id="product-active"${!product || product.active ? ' checked' : ''}>
                  <span><b>Producto activo</b><small>Los productos inactivos no aparecen para cotizar, pedir, comprar ni vender, pero conservan su historial.</small></span>
                </label>
              </div>
            </div>
            ${stockPositive ? `<div class="form-note">${icon('info', 16)}<div>Este producto tiene <b>${fmtInt(product.stock)} paquetes en stock</b>: la presentación${showCost ? ' y el costo están bloqueados' : ' está bloqueada'}. Para actualizar el costo, registra una compra.</div></div>` : ''}
            ${!editing ? `<div class="form-note">${icon('info', 16)}<div>El producto se crea con <b>stock en cero</b>. Después de crearlo, registra una <b>compra</b> o un <b>ajuste</b> para cargar existencias.</div></div>` : ''}
            <div class="form-error" id="product-form-error" role="alert"></div>
          </div>
        </form>`,
      footer: `
        <button type="button" class="btn btn-secondary" data-role="cancel">Cancelar</button>
        <button type="submit" form="product-form" class="btn btn-primary" id="product-save">${editing ? 'Guardar cambios' : 'Crear producto'}</button>`,
      onMount(dlg, close) {
        const form = $('#product-form', dlg);
        const errorBox = $('#product-form-error', dlg);
        const saveBtn = $('#product-save', dlg);
        const nameInput = $('#product-name', dlg);
        const skuInput = $('#product-sku', dlg);
        const categoryInput = $('#product-category', dlg);
        const unitsInput = $('#product-units', dlg);
        const minStockInput = $('#product-minstock', dlg);
        const priceInput = $('#product-price', dlg);
        const costInput = $('#product-cost', dlg);
        const activeInput = $('#product-active', dlg);
        $('[data-role="cancel"]', dlg).addEventListener('click', () => { if (!dlg.classList.contains('is-busy')) close(); });

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (dlg.classList.contains('is-busy')) return;
          const name = nameInput.value.trim();
          const sku = skuInput.value.trim();
          if (!name) { setFormError(errorBox, 'Completa el nombre del producto.'); nameInput.focus(); return; }
          if (!sku) { setFormError(errorBox, 'Completa el código o SKU.'); skuInput.focus(); return; }
          const units = parseInteger(unitsInput.value, 1, 1000000);
          if (units === null) { setFormError(errorBox, 'Las unidades por paquete deben ser un entero entre 1 y 1 000 000.'); unitsInput.focus(); return; }
          const minStock = parseInteger(minStockInput.value, 0, 1000000);
          if (minStock === null) { setFormError(errorBox, 'El stock mínimo debe ser un entero entre 0 y 1 000 000 de paquetes.'); minStockInput.focus(); return; }
          const priceStr = normalizeMoneyString(priceInput.value);
          if (priceStr === null) { setFormError(errorBox, 'Escribe un precio de venta válido (ej. 55,00).'); priceInput.focus(); return; }

          let costStr = null;
          let includeCost = false;
          if (showCost) {
            if (lockCost && costInput) {
              if (originalCost !== null) {
                costStr = centsToMoneyString(originalCost);
                includeCost = true;
              }
            } else if (costInput) {
              const rawCost = costInput.value.trim();
              if (rawCost === '') {
                if (editing && originalCost === null) {
                  includeCost = false;
                } else {
                  setFormError(errorBox, 'Escribe un costo válido (ej. 30,00).');
                  costInput.focus();
                  return;
                }
              } else {
                costStr = normalizeMoneyString(rawCost);
                if (costStr === null) { setFormError(errorBox, 'Escribe un costo válido (ej. 30,00).'); costInput.focus(); return; }
                includeCost = true;
              }
            }
          }
          if (!editing && (!showCost || !includeCost)) {
            setFormError(errorBox, 'Para crear un producto necesitas indicar su costo.');
            return;
          }

          const payload = {};
          if (editing) payload.id = product.id;
          payload.sku = sku;
          payload.name = name;
          payload.category = categoryInput.value.trim();
          payload.units = units;
          payload.price = priceStr;
          if (showCost && includeCost) payload.cost = costStr;
          payload.minStock = minStock;
          payload.active = !!(activeInput && activeInput.checked);

          setFormError(errorBox, '');
          dlg.classList.add('is-busy');
          setBtnBusy(saveBtn, true, 'Guardando…');
          try {
            await run('saveProduct', payload);
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            await afterWrite({
              closeEl: dlg,
              message: editing ? `Producto “${name}” actualizado.` : `Producto “${name}” creado. Registra una compra o ajuste para cargar stock.`,
            });
          } catch (err) {
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            setFormError(errorBox, friendlyError(err));
          }
        });
      },
    });
  }

  function openPurchaseModal(productId = null) {
    if (!can('purchases')) { toast('Tu perfil no tiene permiso para registrar compras.', 'error'); return; }
    const products = activeProducts();
    if (!products.length) {
      toast('No hay productos activos para comprar. Crea o activa un producto primero.', 'info');
      return;
    }
    const initial = products.find((p) => p.id === productId) || products[0];
    const run = makeIdempotent();

    openDialog({
      title: 'Registrar compra',
      subtitle: 'Repón stock y actualiza el costo promedio del producto. La compra queda firmada con tu nombre.',
      body: `
        <form id="purchase-form" novalidate>
          <div class="form-stack">
            <div class="form-grid">
              <div class="field span-2">
                <label for="purchase-product">Producto</label>
                <select class="select" id="purchase-product" name="productId">
                  ${products.map((p) => `<option value="${esc(p.id)}"${p.id === initial.id ? ' selected' : ''}>${esc(p.name)} · ${esc(p.sku)}</option>`).join('')}
                </select>
              </div>
              <div class="field">
                <label for="purchase-qty">Cantidad (paquetes)</label>
                <input class="input" id="purchase-qty" name="qty" type="text" inputmode="numeric" maxlength="7" autocomplete="off" value="1" required>
              </div>
              <div class="field">
                <label for="purchase-cost">Costo por paquete</label>
                <div class="input-affix">
                  <span class="affix">Bs</span>
                  <input class="input" id="purchase-cost" name="cost" type="text" inputmode="decimal" autocomplete="off" placeholder="0,00" value="${typeof initial.cost === 'number' ? moneyInputValue(initial.cost) : ''}" required>
                </div>
              </div>
              <div class="field span-2">
                <label for="purchase-supplier">Proveedor <span class="hint">Opcional</span></label>
                <input class="input" id="purchase-supplier" name="supplier" type="text" maxlength="120" autocomplete="off" placeholder="Proveedor general">
              </div>
            </div>
            <div class="form-note" id="purchase-preview">${icon('info', 16)}<div>Escribe cantidad y costo para ver el efecto en el inventario.</div></div>
            <div class="form-error" id="purchase-form-error" role="alert"></div>
          </div>
        </form>`,
      footer: `
        <button type="button" class="btn btn-secondary" data-role="cancel">Cancelar</button>
        <button type="submit" form="purchase-form" class="btn btn-primary" id="purchase-save">${icon('bag', 16)} Registrar compra</button>`,
      onMount(dlg, close) {
        const form = $('#purchase-form', dlg);
        const select = $('#purchase-product', dlg);
        const qtyInput = $('#purchase-qty', dlg);
        const costInput = $('#purchase-cost', dlg);
        const supplierInput = $('#purchase-supplier', dlg);
        const previewEl = $('#purchase-preview', dlg);
        const errorBox = $('#purchase-form-error', dlg);
        const saveBtn = $('#purchase-save', dlg);

        function currentProduct() {
          return (store.state.products || []).find((p) => p.id === select.value) || null;
        }
        function refreshPreview() {
          const p = currentProduct();
          const qty = parseInteger(qtyInput.value, 1, 1000000);
          const costCents = parseMoneyCents(costInput.value);
          let html = 'Escribe cantidad y costo para ver el efecto en el inventario.';
          if (p && qty && costCents !== null) {
            const parts = [];
            if (typeof p.stock === 'number') {
              const newStock = p.stock + qty;
              parts.push(`Stock: <b>${fmtInt(p.stock)} → ${fmtInt(newStock)} paq.</b>`);
              if (typeof p.cost === 'number') {
                const avg = newStock > 0 ? Math.round((p.stock * p.cost + qty * costCents) / newStock) : costCents;
                parts.push(`Costo promedio: ${fmtMoney(p.cost)} → <b>${fmtMoney(avg)}</b> por paquete.`);
              } else {
                parts.push(`Costo promedio resultante: <b>${fmtMoney(costCents)}</b> por paquete.`);
              }
            } else {
              parts.push(`Compra de <b>${pluralize(qty, 'paquete', 'paquetes')}</b> de ${esc(p.name)}.`);
            }
            parts.push(`Total de la compra: <b>${fmtMoney(qty * costCents)}</b>.`);
            html = parts.join(' ');
          }
          previewEl.innerHTML = `${icon('info', 16)}<div>${html}</div>`;
        }

        select.addEventListener('change', () => {
          const p = currentProduct();
          costInput.value = p && typeof p.cost === 'number' ? moneyInputValue(p.cost) : '';
          refreshPreview();
        });
        qtyInput.addEventListener('input', refreshPreview);
        costInput.addEventListener('input', refreshPreview);
        $('[data-role="cancel"]', dlg).addEventListener('click', () => { if (!dlg.classList.contains('is-busy')) close(); });
        refreshPreview();
        qtyInput.addEventListener('focus', () => qtyInput.select());

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (dlg.classList.contains('is-busy')) return;
          const p = currentProduct();
          if (!p) { setFormError(errorBox, 'Elige un producto activo.'); return; }
          const qty = parseInteger(qtyInput.value, 1, 1000000);
          if (qty === null) { setFormError(errorBox, 'La cantidad debe ser un entero entre 1 y 1 000 000 de paquetes.'); qtyInput.focus(); return; }
          const costStr = normalizeMoneyString(costInput.value);
          const costCents = parseMoneyCents(costInput.value);
          if (costStr === null || costCents === null) { setFormError(errorBox, 'Escribe un costo unitario válido (ej. 30,00).'); costInput.focus(); return; }
          const payload = { productId: p.id, qty, cost: costStr, supplier: supplierInput.value.trim() };
          setFormError(errorBox, '');
          dlg.classList.add('is-busy');
          setBtnBusy(saveBtn, true, 'Registrando…');
          try {
            const res = await run('purchase', payload);
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            const numberPart = res && res.number ? ` ${res.number}` : '';
            await afterWrite({
              closeEl: dlg,
              message: `Compra${numberPart} registrada: +${fmtInt(qty)} paq. de ${p.name}.`,
            });
          } catch (err) {
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            setFormError(errorBox, friendlyError(err));
          }
        });
      },
    });
  }

  function openAdjustModal(productId) {
    if (!can('adjust')) { toast('Tu perfil no tiene permiso para ajustar inventario.', 'error'); return; }
    const product = (store.state.products || []).find((p) => p.id === productId);
    if (!product) { toast('El producto ya no está disponible. Actualiza los datos.', 'error'); return; }
    const stockKnown = hasStockAccess() && typeof product.stock === 'number';
    const run = makeIdempotent();

    openDialog({
      size: 'sm',
      title: 'Ajustar stock',
      subtitle: 'Corrige el stock con un motivo. El ajuste queda registrado en el kardex y en auditoría.',
      body: `
        <form id="adjust-form" novalidate>
          <div class="form-stack">
            <div class="source-card">
              <span class="tile uva">${icon('box', 18)}</span>
              <div class="source-card-copy">
                <div class="source-card-title">${esc(product.name)}</div>
                <div class="source-card-sub">${esc(product.sku)} · ${fmtInt(product.units)} u/paquete · ${esc(product.category || 'Otros')}</div>
              </div>
              ${stockKnown ? `<span class="badge ${product.stock <= product.minStock ? 'warn' : 'ok'} no-dot">${fmtInt(product.stock)} paq.</span>` : ''}
            </div>
            <div class="field">
              <label for="adjust-stock">Stock real (paquetes)</label>
              <input class="input" id="adjust-stock" name="stock" type="text" inputmode="numeric" maxlength="7" autocomplete="off" placeholder="0" value="${stockKnown ? product.stock : ''}" required>
              <span class="help">${stockKnown ? `Stock actual: ${fmtInt(product.stock)} paq. Escribe el stock total que debe quedar después de contar o corregir.` : 'Tu perfil no muestra el stock actual. Escribe el stock total que debe quedar tras el ajuste; el servidor calcula la diferencia.'}</span>
            </div>
            <div class="form-note" id="adjust-preview">${icon('info', 16)}<div>Escribe el stock real para ver la diferencia.</div></div>
            <div class="field">
              <label for="adjust-reason">Motivo del ajuste</label>
              <textarea class="textarea" id="adjust-reason" name="reason" maxlength="200" placeholder="Ej. Conteo físico, merma, producto dañado, corrección de carga…" required></textarea>
              <span class="help">Obligatorio. Aparece en el movimiento de inventario y en auditoría.</span>
            </div>
            <div class="form-error" id="adjust-form-error" role="alert"></div>
          </div>
        </form>`,
      footer: `
        <button type="button" class="btn btn-secondary" data-role="cancel">Cancelar</button>
        <button type="submit" form="adjust-form" class="btn btn-primary" id="adjust-save">${icon('sliders', 16)} Aplicar ajuste</button>`,
      onMount(dlg, close) {
        const form = $('#adjust-form', dlg);
        const stockInput = $('#adjust-stock', dlg);
        const reasonInput = $('#adjust-reason', dlg);
        const previewEl = $('#adjust-preview', dlg);
        const errorBox = $('#adjust-form-error', dlg);
        const saveBtn = $('#adjust-save', dlg);

        function refreshPreview() {
          let html = 'Escribe el stock real para ver la diferencia.';
          if (stockKnown) {
            const value = parseInteger(stockInput.value, 0, 1000000);
            if (value !== null) {
              const delta = value - product.stock;
              if (delta === 0) html = 'El stock no cambia. Escribe un valor distinto al actual.';
              else if (delta > 0) html = `Se <b>sumarán +${fmtInt(delta)} paquetes</b>: el stock pasará de ${fmtInt(product.stock)} a <b>${fmtInt(value)}</b>.`;
              else html = `Se <b>restarán −${fmtInt(Math.abs(delta))} paquetes</b>: el stock pasará de ${fmtInt(product.stock)} a <b>${fmtInt(value)}</b>.`;
            }
          } else {
            const value = parseInteger(stockInput.value, 0, 1000000);
            html = value === null
              ? 'Escribe el stock total que debe quedar tras el ajuste.'
              : `El stock quedará en <b>${fmtInt(value)} paquetes</b>. El servidor calculará la diferencia contra el stock actual.`;
          }
          previewEl.innerHTML = `${icon('info', 16)}<div>${html}</div>`;
        }
        stockInput.addEventListener('input', refreshPreview);
        $('[data-role="cancel"]', dlg).addEventListener('click', () => { if (!dlg.classList.contains('is-busy')) close(); });

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (dlg.classList.contains('is-busy')) return;
          const newStock = parseInteger(stockInput.value, 0, 1000000);
          if (newStock === null) { setFormError(errorBox, 'El stock debe ser un número entero entre 0 y 1 000 000 de paquetes.'); stockInput.focus(); return; }
          const reason = reasonInput.value.trim();
          if (!reason) { setFormError(errorBox, 'Escribe el motivo del ajuste.'); reasonInput.focus(); return; }
          if (stockKnown && newStock === product.stock) {
            setFormError(errorBox, 'Indica un stock distinto al actual y su motivo.');
            stockInput.focus();
            return;
          }
          const payload = { productId: product.id, stock: newStock, reason };
          setFormError(errorBox, '');
          dlg.classList.add('is-busy');
          setBtnBusy(saveBtn, true, 'Aplicando…');
          try {
            await run('adjust', payload);
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            await afterWrite({
              closeEl: dlg,
              message: `Stock de “${product.name}” ajustado a ${fmtInt(newStock)} paq.`,
            });
          } catch (err) {
            dlg.classList.remove('is-busy');
            setBtnBusy(saveBtn, false);
            setFormError(errorBox, friendlyError(err));
          }
        });
      },
    });
  }

  /* ------------------------------------------------------------------------
     Delegación de acciones de la vista
     ------------------------------------------------------------------------ */
  function onViewClick(e) {
    const target = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
    if (!target) return;
    const action = target.dataset.action || '';
    const id = target.dataset.id || '';
    const kind = target.dataset.kind || '';
    switch (action) {
      case 'go':
        if (target.dataset.route) navigate(target.dataset.route);
        break;
      case 'new-quote':
        openDocForm('quotes');
        break;
      case 'new-order':
        openDocForm('orders');
        break;
      case 'new-sale':
        openDocForm('sales');
        break;
      case 'new-customer':
        openCustomerModal();
        break;
      case 'edit-customer':
        if (id) openCustomerModal(id);
        break;
      case 'new-product':
        openProductModal();
        break;
      case 'edit-product':
        if (id) openProductModal(id);
        break;
      case 'purchase':
        openPurchaseModal(id || null);
        break;
      case 'new-purchase':
        openPurchaseModal();
        break;
      case 'adjust':
        if (id) openAdjustModal(id);
        break;
      case 'new-expense':
        openExpenseModal();
        break;
      case 'edit-user':
        if (id) openUserModal(id);
        break;
      case 'open-doc':
        if (KIND[kind] && id) openDocDetail(kind, id);
        break;
      case 'collect':
        if (id) openCollectModal(id);
        break;
      case 'doc-tab':
        if (KIND[kind]) {
          ui.tab[`/${kind}`] = target.dataset.tab || 'all';
          renderView({ preserveScroll: true });
        }
        break;
      case 'clear-doc-filters':
        if (KIND[kind]) {
          ui.tab[`/${kind}`] = 'all';
          ui.search[`/${kind}`] = '';
          renderView({ preserveScroll: true });
        }
        break;
      case 'inv-tab':
        ui.tab['/inventario'] = target.dataset.tab === 'movements' ? 'movements' : 'catalog';
        renderView({ preserveScroll: true });
        break;
      case 'mov-tab':
        ui.tab['/movimientos'] = target.dataset.tab || 'all';
        renderView({ preserveScroll: true });
        break;
      case 'clear-inv-filters':
        ui.invCategory = 'all';
        ui.invLow = false;
        ui.invSearch = '';
        renderView({ preserveScroll: true });
        break;
      case 'clear-mov-filters':
        ui.tab['/movimientos'] = 'all';
        ui.movSearch = '';
        renderView({ preserveScroll: true });
        break;
      case 'clear-customer-search':
        ui.search['/clientes'] = '';
        renderView({ preserveScroll: true });
        break;
      case 'report-period':
        if (REPORT_PERIODS.some((p) => p.key === target.dataset.period)) {
          ui.reportsPeriod = target.dataset.period;
          renderView({ preserveScroll: true });
        }
        break;
      case 'clear-audit-search':
        ui.auditSearch = '';
        renderView({ preserveScroll: true });
        break;
      default:
        break;
    }
  }

  /* ------------------------------------------------------------------------
     Arranque
     ------------------------------------------------------------------------ */
  const AUTO_REFRESH_MS = 45000;

  function init() {
    // El enlace “Saltar al contenido” no debe cambiar el hash de la SPA.
    document.addEventListener('click', (e) => {
      const link = e.target && e.target.closest ? e.target.closest('a.skip-link') : null;
      if (!link) return;
      e.preventDefault();
      const view = $('#view');
      const target = view || $('#login-email');
      if (target && typeof target.focus === 'function') target.focus();
    });

    window.addEventListener('hashchange', () => {
      const path = parseHash();
      if (!store.state || !path) return;
      if (!ROUTES[path]) {
        navigate('/inicio', { replace: true });
        return;
      }
      if (path === store.route) return;
      applyRoute(path, { animate: true });
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 1080) closeNav();
    });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden || !store.state) return;
      if (store.mutating || store.refreshing) return;
      const stale = !store.lastSync || (Date.now() - store.lastSync.getTime() > 120000);
      if (stale) refresh({ silent: true });
    });

    window.setInterval(() => {
      if (!store.state || document.hidden || store.mutating || store.refreshing) return;
      if ($('#modal-root dialog[open]')) return;
      const active = document.activeElement;
      if (active && active.closest && active.closest('#view') && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) return;
      refresh({ silent: true });
    }, AUTO_REFRESH_MS);

    renderLogin();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
