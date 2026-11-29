import { randomUUID } from 'node:crypto';
import { json, methodNotAllowed } from './_lib/env.js';
import { authorize } from './_lib/request.js';
import { supabaseStore } from './_lib/store.js';

const MAX = 4 * 1024 * 1024; // у Vercel лимит тела запроса 4.5 МБ
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export function GET() {
  return methodNotAllowed(['POST']);
}

// Тело запроса: сама картинка (JPEG после сжатия в мини-аппе), подпись Telegram в заголовке X-Init-Data
export async function POST(request) {
  const auth = authorize(request);
  if (auth.error) return auth.error;
  const type = (request.headers.get('content-type') || '').split(';')[0].trim();
  if (!TYPES.includes(type)) return json({ error: 'bad_request', message: 'Нужна картинка JPEG, PNG или WebP' }, 400);
  const buf = Buffer.from(await request.arrayBuffer());
  if (!buf.length) return json({ error: 'bad_request', message: 'Пустой файл' }, 400);
  if (buf.length > MAX) return json({ error: 'too_large', message: 'Фото больше 4 МБ' }, 413);
  const path = `${auth.user.id}/${randomUUID()}.jpg`;
  try {
    await supabaseStore().uploadReference(path, buf, type);
  } catch (e) {
    console.error('upload error', e.message);
    return json({ error: 'server', message: 'Не получилось загрузить фото' }, 500);
  }
  return json({ path });
}
