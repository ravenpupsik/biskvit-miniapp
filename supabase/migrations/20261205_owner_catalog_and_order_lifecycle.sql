-- Управление каталогом из бота, закрытые дни/интервалы, жизненный цикл заказа.
-- Выполнить один раз: Supabase → SQL Editor → вставить файл целиком → Run. Повторный запуск безопасен.

-- Товары: удаление из бота «мягкое», чтобы старые заявки не теряли ссылку на торт
alter table public.cakes add column if not exists deleted boolean not null default false;

-- Заявки: итоговая сумма, предоплата, отметки об оплате, причина отказа
alter table public.orders add column if not exists final_price integer;
alter table public.orders add column if not exists prepay integer;
alter table public.orders add column if not exists client_paid_at timestamptz;
alter table public.orders add column if not exists paid_at timestamptz;
alter table public.orders add column if not exists reject_reason text;

-- Новый статус «paid» (предоплата получена). Поддерживаем и check-ограничение, и enum.
do $$
declare
  r record;
  t regtype;
begin
  for r in
    select conname from pg_constraint
    where conrelid = 'public.orders'::regclass and contype = 'c' and pg_get_constraintdef(oid) ilike '%status%'
  loop
    execute format('alter table public.orders drop constraint %I', r.conname);
  end loop;

  select atttypid::regtype into t from pg_attribute where attrelid = 'public.orders'::regclass and attname = 'status';
  if exists (select 1 from pg_type where oid = t and typtype = 'e') then
    execute format('alter type %s add value if not exists %L', t, 'paid');
  else
    alter table public.orders add constraint orders_status_check
      check (status in ('new', 'accepted', 'paid', 'ready', 'done', 'rejected'));
  end if;
end $$;

-- Закрытые дни и интервалы. day: 'YYYY-MM-DD' или '*' (каждый день); slot: '12:00–14:00' или '*' (весь день)
create table if not exists public.pickup_blocks (
  day text not null,
  slot text not null,
  created_at timestamptz not null default now(),
  primary key (day, slot)
);
comment on table public.pickup_blocks is 'Закрытые для самовывоза дни/интервалы. Управляется командой /slots в боте.';

-- Пошаговые диалоги с кондитером в боте (/add, смена цены, сумма заказа, причина отказа)
create table if not exists public.admin_state (
  chat_id bigint primary key,
  state jsonb not null,
  updated_at timestamptz not null default now()
);

-- Доступ к новым таблицам — только с сервера (секретный ключ обходит RLS)
alter table public.pickup_blocks enable row level security;
alter table public.admin_state enable row level security;
