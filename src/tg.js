// Обёртка над Telegram.WebApp. Вне Telegram (браузер, скриншоты) включается заглушка:
// MainButton рисуется в странице, тема берётся из ?theme=light|dark.
const real = window.Telegram?.WebApp;
export const inTelegram = !!(real && real.initData);
export const tg = real || {};

const query = new URLSearchParams(location.search);

export const PALETTE = {
  dark: { bg: '#0E0E10', main: '#D9A066', mainText: '#1A1208', mainOff: '#3A3020', mainOffText: '#8E7A5C' },
  light: { bg: '#F4F2EE', main: '#1C1C1E', mainText: '#FFFFFF', mainOff: '#D8D4CE', mainOffText: '#8E8E93' },
};

export function currentScheme() {
  const q = query.get('theme');
  if (q === 'light' || q === 'dark') return q;
  if (inTelegram) return tg.colorScheme === 'light' ? 'light' : 'dark';
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function initTelegram() {
  if (!inTelegram) return;
  try {
    tg.ready();
    tg.expand();
    tg.disableVerticalSwipes?.();
  } catch {}
}

export function applyChrome(scheme) {
  const bg = PALETTE[scheme].bg;
  document.documentElement.dataset.theme = scheme;
  document.documentElement.style.background = bg;
  if (!inTelegram) return;
  try {
    tg.setHeaderColor?.(bg);
    tg.setBackgroundColor?.(bg);
    tg.setBottomBarColor?.(bg);
  } catch {}
}

export function onThemeChanged(cb) {
  if (!inTelegram) return () => {};
  const h = () => cb(currentScheme());
  tg.onEvent('themeChanged', h);
  return () => tg.offEvent('themeChanged', h);
}

export const initData = () => (inTelegram ? tg.initData : '');

export const tgUser = () => (inTelegram ? tg.initDataUnsafe?.user || null : null);

export const canRequestContact = () => inTelegram && typeof tg.requestContact === 'function';

// Телефон из Telegram: спрашиваем разрешение поделиться контактом.
// null — отказался или старый клиент не вернул номер (тогда номер вводят вручную).
export function requestPhone() {
  if (!canRequestContact()) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      tg.requestContact((ok, res) => resolve(ok ? res?.responseUnsafe?.contact?.phone_number || null : null));
    } catch {
      resolve(null);
    }
  });
}

export function openLink(url) {
  if (inTelegram && tg.openLink) {
    try {
      return tg.openLink(url);
    } catch {}
  }
  window.open(url, '_blank', 'noopener');
}

export function haptic(kind = 'select') {
  if (!inTelegram) return;
  try {
    if (kind === 'select') tg.HapticFeedback?.selectionChanged();
    else tg.HapticFeedback?.notificationOccurred(kind);
  } catch {}
}

export function alert(msg) {
  if (inTelegram && tg.showAlert) {
    try {
      return tg.showAlert(msg);
    } catch {}
  }
  window.alert(msg);
}
