import { createContext, useContext, useEffect, useMemo, useState, useRef } from 'react';
import {
  initTelegram, applyChrome, currentScheme, onThemeChanged, haptic, alert, tgUser, canRequestContact, requestPhone, openLink,
} from './tg.js';
import { useMainButton, useBackButton, StubMainButton } from './buttons.jsx';
import { loadCatalog, sendOrder, uploadPhoto, compressImage } from './api.js';
import {
  WEIGHTS, CUSTOM_WEIGHTS, CATEGORIES, CUSTOM_MIN_DAYS, WISHES_MAX, NAME_MAX,
  pickupDays, slotOpen, activeSlots, price, money, readyLabel, cookHint, formatPhone, normalizePhone, cleanName, dayLabelFull,
  kg, unitPrice, calcLine,
} from '../shared/rules.js';
import { SHOP, fullAddress } from '../shared/config.js';

// данные кондитерской и закрытые слоты приходят с каталогом; до загрузки — из shared/config.js
const Catalog = createContext({ shop: SHOP, blocks: [] });
const useShop = () => useContext(Catalog).shop;

const WISHES_COUNTER_FROM = 400;
const wLabel = (cake, w) => (cake && !cake.sold_by_weight ? '1 шт' : kg(w));
const sumLabel = (cake, w) => (cake.sold_by_weight ? calcLine(cake.price, w) : money(cake.price));

function useNow() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export default function App() {
  const [scheme, setScheme] = useState(currentScheme);
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const cakes = catalog?.cakes || null;
  const [tab, setTab] = useState('catalog');
  const [filter, setFilter] = useState('Все');
  const [screen, setScreen] = useState({ name: 'catalog' });
  const scrollPos = useRef(0);

  useEffect(() => {
    initTelegram();
    return onThemeChanged(setScheme);
  }, []);
  useEffect(() => applyChrome(scheme), [scheme]);

  const fetchCakes = () => {
    setLoadError(null);
    loadCatalog().then(setCatalog, (e) => setLoadError(e.message));
  };
  useEffect(fetchCakes, []);
  const ctx = useMemo(() => ({ shop: { ...SHOP, ...catalog?.shop }, blocks: catalog?.blocks || [] }), [catalog]);

  const go = (next) => {
    if (screen.name === 'catalog') scrollPos.current = window.scrollY;
    setScreen(next);
    requestAnimationFrame(() => window.scrollTo(0, next.name === 'catalog' ? scrollPos.current : 0));
  };

  const cake = cakes?.find((c) => c.id === screen.cakeId);
  let body;
  if (screen.name === 'card' && cake)
    body = (
      <CakeScreen
        key={cake.id}
        scheme={scheme}
        cake={cake}
        cakes={cakes}
        initialWeight={screen.weight}
        onBack={() => go({ name: 'catalog' })}
        onOpen={(id) => go({ name: 'card', cakeId: id })}
        onOrder={(weight) => go({ name: 'order', cakeId: cake.id, weight })}
      />
    );
  else if (screen.name === 'order' && cake)
    body = (
      <OrderScreen
        scheme={scheme}
        cake={cake}
        weight={screen.weight}
        onBack={() => go({ name: 'card', cakeId: cake.id, weight: screen.weight })}
        onDone={(result) => go({ name: 'success', result })}
      />
    );
  else if (screen.name === 'success')
    body = <SuccessScreen scheme={scheme} result={screen.result} onClose={() => { setTab('catalog'); go({ name: 'catalog' }); }} />;
  else
    body = (
      <CatalogScreen
        scheme={scheme}
        cakes={cakes}
        error={loadError}
        retry={fetchCakes}
        tab={tab}
        setTab={setTab}
        filter={filter}
        setFilter={setFilter}
        onOpen={(id) => go({ name: 'card', cakeId: id })}
        onDone={(result) => go({ name: 'success', result })}
      />
    );

  return (
    <Catalog.Provider value={ctx}>
      <main className="app">{body}</main>
      <StubMainButton />
    </Catalog.Provider>
  );
}

