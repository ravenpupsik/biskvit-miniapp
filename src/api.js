import { initData } from './tg.js';

const SB_URL = import.meta.env.VITE_SUPABASE_URL;
const SB_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

// Каталог читаем прямо из Supabase публичным ключом (RLS отдаёт только не скрытые торты)
export async function loadCakes() {
  const cols = 'id,name,description,price,category,ready_days,sold_by_weight,photo_url,sort';
  const r = await fetch(`${SB_URL}/rest/v1/cakes?select=${cols}&order=sort.asc,id.asc`, {
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` },
  });
  if (!r.ok) throw new Error('Не удалось загрузить каталог');
  return r.json();
}

async function call(path, init) {
  let r;
  try {
    r = await fetch(path, { ...init, headers: { ...(init.headers || {}), 'X-Init-Data': initData() } });
  } catch {
    throw new Error('Нет связи. Проверьте интернет и попробуйте ещё раз.');
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.message || 'Что-то пошло не так, попробуйте ещё раз');
  return data;
}

export const sendOrder = (body) =>
  call('/api/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export const uploadPhoto = (blob) =>
  call('/api/upload', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: blob });

// сжимаем фото в браузере: до 1600 px по длинной стороне, JPEG
export async function compressImage(file, max = 1600, quality = 0.85) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(file));
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').drawImage(bmp, 0, 0, w, h);
  let q = quality, blob;
  do {
    blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', q));
    q -= 0.15;
  } while (blob.size > 3.8 * 1024 * 1024 && q > 0.3);
  return blob;
}
