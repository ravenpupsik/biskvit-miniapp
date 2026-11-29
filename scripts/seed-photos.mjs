// Одноразово: конвертирует фото в WebP 800×800 и грузит в бакет cakes/demo/ (временная политика anon insert)
import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
const URL_ = process.env.SB_URL, KEY = process.env.SB_KEY;
const files = ['chocolate_glaze','berry_cloud','medovik','pistachio','bento','mousse_vanilla'];
for (const f of files) {
  const buf = await sharp(await readFile(`/workspace/cake/ref/photos/${f}.jpg`)).resize(800, 800, { fit: 'cover' }).webp({ quality: 80 }).toBuffer();
  const r = await fetch(`${URL_}/storage/v1/object/cakes/demo/${f}.webp`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'image/webp', 'x-upsert': 'false' }, body: buf });
  console.log(f, buf.length, r.status, (await r.text()).slice(0, 120));
}
