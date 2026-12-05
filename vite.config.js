import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// `npm run dev`: функции из /api работают прямо в dev-сервере, как на Vercel.
// Без SUPABASE_SECRET_KEY данные живут в памяти (демо-каталог и заявки), без BOT_TOKEN сообщения бота печатаются в консоль.
function apiDev() {
  return {
    name: 'api-dev',
    apply: 'serve',
    configureServer(server) {
      if (process.env.VITEST) return;
      process.env.DEV_API = '1';
      if (!process.env.SUPABASE_SECRET_KEY) process.env.STORE = 'memory';
      if (!process.env.BOT_TOKEN) process.env.ADMIN_ID ||= '1'; // сообщения «кондитеру» тоже видны в консоли
      console.log(`\n  API: /api/* · данные: ${process.env.STORE === 'memory' ? 'в памяти (демо)' : 'Supabase'}`);
      if (process.env.BOT_TOKEN && process.env.BOT_POLLING === '1') {
        server.ssrLoadModule('/scripts/dev-bot.js').then((m) => m.startPolling(), (e) => console.error('dev-bot:', e.message));
      }

      server.middlewares.use(async (req, res, next) => {
        const name = req.url.match(/^\/api\/(\w+)(?:\?|$)/)?.[1];
        if (!name) return next();
        try {
          const mod = await server.ssrLoadModule(`/api/${name}.js`);
          const handler = mod[req.method];
          if (!handler) return next();
          const chunks = [];
          for await (const c of req) chunks.push(c);
          const hasBody = !['GET', 'HEAD'].includes(req.method);
          const request = new Request(new URL(req.url, 'http://localhost'), {
            method: req.method,
            headers: Object.entries(req.headers).filter(([, v]) => typeof v === 'string'),
            body: hasBody ? Buffer.concat(chunks) : undefined,
          });
          const response = await handler(request);
          res.statusCode = response.status;
          response.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(Buffer.from(await response.arrayBuffer()));
        } catch (e) {
          console.error(`/api/${name}:`, e);
          res.statusCode = 500;
          res.end(JSON.stringify({ error: 'server', message: e.message }));
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  // серверные переменные из .env.local тоже нужны функциям /api
  for (const [k, v] of Object.entries(loadEnv(mode, process.cwd(), ''))) process.env[k] ??= v;
  return {
    plugins: [react(), apiDev()],
    build: { outDir: 'dist', target: 'es2019' },
  };
});
