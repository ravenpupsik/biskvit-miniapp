// Хранилище в памяти с тем же интерфейсом, что supabaseStore: для тестов и локального запуска без Supabase.
export function memoryStore({ cakes = [], orders = [], blocks = [] } = {}) {
  const files = new Map();
  const states = new Map();
  let cakeSeq = Math.max(0, ...cakes.map((c) => c.id || 0));
  let orderSeq = Math.max(0, ...orders.map((o) => o.id || 0));
  for (const o of orders) o.id ??= ++orderSeq;
  const copy = (x) => (x ? { ...x } : null);
  const liveCake = (id) => cakes.find((c) => c.id === id && !c.deleted);
  const bySort = (a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.id - b.id;

  return {
    cakes, orders, blocks, files, states,

    getCake: async (id) => copy(liveCake(id)),
    listCakes: async ({ visible = false } = {}) =>
      cakes.filter((c) => !c.deleted && !(visible && c.hidden)).sort(bySort).map(copy),
    insertCake: async (row) => {
      const c = { id: ++cakeSeq, description: null, hidden: false, deleted: false, sort: (cakeSeq + 1) * 10, ...row };
      cakes.push(c);
      return copy(c);
    },
    updateCake: async (id, patch) => {
      const c = liveCake(id);
      if (!c) return null;
      Object.assign(c, patch);
      return copy(c);
    },
    // в памяти отдаём фото как data URL — его можно сразу показать в мини-аппе
    uploadCakePhoto: async (path, buf, type = 'image/jpeg') => {
      files.set(`cakes/${path}`, buf);
      return `data:${type};base64,${Buffer.from(buf).toString('base64')}`;
    },

    listBlocks: async () => blocks.map(copy),
    toggleBlock: async (day, slot) => {
      const i = blocks.findIndex((b) => b.day === day && b.slot === slot);
      if (i >= 0) {
        blocks.splice(i, 1);
        return false;
      }
      blocks.push({ day, slot });
      return true;
    },

    insertOrder: async (row) => {
      const o = { id: ++orderSeq, admin_message_id: null, created_at: new Date().toISOString(), ...row };
      orders.push(o);
      return copy(o);
    },
    setAdminMessage: async (id, mid) => {
      const o = orders.find((x) => x.id === id);
      if (o) o.admin_message_id = mid;
    },
    getOrder: async (id) => copy(orders.find((o) => o.id === id)),
    updateOrder: async (id, patch) => {
      const o = orders.find((x) => x.id === id);
      if (!o) return null;
      Object.assign(o, patch);
      return copy(o);
    },
    // атомарно: меняем статус, только если он всё ещё один из from
    transition: async (id, from, to, patch = {}) => {
      const o = orders.find((x) => x.id === id && [].concat(from).includes(x.status));
      if (!o) return null;
      Object.assign(o, patch, { status: to });
      return copy(o);
    },
    listOrders: async (status, limit = 20) =>
      orders.filter((o) => !status || o.status === status).slice().reverse().slice(0, limit).map(copy),
    clearOrders: async () => {
      const n = orders.length;
      orders.length = 0;
      return n;
    },

    getState: async (chatId) => states.get(String(chatId)) || null,
    setState: async (chatId, state) => {
      if (state) states.set(String(chatId), state);
      else states.delete(String(chatId));
    },

    uploadReference: async (p, b) => files.set(p, b),
    downloadReference: async (p) => files.get(p) || null,
  };
}
