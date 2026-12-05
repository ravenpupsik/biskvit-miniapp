import { json, missingEnv, shop, methodNotAllowed } from './_lib/env.js';
import { getStore } from './_lib/store.js';
import { dateKey, shopNow } from '../shared/rules.js';

const CAKE_FIELDS = ['id', 'name', 'description', 'price', 'category', 'ready_days', 'sold_by_weight', 'photo_url', 'sort'];

// GET /api/catalog — видимые торты, закрытые дни/интервалы и данные кондитерской для мини-аппа
export async function GET() {
  const miss = missingEnv(['SUPABASE_SECRET_KEY']);
  if (miss) return miss;
  try {
    const store = getStore();
    const [cakes, blocks] = await Promise.all([store.listCakes({ visible: true }), store.listBlocks()]);
    const today = dateKey(shopNow());
    const { name, city, address, hours, phone, twoGisUrl, logoUrl, customFromPrice } = shop();
    const body = {
      cakes: cakes.map((c) => Object.fromEntries(CAKE_FIELDS.map((k) => [k, c[k] ?? null]))),
      blocks: blocks.filter((b) => b.day === '*' || b.day >= today).map(({ day, slot }) => ({ day, slot })),
      shop: { name, city, address, hours, phone, twoGisUrl, logoUrl, customFromPrice },
    };
    // короткий кэш на CDN: правки кондитера в боте видны в течение ~10 секунд
    return new Response(JSON.stringify(body), {
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'public, max-age=0, s-maxage=10, stale-while-revalidate=30',
      },
    });
  } catch (e) {
    console.error('catalog error', e.message);
    return json({ error: 'server', message: 'Не удалось загрузить каталог' }, 500);
  }
}

export const POST = () => methodNotAllowed(['GET']);
