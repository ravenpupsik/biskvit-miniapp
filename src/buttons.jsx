import { useEffect, useRef, useSyncExternalStore } from 'react';
import { tg, inTelegram, PALETTE } from './tg.js';

// --- состояние кнопок для заглушки вне Telegram ---
let stub = { main: null, back: false };
const subs = new Set();
const setStub = (patch) => {
  stub = { ...stub, ...patch };
  subs.forEach((f) => f());
};
const useStub = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => stub);

// Нижняя кнопка: родная MainButton Telegram
export function useMainButton({ text, visible = true, enabled = true, progress = false, onClick, scheme }) {
  const cb = useRef(onClick);
  cb.current = onClick;

  useEffect(() => {
    const p = PALETTE[scheme];
    if (!inTelegram) {
      setStub({ main: visible ? { text, enabled, progress, p } : null });
      return;
    }
    const mb = tg.MainButton;
    if (!visible) {
      mb.hide();
      return;
    }
    mb.setParams({
      text,
      color: enabled ? p.main : p.mainOff,
      text_color: enabled ? p.mainText : p.mainOffText,
      is_active: enabled,
      is_visible: true,
    });
    if (progress) mb.showProgress(false);
    else mb.hideProgress();
  }, [text, visible, enabled, progress, scheme]);

  useEffect(() => {
    const h = () => cb.current?.();
    if (inTelegram) {
      tg.MainButton.onClick(h);
      return () => tg.MainButton.offClick(h);
    }
    stubClick = h;
    return () => {
      if (stubClick === h) stubClick = null;
    };
  }, []);

  useEffect(
    () => () => {
      if (inTelegram) tg.MainButton.hide();
      else setStub({ main: null });
    },
    []
  );
}
let stubClick = null;

// Кнопка «Назад»: родная BackButton Telegram
export function useBackButton(onBack) {
  const cb = useRef(onBack);
  cb.current = onBack;
  const on = !!onBack;
  useEffect(() => {
    if (!on) return;
    const h = () => cb.current?.();
    if (inTelegram) {
      tg.BackButton.show();
      tg.BackButton.onClick(h);
      return () => {
        tg.BackButton.offClick(h);
        tg.BackButton.hide();
      };
    }
    setStub({ back: true });
    const key = (e) => e.key === 'Escape' && h();
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      setStub({ back: false });
    };
  }, [on]);
}

// Вне Telegram рисуем кнопку в странице, чтобы можно было пройти сценарий в браузере
export function StubMainButton() {
  const s = useStub();
  if (inTelegram || !s.main) return null;
  const { text, enabled, progress, p } = s.main;
  return (
    <div className="stub-mb">
      <button
        disabled={!enabled}
        onClick={() => enabled && stubClick?.()}
        style={{ background: enabled ? p.main : p.mainOff, color: enabled ? p.mainText : p.mainOffText }}
      >
        {progress ? '…' : text}
      </button>
    </div>
  );
}
