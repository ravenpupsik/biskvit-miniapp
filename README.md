# Radjabov Mobile — Telegram Mini App (демо)

Каталог оригинальных iPhone для пяти магазинов Radjabov Mobile: выбор города, карточка модели, Trade-In и заявка в WhatsApp.

Стек тот же: Vite + React, деплой на Vercel (`biskvit-miniapp`). Бэкенд, корзина и оплата не входят в демо. Серверные функции `/api` от предыдущего мини-аппа оставлены, чтобы вебхук бота не сломать; клиент к Supabase больше не обращается.

## Экраны

1. **Город** — только при первом запуске, запоминается в `localStorage`. Сменить можно чипом в шапке каталога.
2. **Каталог** — линейки iPhone и сетка моделей, цена «от …» и наличие в выбранном городе.
3. **Карточка** — память, SIM/eSIM, цвет, наличие, ссылка Trade-In и кнопка «Купить в WhatsApp».
4. **Trade-In** — нижняя панель: модель, память, состояние, отправка в WhatsApp.

## Данные

Каталог лежит в `public/catalog.json`. Загрузчик — `src/catalog.js` (`CATALOG_URL`); позже его можно заменить на Google-таблицу.

Модели, адреса магазинов и реальные WhatsApp-номера взяты с [radjabovmobile.kz](https://www.radjabovmobile.kz/). На странице прайса числовых цен нет (только «уточняйте в филиале»), наличие по городам сайт тоже не публикует — поэтому цены и наличие в JSON помечены как `example: true`.

Демо-номер WhatsApp задаётся одной строкой в `src/config.js` (`DEMO_WHATSAPP`). Реальные номера городов лежат в JSON в поле `realWhatsapp` и пока не используются.

Тема берётся из `Telegram.WebApp.colorScheme` (вне Telegram — `?theme=light|dark` или `prefers-color-scheme`).

## Запуск

```bash
npm install
npm run dev        # http://localhost:5173
npm run build && npm run preview
```
