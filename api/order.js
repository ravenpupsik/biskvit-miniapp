import { json, methodNotAllowed, shop } from './_lib/env.js';
import { authorize } from './_lib/request.js';
import { supabaseStore } from './_lib/store.js';
import { submitOrder, BadRequest } from './_lib/order.js';

export function GET() {
  return methodNotAllowed(['POST']);
}

export async function POST(request) {
  const auth = authorize(request);
  if (auth.error) return auth.error;
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'bad_request', message: 'Некорректные данные' }, 400);
  }
  try {
    const { order, notes } = await submitOrder({
      body,
      user: auth.user,
      store: supabaseStore(),
      api: auth.api,
      adminId: process.env.ADMIN_ID,
    });
    return json({ id: order.id, price: order.price, address: shop().address, notes });
  } catch (e) {
    if (e instanceof BadRequest) return json({ error: 'bad_request', message: e.message }, 400);
    console.error('order error', e);
    return json({ error: 'server', message: 'Не получилось сохранить заявку, попробуйте ещё раз' }, 500);
  }
}
