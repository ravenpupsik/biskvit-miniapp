// Память вместо Supabase для тестов
export function memStore() {
  const cakes = [
    { id: 4, name: 'Шоколадный глянец', price: 12500, category: 'Муссовые', ready_days: 0, sold_by_weight: true, hidden: false },
    { id: 6, name: 'Медовик', price: 9800, category: 'Бисквитные', ready_days: 2, sold_by_weight: true, hidden: false },
    { id: 8, name: 'Бенто клубничный', price: 6500, category: 'Бенто', ready_days: 0, sold_by_weight: false, hidden: false },
    { id: 10, name: 'Скрытый', price: 5000, category: 'Бенто', ready_days: 0, sold_by_weight: true, hidden: true },
  ];
  const orders = [];
  const files = new Map();
  return {
    cakes, orders, files,
    getCake: async (id) => cakes.find((c) => c.id === id) || null,
    listCakes: async () => cakes,
    toggleCake: async (id) => {
      const c = cakes.find((x) => x.id === id);
      if (!c) return null;
      c.hidden = !c.hidden;
      return c;
    },
    insertOrder: async (row) => {
      const o = { id: orders.length + 1, admin_message_id: null, ...row };
      orders.push(o);
      return { ...o };
    },
    setAdminMessage: async (id, mid) => { orders.find((o) => o.id === id).admin_message_id = mid; },
    getOrder: async (id) => orders.find((o) => o.id === id) || null,
    transition: async (id, from, to) => {
      const o = orders.find((x) => x.id === id && x.status === from);
      if (!o) return null;
      o.status = to;
      return { ...o };
    },
    listOrders: async (status) => orders.filter((o) => !status || o.status === status).slice().reverse(),
    uploadReference: async (p, b) => files.set(p, b),
    downloadReference: async (p) => files.get(p) || null,
  };
}

// поддельный Telegram API: запоминает вызовы и отвечает «ок»
export function fakeApi() {
  const calls = [];
  let mid = 100;
  const transformer = async (prev, method, payload) => {
    calls.push({ method, payload });
    const result =
      method === 'getMe' ? { id: 1, is_bot: true, first_name: 'Бисквит', username: 'biskvit_bot' }
      : method.startsWith('send') ? { message_id: ++mid, chat: { id: payload.chat_id }, date: 0 }
      : true;
    return { ok: true, result };
  };
  return { calls, transformer };
}
