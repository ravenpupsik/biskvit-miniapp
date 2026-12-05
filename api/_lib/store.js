import { supabaseAdmin, memoryMode } from './env.js';
import { memoryStore } from './memstore.js';
import { demoCakes, demoOrders } from './seed.js';

// Supabase на Vercel; в памяти — при локальном запуске без ключей (STORE=memory)
export function getStore() {
  if (!memoryMode()) return supabaseStore();
  if (!globalThis.__biskvitStore) {
    const cakes = demoCakes();
    globalThis.__biskvitStore = memoryStore({ cakes, orders: demoOrders(cakes, Number(process.env.ADMIN_ID) || 1) });
  }
  return globalThis.__biskvitStore;
}

// Доступ к базе через секретный ключ (только на сервере)
export function supabaseStore(sb = supabaseAdmin()) {
  const one = async (q) => {
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data;
  };
  return {
    getCake: (id) => one(sb.from('cakes').select('*').eq('id', id).eq('deleted', false).maybeSingle()),
    listCakes({ visible = false } = {}) {
      let q = sb.from('cakes').select('*').eq('deleted', false).order('sort').order('id');
      if (visible) q = q.eq('hidden', false);
      return one(q);
    },
    insertCake: (row) => one(sb.from('cakes').insert(row).select().single()),
    updateCake: (id, patch) => one(sb.from('cakes').update(patch).eq('id', id).eq('deleted', false).select().maybeSingle()),
    async uploadCakePhoto(path, buf, contentType = 'image/jpeg') {
      const { error } = await sb.storage.from('cakes').upload(path, buf, { contentType, upsert: false });
      if (error) throw new Error(error.message);
      return sb.storage.from('cakes').getPublicUrl(path).data.publicUrl;
    },

    listBlocks: () => one(sb.from('pickup_blocks').select('day,slot')),
    async toggleBlock(day, slot) {
      const found = await one(sb.from('pickup_blocks').select('day').eq('day', day).eq('slot', slot).maybeSingle());
      if (found) {
        await one(sb.from('pickup_blocks').delete().eq('day', day).eq('slot', slot));
        return false;
      }
      await one(sb.from('pickup_blocks').insert({ day, slot }));
      return true;
    },

    insertOrder: (row) => one(sb.from('orders').insert(row).select().single()),
    setAdminMessage: (id, mid) => one(sb.from('orders').update({ admin_message_id: mid }).eq('id', id)),
    getOrder: (id) => one(sb.from('orders').select('*').eq('id', id).maybeSingle()),
    updateOrder: (id, patch) => one(sb.from('orders').update(patch).eq('id', id).select().maybeSingle()),
    // атомарно: меняем статус, только если он всё ещё один из from
    transition: (id, from, to, patch = {}) =>
      one(sb.from('orders').update({ ...patch, status: to }).eq('id', id).in('status', [].concat(from)).select().maybeSingle()),
    listOrders(status, limit = 20) {
      let q = sb.from('orders').select('*').order('id', { ascending: false }).limit(limit);
      if (status) q = q.eq('status', status);
      return one(q);
    },
    async clearOrders() {
      const rows = await one(sb.from('orders').delete().gte('id', 0).select('id'));
      return rows.length;
    },

    async getState(chatId) {
      const row = await one(sb.from('admin_state').select('state').eq('chat_id', chatId).maybeSingle());
      return row?.state || null;
    },
    setState: (chatId, state) =>
      state
        ? one(sb.from('admin_state').upsert({ chat_id: chatId, state, updated_at: new Date().toISOString() }))
        : one(sb.from('admin_state').delete().eq('chat_id', chatId)),

    async uploadReference(path, buf, contentType) {
      const { error } = await sb.storage.from('references').upload(path, buf, { contentType, upsert: false });
      if (error) throw new Error(error.message);
    },
    async downloadReference(path) {
      const { data, error } = await sb.storage.from('references').download(path);
      if (error || !data) return null;
      return Buffer.from(await data.arrayBuffer());
    },
  };
}
