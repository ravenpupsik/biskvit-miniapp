import { memoryStore } from '../api/_lib/memstore.js';

// Память вместо Supabase для тестов
export function memStore() {
  return memoryStore({
    cakes: [
      { id: 4, name: 'Шоколадный глянец', price: 12500, category: 'Муссовые', ready_days: 0, sold_by_weight: true, hidden: false, sort: 10 },
      { id: 6, name: 'Медовик', price: 9800, category: 'Бисквитные', ready_days: 2, sold_by_weight: true, hidden: false, sort: 20 },
      { id: 8, name: 'Бенто клубничный', price: 6500, category: 'Бенто', ready_days: 0, sold_by_weight: false, hidden: false, sort: 30 },
      { id: 10, name: 'Скрытый', price: 5000, category: 'Бенто', ready_days: 0, sold_by_weight: true, hidden: true, sort: 40 },
    ],
  });
}

// поддельный Telegram API: запоминает вызовы и отвечает «ок»
export function fakeApi() {
  const calls = [];
  let mid = 100;
  const transformer = async (prev, method, payload) => {
    calls.push({ method, payload });
    const result =
      method === 'getMe' ? { id: 1, is_bot: true, first_name: 'Бисквит', username: 'biskvit_bot' }
      : method === 'getFile' ? { file_id: payload.file_id, file_unique_id: 'u', file_path: 'photos/file_1.jpg' }
      : method.startsWith('send') ? { message_id: ++mid, chat: { id: payload.chat_id }, date: 0 }
      : true;
    return { ok: true, result };
  };
  return { calls, transformer };
}
