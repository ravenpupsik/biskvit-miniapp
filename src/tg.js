// Wrapper around Telegram.WebApp. Outside Telegram (browser, screenshots):
// theme comes from ?theme=light|dark or prefers-color-scheme.
const real = window.Telegram?.WebApp;
export const inTelegram = !!(real && real.initData);
export const tg = real || {};

const query = new URLSearchParams(location.search);

export const PALETTE = {
  dark: { bg: '#16181D', main: '#F2F2F4', mainText: '#16181D', mainOff: '#2A2E36', mainOffText: '#9A9CA3' },
  light: { bg: '#FFFFFF', main: '#272B35', mainText: '#FFFFFF', mainOff: '#E3E3E6', mainOffText: '#747474' },
};

export function currentScheme() {
  const q = query.get('theme');
  if (q === 'light' || q === 'dark') return q;
  if (inTelegram) return tg.colorScheme === 'light' ? 'light' : 'dark';
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function initTelegram() {
  if (!inTelegram) return;
  try {
    tg.ready();
    tg.expand();
    tg.disableVerticalSwipes?.();
    tg.MainButton?.hide?.();
    tg.SecondaryButton?.hide?.();
  } catch {}
}

export function applyChrome(scheme) {
  const bg = PALETTE[scheme].bg;
  document.documentElement.dataset.theme = scheme;
  document.documentElement.style.background = bg;
  document.body.style.background = bg;
  if (!inTelegram) return;
  try {
    tg.setHeaderColor?.(bg);
    tg.setBackgroundColor?.(bg);
    tg.setBottomBarColor?.(bg);
  } catch {}
}

export function onThemeChanged(cb) {
  const q = query.get('theme');
  if (q === 'light' || q === 'dark') return () => {};
  if (inTelegram) {
    const h = () => cb(currentScheme());
    tg.onEvent('themeChanged', h);
    return () => tg.offEvent('themeChanged', h);
  }
  const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
  if (!mq?.addEventListener) return () => {};
  const h = () => cb(currentScheme());
  mq.addEventListener('change', h);
  return () => mq.removeEventListener('change', h);
}

export const initData = () => (inTelegram ? tg.initData : '');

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

export function openLink(url) {
  if (inTelegram && tg.openLink) {
    try {
      tg.openLink(url);
      return;
    } catch {}
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export function openTelegramLink(url) {
  if (inTelegram && tg.openTelegramLink) {
    try {
      tg.openTelegramLink(url);
      return;
    } catch {}
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
