import { InlineKeyboard, InputFile } from 'grammy';
import { dayLabelFull, money } from '../../shared/rules.js';
import { STATUS, REJECT_REASONS, adminText, adminKb, rejectKb, clientMessage, parseMoney, prepayOf } from './texts.js';

// новая → принята (сумма, предоплата) → предоплата получена → готов к выдаче → выдан; отклонить можно до предоплаты
const STEPS = {
  pp: { from: 'accepted', to: 'paid', patch: () => ({ paid_at: new Date().toISOString() }), done: 'Предоплата отмечена' },
  rdy: { from: 'paid', to: 'ready', patch: () => ({}), done: 'Клиенту отправлено: готов к выдаче' },
  done: { from: 'ready', to: 'done', patch: () => ({}), done: 'Заказ выдан' },
};
const REJECTABLE = ['new', 'accepted'];

const FILTERS = {
  all: { label: 'Все', status: null },
  new: { label: '🆕 Новые', status: 'new' },
  acc: { label: '✅ Принятые', status: 'accepted' },
  paid: { label: '💳 В работе', status: 'paid' },
  rdy: { label: '🎉 Готовые', status: 'ready' },
  done: { label: '📦 Выданные', status: 'done' },
  rej: { label: '❌ Отклонённые', status: 'rejected' },
};

