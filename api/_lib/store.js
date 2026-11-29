import { supabaseAdmin } from './env.js';

// Доступ к базе через service role (только на сервере). В тестах подменяется памятью.
export function supabaseStore(sb = supabaseAdmin()) {
  const one = async (q) => {
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data;
  };
  return {
    getCake: (id) => one(sb.from('cakes').select('*').eq('id', id).maybeSingle()),
    listCakes: () => one(sb.from('cakes').select('*').order('sort').order('id')),
    async toggleCake(id) {
      const cake = await this.getCake(id);
      if (!cake) return null;
      return one(sb.from('cakes').update({ hidden: !cake.hidden }).eq('id', id).select().single());
    },
    insertOrder: (row) => one(sb.from('orders').insert(row).select().single()),
    setAdminMessage: (id, mid) => one(sb.from('orders').update({ admin_message_id: mid }).eq('id', id)),
    getOrder: (id) => one(sb.from('orders').select('*').eq('id', id).maybeSingle()),
    // атомарно: меняем статус, только если он всё ещё «from»
    transition: (id, from, to) =>
      one(sb.from('orders').update({ status: to }).eq('id', id).eq('status', from).select().maybeSingle()),
    listOrders(status, limit = 20) {
      let q = sb.from('orders').select('*').order('id', { ascending: false }).limit(limit);
      if (status) q = q.eq('status', status);
      return one(q);
    },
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