/* ---------- общие кусочки ---------- */
function Chip({ active, disabled, onClick, children, size }) {
  return (
    <button
      type="button"
      className={`chip${size === 'lg' ? ' chip-lg' : ''}${active ? ' is-active' : ''}`}
      disabled={disabled}
      aria-pressed={!!active}
      onClick={() => {
        if (disabled) return;
        haptic('select');
        onClick?.();
      }}
    >
      {children}
    </button>
  );
}

const Badge = ({ days }) => <span className={`badge ${days ? 'badge-wait' : 'badge-ok'}`}>{readyLabel(days)}</span>;

const Img = ({ src, alt, className, eager }) => (
  <img className={className} src={src} alt={alt} loading={eager ? 'eager' : 'lazy'} decoding="async" width="800" height="800" />
);

function Field({ label, hint, muted, children }) {
  return (
    <section className="field">
      <div className="field-head">
        <span>{label}</span>
        {hint && <span className={`field-hint${muted ? ' is-muted' : ''}`}>{hint}</span>}
      </div>
      {children}
    </section>
  );
}

// горизонтальный скролл с градиентом справа, пока есть что листать
function FadeScroll({ className, children }) {
  const ref = useRef();
  const [more, setMore] = useState(false);
  const check = () => {
    const el = ref.current;
    if (el) setMore(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  };
  useEffect(check);
  useEffect(() => {
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);
  return (
    <div className={`fade-scroll${more ? ' has-more' : ''}`}>
      <div ref={ref} className={className} onScroll={check}>
        {children}
      </div>
    </div>
  );
}

function Logo({ src, letter }) {
  const [broken, setBroken] = useState(false);
  if (src && !broken) return <img className="logo logo-img" src={src} alt="" onError={() => setBroken(true)} />;
  return (
    <div className="logo" aria-hidden>
      {letter}
    </div>
  );
}

function ShopHeader() {
  const shop = useShop();
  return (
    <header className="shop">
      <Logo src={shop.logoUrl} letter={shop.name[0]} />
      <div className="shop-info">
        <div className="shop-name">{shop.name}</div>
        <div className="shop-sub">
          {shop.address} · {shop.hours}
        </div>
        <div className="shop-row">
          <a className="shop-phone" href={`tel:+${shop.phone.replace(/\D/g, '')}`}>
            {shop.phone}
          </a>
          <button type="button" className="gis-btn" onClick={() => openLink(shop.twoGisUrl)}>
            Открыть в 2ГИС
          </button>
        </div>
      </div>
    </header>
  );
}

/* ---------- Каталог ---------- */
function CatalogScreen({ scheme, cakes, error, retry, tab, setTab, filter, setFilter, onOpen, onDone }) {
  const list = useMemo(() => (cakes || []).filter((c) => filter === 'Все' || c.category === filter), [cakes, filter]);
  return (
    <div className="screen">
      <ShopHeader />
      <nav className="tabs" role="tablist">
        {[['catalog', 'Каталог'], ['custom', 'Торт на заказ']].map(([k, t]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`tab${tab === k ? ' is-active' : ''}`} onClick={() => setTab(k)}>
            {t}
          </button>
        ))}
      </nav>
      {tab === 'catalog' ? (
        <>
          <CatalogMainButton scheme={scheme} />
          <div className="chips-scroll">
            {['Все', ...CATEGORIES].map((c) => (
              <Chip key={c} active={filter === c} onClick={() => setFilter(c)}>
                {c}
              </Chip>
            ))}
          </div>
          {error ? (
            <div className="empty">
              {error}
              <button className="link" onClick={retry}>Повторить</button>
            </div>
          ) : !cakes ? (
            <div className="grid">{Array.from({ length: 4 }, (_, i) => <div key={i} className="tile skeleton" />)}</div>
          ) : list.length ? (
            <div className="grid">
              {list.map((c, i) => (
                <button key={c.id} className="tile" onClick={() => onOpen(c.id)} aria-label={`${c.name}, ${unitPrice(c)}. Заказать`}>
                  <Img className="tile-photo" src={c.photo_url} alt={c.name} eager={i < 4} />
                  <div className="tile-body">
                    <div className="tile-name">{c.name}</div>
                    <div className="tile-price">{unitPrice(c)}</div>
                    <Badge days={c.ready_days} />
                    <span className="tile-add" aria-hidden>
                      +
                    </span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="empty">В этой категории пока пусто</div>
          )}
        </>
      ) : (
        <CustomForm scheme={scheme} onDone={onDone} />
      )}
    </div>
  );
}

function CatalogMainButton({ scheme }) {
  useMainButton({ text: '', visible: false, scheme });
  return null;
}

/* ---------- Карточка торта ---------- */
function CakeScreen({ scheme, cake, cakes, initialWeight, onBack, onOpen, onOrder }) {
  const [weight, setWeight] = useState(cake.sold_by_weight ? initialWeight || 1 : null);
  const sum = price(cake, weight ?? 1);
  const similar = cakes.filter((c) => c.category === cake.category && c.id !== cake.id);
  useBackButton(onBack);
  useMainButton({ text: `Заказать · ${money(sum)}`, scheme, onClick: () => onOrder(weight) });

  return (
    <div className="screen">
      <div className="hero">
        <Img className="hero-photo" src={cake.photo_url} alt={cake.name} eager />
        <span className="hero-cat">{cake.category}</span>
      </div>
      <h1 className="title">{cake.name}</h1>
      <div className="price-row">
        <span className="price-big">{money(sum)}</span>
        <Badge days={cake.ready_days} />
      </div>
      {cake.sold_by_weight && <div className="price-unit">{sumLabel(cake, weight)}</div>}
      {cake.description && <p className="desc">{cake.description}</p>}
      {cake.sold_by_weight ? (
        <Field label="Вес">
          <div className="chips-wrap">
            {WEIGHTS.map((w) => (
              <Chip key={w} size="lg" active={weight === w} onClick={() => setWeight(w)}>
                {kg(w)}
              </Chip>
            ))}
          </div>
        </Field>
      ) : (
        <p className="note">Продаётся целиком, одна цена</p>
      )}
      {similar.length > 0 && (
        <>
          <h2 className="h2">Похожие</h2>
          <div className="similar">
            {similar.map((c) => (
              <button key={c.id} className="mini" onClick={() => onOpen(c.id)}>
                <Img className="mini-photo" src={c.photo_url} alt={c.name} />
                <span className="mini-name">{c.name}</span>
                <span className="mini-price">{unitPrice(c)}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------- День, время, имя, телефон ---------- */
// имя и телефон: с прошлой заявки, иначе имя из профиля Telegram
const CONTACT_KEY = 'biskvit.contact';
function savedContact() {
  try {
    const c = JSON.parse(localStorage.getItem(CONTACT_KEY) || '{}');
    if (c.name || c.phone) return { name: c.name || '', phone: c.phone || '' };
  } catch {}
  const u = tgUser();
  return { name: u ? [u.first_name, u.last_name].filter(Boolean).join(' ').slice(0, NAME_MAX) : '', phone: '' };
}
function rememberContact(name, phone) {
  try {
    localStorage.setItem(CONTACT_KEY, JSON.stringify({ name, phone }));
  } catch {}
}

function usePickup(minDays) {
  const now = useNow();
  const { blocks } = useContext(Catalog);
  const [initial] = useState(savedContact);
  const [date, setDate] = useState(null);
  const [slot, setSlot] = useState(null);
  const [name, setName] = useState(initial.name);
  const [phone, setPhone] = useState(initial.phone);
  const days = pickupDays(minDays, now, blocks);
  const day = days.find((d) => d.key === date);
  const slots = activeSlots(blocks).map((s) => ({ s, open: !!day && slotOpen(s, day, now, blocks) }));
  const slotIsOpen = !!slots.find((x) => x.s === slot)?.open;
  // по умолчанию — первый доступный день; если выбранный день или время стали недоступны, сбрасываем
  useEffect(() => {
    if (!day) setDate(days[0]?.key ?? null);
    else if (slot && !slotIsOpen) setSlot(null);
  }, [date, slot, now, blocks]);
  const valid = !!(day && slotIsOpen && cleanName(name) && normalizePhone(phone));
  return { now, days, day, slots, date, setDate, slot, setSlot, name, setName, phone, setPhone, valid };
}

function PhoneInput({ value, onChange }) {
  const [asking, setAsking] = useState(false);
  const fromTelegram = async () => {
    setAsking(true);
    const phone = await requestPhone();
    setAsking(false);
    if (phone) {
      haptic('success');
      onChange(formatPhone(phone));
    }
  };
  return (
    <div className="input-wrap">
      <input
        className="input"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        value={value}
        placeholder="+7 7__ ___ __ __"
        onChange={(e) => onChange(formatPhone(e.target.value))}
      />
      {canRequestContact() && !normalizePhone(value) && (
        <button type="button" className="input-action" disabled={asking} onClick={fromTelegram}>
          Из Telegram
        </button>
      )}
    </div>
  );
}

function PickupFields({ p, hint }) {
  const shop = useShop();
  return (
    <>
      <Field label="День самовывоза" hint={hint}>
        {p.days.length ? (
          <FadeScroll className="chips-scroll chips-days">
            {p.days.map((d) => (
              <Chip key={d.key} active={p.date === d.key} onClick={() => p.setDate(d.key)}>
                {d.label}
              </Chip>
            ))}
          </FadeScroll>
        ) : (
          <p className="field-note">Ближайшие дни заняты. Напишите кондитеру: {shop.phone}</p>
        )}
      </Field>
      <Field label="Время">
        <div className="chips-wrap">
          {p.slots.map(({ s, open }) => (
            <Chip key={s} size="lg" active={p.slot === s} disabled={!open} onClick={() => p.setSlot(s)}>
              {s}
            </Chip>
          ))}
        </div>
      </Field>
      <Field label="Имя">
        <input
          className="input"
          value={p.name}
          maxLength={NAME_MAX}
          autoComplete="off"
          placeholder="Как к вам обращаться"
          onChange={(e) => p.setName(e.target.value)}
        />
      </Field>
      <Field label="Телефон">
        <PhoneInput value={p.phone} onChange={p.setPhone} />
      </Field>
    </>
  );
}

function useSubmit(onDone) {
  const shop = useShop();
  const [busy, setBusy] = useState(false);
  const submit = async (body, summary) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await sendOrder(body);
      haptic('success');
      rememberContact(cleanName(body.name), formatPhone(body.phone));
      onDone({ ...summary, id: res.id, address: res.address || fullAddress(shop) });
    } catch (e) {
      haptic('error');
      alert(e.message);
    } finally {
      setBusy(false);
    }
  };
  return [busy, submit];
}

const blurActive = () => document.activeElement?.blur?.();

/* ---------- Оформление ---------- */
function OrderScreen({ scheme, cake, weight, onBack, onDone }) {
  const p = usePickup(cake.ready_days || 0);
  const [wishes, setWishes] = useState('');
  const sum = price(cake, weight ?? 1);
  const [busy, submit] = useSubmit(onDone);
  useBackButton(busy ? null : onBack);
  useMainButton({
    text: 'Отправить заявку',
    scheme,
    enabled: p.valid,
    progress: busy,
    onClick: () => {
      if (!p.valid) return;
      blurActive();
      submit(
        { type: 'ready', cakeId: cake.id, weight, date: p.date, slot: p.slot, name: p.name, phone: p.phone, wishes },
        { cake: cake.name, weight: wLabel(cake, weight), when: `${dayLabelFull(p.date)} · ${p.slot}`, sum: sumLabel(cake, weight ?? 1) }
      );
    },
  });

  return (
    <div className="screen">
      <h1 className="screen-title">Оформление</h1>
      <div className="summary">
        <Img className="summary-photo" src={cake.photo_url} alt="" eager />
        <div>
          <div className="summary-name">{cake.name}</div>
          <div className="summary-sub">{cake.sold_by_weight ? sumLabel(cake, weight) : `1 шт · ${money(sum)}`}</div>
        </div>
      </div>
      <PickupFields p={p} hint={cake.ready_days ? cookHint(cake.ready_days) : null} />
      <Field label="Пожелания">
        <textarea
          className="input textarea"
          value={wishes}
          maxLength={WISHES_MAX}
          placeholder="Надпись на торте, аллергии…"
          onChange={(e) => setWishes(e.target.value)}
        />
      </Field>
      <div className="total">
        <span>Итого</span>
        <b>{money(sum)}</b>
      </div>
    </div>
  );
}

/* ---------- Торт на заказ ---------- */
function CustomForm({ scheme, onDone }) {
  const shop = useShop();
  const p = usePickup(CUSTOM_MIN_DAYS);
  const [text, setText] = useState('');
  const [weight, setWeight] = useState(null);
  const [photo, setPhoto] = useState(null); // { url, path, loading }
  const [busy, submit] = useSubmit(onDone);
  const fileRef = useRef();
  const valid = p.valid && text.trim().length > 0 && weight && !photo?.loading;

  useMainButton({
    text: 'Отправить заявку',
    scheme,
    enabled: !!valid,
    progress: busy,
    onClick: () => {
      if (!valid) return;
      blurActive();
      submit(
        { type: 'custom', wishes: text, weight, date: p.date, slot: p.slot, name: p.name, phone: p.phone, photoPath: photo?.path || null },
        { cake: 'Торт на заказ', weight: kg(weight), when: `${dayLabelFull(p.date)} · ${p.slot}`, sum: null }
      );
    },
  });

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) return alert('Нужна картинка');
    const url = URL.createObjectURL(file);
    setPhoto({ url, loading: true });
    try {
      const blob = await compressImage(file);
      const { path } = await uploadPhoto(blob);
      setPhoto({ url, path });
    } catch (err) {
      setPhoto(null);
      alert(err.message || 'Не получилось загрузить фото');
    }
  };

  return (
    <div className="custom">
      <p className="custom-lead">Опишите торт мечты — кондитер посчитает цену и свяжется с вами.</p>
      <Field label="Описание" hint={text.length > WISHES_COUNTER_FROM ? `${text.length}/${WISHES_MAX}` : null}>
        <textarea
          className="input textarea textarea-lg"
          value={text}
          maxLength={WISHES_MAX}
          placeholder="Начинка, цвет, декор, надпись…"
          onChange={(e) => setText(e.target.value)}
        />
      </Field>
      <Field label="Фото-пример" hint="необязательно" muted>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
        {photo ? (
          <div className="ref">
            <img src={photo.url} alt="Фото-пример" />
            {photo.loading ? (
              <span className="ref-state">Загружаем…</span>
            ) : (
              <button type="button" className="ref-del" aria-label="Убрать фото" onClick={() => setPhoto(null)}>
                ✕
              </button>
            )}
          </div>
        ) : (
          <button type="button" className="ref-add" onClick={() => fileRef.current.click()}>
            <span className="ref-plus">+</span> Добавить фото
          </button>
        )}
      </Field>
      <Field label="Вес">
        <div className="chips-wrap">
          {CUSTOM_WEIGHTS.map((w) => (
            <Chip key={w} size="lg" active={weight === w} onClick={() => setWeight(w)}>
              {kg(w)}
            </Chip>
          ))}
        </div>
        <p className="field-note">≈ от {money(shop.customFromPrice)}/кг, точную цену подтвердит кондитер</p>
      </Field>
      <PickupFields p={p} hint="Готовим от 2 дней" />
      <div className="total">
        <span>Итого</span>
        <b className="total-soft">Цену подтвердит кондитер</b>
      </div>
    </div>
  );
}

/* ---------- Заявка отправлена ---------- */
function SuccessScreen({ scheme, result, onClose }) {
  const shop = useShop();
  useMainButton({ text: 'Вернуться в каталог', scheme, onClick: onClose });
  const rows = [
    ['Торт', result.cake],
    ['Вес', result.weight],
    ['Когда', result.when],
    ['Адрес', result.address],
    ['Сумма', result.sum || 'уточнит кондитер'],
  ];
  return (
    <div className="screen success">
      <div className="check" aria-hidden>
        <svg viewBox="0 0 24 24" width="30" height="30">
          <path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="#6FCF97" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <h1 className="success-title">Заявка отправлена</h1>
      <div className="success-num">№ {result.id}</div>
      <div className="receipt">
        {rows.map(([k, v]) => (
          <div key={k} className="receipt-row">
            <span>{k}</span>
            <b>{v}</b>
          </div>
        ))}
      </div>
      <button type="button" className="gis-btn success-gis" onClick={() => openLink(shop.twoGisUrl)}>
        Открыть в 2ГИС
      </button>
      <p className="success-note">
        Кондитер свяжется с вами для подтверждения.
        <br />
        Статус заказа придёт сообщением в чат
      </p>
    </div>
  );
}