export function registerOrders(h, { store, adminId, S, P, isAdmin, onlyAdmin, steps, setState, clearState }) {
  // кнопка нажата на самой карточке заявки (а не на напоминании или вопросе о сумме)
  const onCard = (ctx, o) =>
    !!ctx.callbackQuery && isAdmin(ctx) && !ctx.match?.[0]?.startsWith('paid_') &&
    (!o.admin_message_id || ctx.callbackQuery.message?.message_id === o.admin_message_id);

  async function refreshCard(ctx, o, reply_markup = adminKb(o)) {
    const caption = adminText(o);
    try {
      if (onCard(ctx, o)) {
        if (ctx.callbackQuery.message?.photo) await ctx.editMessageCaption({ caption, reply_markup });
        else await ctx.editMessageText(caption, { reply_markup });
      } else if (o.admin_message_id) {
        // карточка с фото-примером — подпись к фото, иначе текст (если фото не загрузилось, карточка текстовая)
        const asCaption = () => ctx.api.editMessageCaption(adminId, o.admin_message_id, { caption, reply_markup });
        const asText = () => ctx.api.editMessageText(adminId, o.admin_message_id, caption, { reply_markup });
        await (o.photo_path ? asCaption() : asText()).catch(() => (o.photo_path ? asText() : asCaption()));
      }
    } catch {}
  }

  async function notifyClient(ctx, o) {
    const msg = clientMessage(o, S, P);
    if (!msg) return;
    try {
      await ctx.api.sendMessage(o.tg_user_id, msg.text, { reply_markup: msg.reply_markup });
    } catch (e) {
      await ctx.api.sendMessage(adminId, `Клиенту не дошло сообщение по заявке №${o.id} (возможно, он заблокировал бота): ${e.description || e.message}`);
    }
  }

  // заявку уже кто-то сдвинул (двойное нажатие, старая кнопка) — показываем актуальный статус
  async function stale(ctx, id) {
    const o = await store.getOrder(id);
    const text = o ? `Статус уже: ${STATUS[o.status]?.ru || o.status}` : 'Заявка не найдена';
    if (ctx.callbackQuery) await ctx.answerCallbackQuery({ text });
    else await ctx.reply(`Заявка №${id}: ${text.toLowerCase()}`);
    if (o) await refreshCard(ctx, o);
  }

  // --- Принять: спрашиваем итоговую сумму (по умолчанию — расчётная) ---
  h.callbackQuery(/^acc_(\d+)$/, onlyAdmin(async (ctx) => {
    const id = Number(ctx.match[1]);
    const o = await store.getOrder(id);
    if (o?.status !== 'new') return stale(ctx, id);
    await ctx.answerCallbackQuery();
    await setState(ctx, { step: 'final', orderId: id });
    const kb = new InlineKeyboard();
    if (o.price) kb.text(`✅ Оставить ${money(o.price)}`, `acck_${id}`).row();
    kb.text('Отмена', 'accx');
    await ctx.reply(
      [
        `Итоговая сумма по заявке №${id} (${o.name})?`,
        o.price
          ? `Расчётная — ${money(o.price)}. Нажмите кнопку, чтобы оставить её, или напишите другую сумму числом.`
          : 'Напишите сумму числом, например 25000.',
        `Клиент получит сумму, предоплату ${P.prepayPercent}% и реквизиты Kaspi.`,
      ].join('\n'),
      { reply_markup: kb }
    );
  }));

  async function accept(ctx, id, sum) {
    const o = await store.transition(id, 'new', 'accepted', { final_price: sum, prepay: prepayOf(sum, P) });
    await clearState(ctx);
    if (!o) {
      await stale(ctx, id);
      return null;
    }
    await refreshCard(ctx, o);
    await notifyClient(ctx, o);
    return o;
  }
  const acceptedText = (o) => `✅ Заявка №${o.id} принята: ${money(o.final_price)}, предоплата ${money(o.prepay)}. Клиенту отправлены реквизиты Kaspi.`;

  h.callbackQuery(/^acck_(\d+)$/, onlyAdmin(async (ctx) => {
    const id = Number(ctx.match[1]);
    const cur = await store.getOrder(id);
    if (!cur?.price) return stale(ctx, id);
    const o = await accept(ctx, id, cur.price);
    if (!o) return;
    await ctx.answerCallbackQuery({ text: 'Заявка принята' });
    await ctx.editMessageText(acceptedText(o)).catch(() => {});
  }));

  h.callbackQuery('accx', onlyAdmin(async (ctx) => {
    await clearState(ctx);
    await ctx.answerCallbackQuery();
    await ctx.editMessageText('Отменено, заявка осталась новой.').catch(() => {});
  }));

  steps.final = async (ctx, st) => {
    const sum = parseMoney(ctx.message.text);
    if (!sum) return ctx.reply('Нужна сумма числом, например 18750. /cancel — отмена');
    const o = await accept(ctx, st.orderId, sum);
    if (o) await ctx.reply(acceptedText(o));
  };

  // --- клиент: «Я оплатил» ---
  h.callbackQuery(/^paid_(\d+)$/, async (ctx) => {
    const id = Number(ctx.match[1]);
    const o = await store.getOrder(id);
    if (!o || String(o.tg_user_id) !== String(ctx.from.id)) return ctx.answerCallbackQuery({ text: 'Заявка не найдена' });
    if (o.status !== 'accepted') {
      await ctx.editMessageReplyMarkup().catch(() => {});
      return ctx.answerCallbackQuery({ text: o.status === 'rejected' ? 'Заявка отклонена' : 'Оплата уже подтверждена 👍' });
    }
    if (o.client_paid_at) return ctx.answerCallbackQuery({ text: 'Уже передали кондитеру — он проверит оплату' });
    const upd = await store.updateOrder(id, { client_paid_at: new Date().toISOString() });
    await ctx.answerCallbackQuery({ text: 'Спасибо! Передали кондитеру' });
    await ctx.editMessageReplyMarkup().catch(() => {});
    await ctx.reply('Спасибо! Кондитер проверит поступление и подтвердит предоплату сообщением.');
    await ctx.api.sendMessage(
      adminId,
      `💳 ${o.name} сообщил(а) об оплате по заявке №${id}.\nПредоплата: ${money(o.prepay)} — проверьте поступление в Kaspi.`,
      { reply_markup: new InlineKeyboard().text('💳 Предоплата получена', `pp_${id}`) }
    );
    await refreshCard(ctx, upd);
  });

  // --- статусы: предоплата получена → готов к выдаче → выдан ---
  h.callbackQuery(/^(pp|rdy|done)_(\d+)$/, onlyAdmin(async (ctx) => {
    const step = STEPS[ctx.match[1]];
    const id = Number(ctx.match[2]);
    const o = await store.transition(id, step.from, step.to, step.patch());
    if (!o) return stale(ctx, id);
    await ctx.answerCallbackQuery({ text: step.done });
    if (!onCard(ctx, o)) await ctx.editMessageReplyMarkup().catch(() => {}); // кнопка из напоминания
    await refreshCard(ctx, o);
    await notifyClient(ctx, o);
  }));

  // --- Отклонить: выбор причины ---
  h.callbackQuery(/^rej_(\d+)$/, onlyAdmin(async (ctx) => {
    const id = Number(ctx.match[1]);
    const o = await store.getOrder(id);
    if (!o || !REJECTABLE.includes(o.status)) return stale(ctx, id);
    await ctx.answerCallbackQuery({ text: 'Выберите причину — её получит клиент' });
    await refreshCard(ctx, o, rejectKb(o));
  }));

  h.callbackQuery(/^back_(\d+)$/, onlyAdmin(async (ctx) => {
    const o = await store.getOrder(Number(ctx.match[1]));
    await ctx.answerCallbackQuery();
    if (o) await refreshCard(ctx, o);
  }));

  async function reject(ctx, id, reason) {
    const o = await store.transition(id, REJECTABLE, 'rejected', { reject_reason: reason });
    await clearState(ctx);
    if (!o) {
      await stale(ctx, id);
      return null;
    }
    await refreshCard(ctx, o);
    await notifyClient(ctx, o);
    return o;
  }

  h.callbackQuery(/^rjr_(\d+)_(slot|cake|other)$/, onlyAdmin(async (ctx) => {
    const id = Number(ctx.match[1]);
    const kind = ctx.match[2];
    if (kind === 'other') {
      const o = await store.getOrder(id);
      if (!o || !REJECTABLE.includes(o.status)) return stale(ctx, id);
      await ctx.answerCallbackQuery();
      await setState(ctx, { step: 'reason', orderId: id });
      return ctx.reply(`Напишите причину отказа по заявке №${id} одним сообщением — клиент получит её в вежливом письме.\n/cancel — отмена`);
    }
    if (await reject(ctx, id, REJECT_REASONS[kind])) await ctx.answerCallbackQuery({ text: 'Заявка отклонена, клиенту отправлено сообщение' });
  }));

  steps.reason = async (ctx, st) => {
    const text = ctx.message.text?.trim().replace(/[.!\s]+$/, '');
    if (!text || text.length > 300) return ctx.reply('Напишите причину текстом, до 300 символов. /cancel — отмена');
    const o = await reject(ctx, st.orderId, text);
    if (o) await ctx.reply(`❌ Заявка №${o.id} отклонена, клиенту отправлено сообщение.`);
  };

  // --- /orders: список, фильтры, открыть карточку ---
  async function ordersView(key) {
    const k = FILTERS[key] ? key : 'all';
    const f = FILTERS[k];
    const list = await store.listOrders(f.status, 20);
    const lines = list.map((o) => {
      const what = o.type === 'custom' ? '🎨 на заказ' : o.cake_name;
      return `${STATUS[o.status]?.icon || ''} №${o.id} · ${what} · ${o.name} · ${dayLabelFull(o.pickup_date)} ${o.pickup_slot}`;
    });
    const text = `📋 Заявки: ${f.label} (последние ${list.length})\n\n${lines.join('\n') || 'Пока пусто'}${list.length ? '\n\nНажмите на номер, чтобы открыть карточку с кнопками.' : ''}`;
    const kb = new InlineKeyboard();
    list.slice(0, 8).forEach((o, i) => {
      kb.text(`${STATUS[o.status]?.icon || ''} №${o.id}`, `op_${o.id}`);
      if (i % 4 === 3) kb.row();
    });
    kb.row();
    Object.entries(FILTERS).forEach(([key2, v], i) => {
      kb.text(key2 === k ? `• ${v.label}` : v.label, `of_${key2}`);
      if (i % 3 === 2) kb.row();
    });
    return { text, kb };
  }

  h.command('orders', async (ctx) => {
    if (!isAdmin(ctx)) return;
    const v = await ordersView('all');
    await ctx.reply(v.text, { reply_markup: v.kb });
  });

  h.callbackQuery(/^of_(\w+)$/, onlyAdmin(async (ctx) => {
    await ctx.answerCallbackQuery();
    const v = await ordersView(ctx.match[1]);
    await ctx.editMessageText(v.text, { reply_markup: v.kb }).catch(() => {});
  }));

  // карточка заявки новым сообщением; дальнейшие статусы обновляют именно её
  h.callbackQuery(/^op_(\d+)$/, onlyAdmin(async (ctx) => {
    const o = await store.getOrder(Number(ctx.match[1]));
    if (!o) return ctx.answerCallbackQuery({ text: 'Заявка не найдена' });
    await ctx.answerCallbackQuery();
    const opts = { reply_markup: adminKb(o) };
    const photo = o.photo_path ? await store.downloadReference(o.photo_path) : null;
    const msg = photo
      ? await ctx.replyWithPhoto(new InputFile(photo, 'reference.jpg'), { caption: adminText(o), ...opts })
      : await ctx.reply(adminText(o), opts);
    await store.setAdminMessage(o.id, msg.message_id);
  }));
}
