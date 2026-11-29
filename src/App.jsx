import { useEffect, useMemo, useState } from 'react';
import { initTelegram, applyChrome, currentScheme, onThemeChanged, haptic } from './tg.js';
import { useBackButton } from './buttons.jsx';
import { CITY_STORAGE_KEY } from './config.js';
import { openWhatsApp } from './links.js';
import { HomeScreen } from './home.jsx';
import { TradeInEvalScreen, RepairScreen, ComplaintsScreen, FaqScreen } from './services.jsx';
import {
  loadCatalog,
  formatMoney,
  listedMinPrice,
  listedOfferPrice,
  isAvailableIn,
  firstCityWithStock,
  firstCityWithMemory,
  hasSpecificAvailability,
  defaultMemory,
  memoryInCity,
  cityById,
  modelsInLine,
} from './catalog.js';

function WhatsAppIcon() {
  return (
    <svg className="wa-icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12.04 2c-5.46 0-9.91 4.45-9.91 9.91 0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2m.01 1.67c2.2 0 4.26.86 5.82 2.42a8.23 8.23 0 0 1 2.41 5.83c0 4.54-3.7 8.23-8.24 8.23-1.48 0-2.93-.39-4.19-1.15l-.3-.17-3.12.82.83-3.04-.2-.32a8.2 8.2 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.25-8.24m-4.7 4.47c-.15 0-.4.06-.6.28-.21.23-.8.78-.8 1.89s.82 2.19.93 2.34c.11.15 1.58 2.52 3.9 3.43 1.93.76 2.32.61 2.75.57.42-.04 1.37-.56 1.56-1.1.19-.54.19-1 .13-1.1-.06-.1-.23-.16-.48-.28-.25-.12-1.47-.73-1.7-.81-.23-.08-.39-.12-.56.12-.17.23-.64.81-.79.97-.15.17-.29.19-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.38-1.72-.15-.25-.02-.38.11-.51.11-.11.25-.29.37-.43.12-.15.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.12-.55-1.34-.76-1.84-.2-.48-.4-.41-.56-.42z"
      />
    </svg>
  );
}

function Chevron() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" className="chevron">
      <path fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" d="M9 6l6 6-6 6" />
    </svg>
  );
}

export default function App() {
  const [scheme, setScheme] = useState(currentScheme);
  const [catalog, setCatalog] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [cityId, setCityId] = useState(() => {
    try {
      return localStorage.getItem(CITY_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [screen, setScreen] = useState({ name: 'home' });
  const [citySheet, setCitySheet] = useState(false);
  const [lineId, setLineId] = useState(null);

  useEffect(() => {
    initTelegram();
    return onThemeChanged(setScheme);
  }, []);
  useEffect(() => applyChrome(scheme), [scheme]);

  const reload = () => {
    setLoadError(null);
    loadCatalog().then(
      (data) => {
        setCatalog(data);
        setLineId((cur) => cur || data.lines[0]?.id);
      },
      (e) => setLoadError(e.message || 'Ошибка загрузки'),
    );
  };
  useEffect(reload, []);

  const pickCity = (id) => {
    try {
      localStorage.setItem(CITY_STORAGE_KEY, id);
    } catch {}
    setCityId(id);
    setCitySheet(false);
    haptic('select');
  };

  if (loadError) {
    return (
      <div className="page status">
        <p>{loadError}</p>
        <button className="btn" type="button" onClick={reload}>
          Повторить
        </button>
      </div>
    );
  }
  if (!catalog) {
    return (
      <div className="page status">
        <p className="secondary">Загрузка…</p>
      </div>
    );
  }

  const city = cityId ? cityById(catalog, cityId) : null;

  if (!city) {
    return <CityScreen catalog={catalog} onPick={pickCity} />;
  }

  if (screen.name === 'card') {
    const model = catalog.models.find((m) => m.id === screen.modelId);
    if (model) {
      return (
        <ProductScreen
          catalog={catalog}
          model={model}
          city={city}
          onBack={() => setScreen({ name: 'catalog' })}
          onChangeCity={() => setCitySheet(true)}
        />
      );
    }
  }

  const citySheetEl = citySheet ? (
    <CitySheet
      catalog={catalog}
      currentId={city.id}
      onPick={pickCity}
      onClose={() => setCitySheet(false)}
    />
  ) : null;

  if (screen.name === 'catalog') {
    return (
      <>
        <CatalogScreen
          catalog={catalog}
          city={city}
          lineId={lineId || catalog.lines[0].id}
          onLine={setLineId}
          onOpenCity={() => setCitySheet(true)}
          onOpen={(model) => setScreen({ name: 'card', modelId: model.id })}
          onBack={() => setScreen({ name: 'home' })}
        />
        {citySheetEl}
      </>
    );
  }

  if (screen.name === 'tradein') {
    return <TradeInEvalScreen catalog={catalog} city={city} onBack={() => setScreen({ name: 'home' })} />;
  }
  if (screen.name === 'repair') {
    return <RepairScreen catalog={catalog} city={city} onBack={() => setScreen({ name: 'home' })} />;
  }
  if (screen.name === 'faq') {
    return <FaqScreen catalog={catalog} onBack={() => setScreen({ name: 'home' })} />;
  }
  if (screen.name === 'complaints') {
    return <ComplaintsScreen city={city} onBack={() => setScreen({ name: 'home' })} />;
  }

  return (
    <>
      <HomeScreen
        city={city}
        onOpenCity={() => setCitySheet(true)}
        onOpen={(name) => setScreen({ name })}
      />
      {citySheetEl}
    </>
  );
}

function CityScreen({ catalog, onPick }) {
  return (
    <div className="page city-page">
      <h1 className="title">Выберите город</h1>
      <p className="caption city-caption">Покажем цены и наличие в вашем магазине</p>
      <CityList catalog={catalog} currentId={null} onPick={onPick} />
    </div>
  );
}

function CityList({ catalog, currentId, onPick }) {
  return (
    <div className="city-list">
      {catalog.cities.map((c) => (
        <button
          key={c.id}
          type="button"
          className={`city-plate${c.id === currentId ? ' is-current' : ''}`}
          onClick={() => onPick(c.id)}
        >
          <span className="city-plate-text">
            <span className="city-plate-name">{c.name}</span>
            <span className="city-plate-addr">{c.address}</span>
          </span>
          <Chevron />
        </button>
      ))}
    </div>
  );
}

function CitySheet({ catalog, currentId, onPick, onClose }) {
  useBackButton(onClose);
  return (
    <div className="sheet-root" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Город">
        <div className="sheet-handle" />
        <h2 className="subtitle sheet-title">Город</h2>
        <CityList catalog={catalog} currentId={currentId} onPick={onPick} />
      </div>
    </div>
  );
}

function CatalogScreen({ catalog, city, lineId, onLine, onOpenCity, onOpen, onBack }) {
  useBackButton(onBack);
  const models = modelsInLine(catalog, lineId);
  return (
    <div className="page catalog-page">
      <header className="header">
        <div className="logo" role="img" aria-label="Radjabov Mobile" />
        <button type="button" className="city-chip" onClick={onOpenCity}>
          {city.name} ▾
        </button>
      </header>
      <div className="line-row" role="tablist" aria-label="Линейки iPhone">
        {catalog.lines.map((line) => (
          <button
            key={line.id}
            type="button"
            role="tab"
            aria-selected={line.id === lineId}
            className={`line-chip${line.id === lineId ? ' is-on' : ''}`}
            onClick={() => {
              haptic('select');
              onLine(line.id);
            }}
          >
            {line.label}
          </button>
        ))}
      </div>
      <div className="grid">
        {models.map((model) => (
          <ModelCard key={model.id} model={model} city={city} cities={catalog.cities} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}

function PhonePlaceholder({ name }) {
  return (
    <div className="ph">
      <svg className="ph-sil" viewBox="0 0 72 148" aria-hidden="true">
        <path
          fill="currentColor"
          fillRule="evenodd"
          d="M16 2h40c7.7 0 14 6.3 14 14v116c0 7.7-6.3 14-14 14H16c-7.7 0-14-6.3-14-14V16C2 8.3 8.3 2 16 2zm12 8h16c1.7 0 3 1.3 3 3s-1.3 3-3 3H28c-1.7 0-3-1.3-3-3s1.3-3 3-3z"
        />
      </svg>
      <div className="ph-name">{name}</div>
    </div>
  );
}

function ModelVisual({ model, alt }) {
  const src = model.photo;
  if (src) return <img src={src} alt={alt || ''} />;
  return <PhonePlaceholder name={model.name} />;
}

function ModelCard({ model, city, cities, onOpen }) {
  const price = listedMinPrice(model, city.id);
  const specific = hasSpecificAvailability(model);
  const here = isAvailableIn(model, city.id);
  const other = here ? null : firstCityWithStock(model, cities, city.id);
  let avail = 'Уточнить наличие';
  if (specific) avail = here ? 'В наличии' : other ? `Есть в ${other.inName || other.name}` : 'Нет в наличии';
  return (
    <button type="button" className="tile" onClick={() => onOpen(model)}>
      <div className="tile-photo">
        <ModelVisual model={model} />
      </div>
      <div className="tile-body">
        <div className="tile-name">{model.name}</div>
        <div className="tile-price">{price != null ? `от ${formatMoney(price)}` : 'Цена у менеджера'}</div>
        <div className="tile-avail">{avail}</div>
      </div>
    </button>
  );
}

function ProductScreen({ catalog, model, city, onBack, onChangeCity }) {
  const [memoryId, setMemoryId] = useState(() => defaultMemory(model, city.id)?.id);
  const [colorId, setColorId] = useState(() => model.colors[0]?.id);
  const [sim, setSim] = useState(() => model.sim?.[0] || 'sim');
  const [tradeIn, setTradeIn] = useState(false);

  useEffect(() => {
    setMemoryId(defaultMemory(model, city.id)?.id);
    setColorId(model.colors[0]?.id);
    setSim(model.sim?.[0] || 'sim');
  }, [model, city.id]);

  const memory = model.memories.find((m) => m.id === memoryId) || defaultMemory(model, city.id);
  const color = model.colors.find((c) => c.id === colorId) || model.colors[0];
  const offer = memoryInCity(memory, city.id);
  const available = !!offer?.available;
  const other = available ? null : firstCityWithMemory(memory, catalog.cities, city.id);
  const price = listedOfferPrice(offer);
  const specific = hasSpecificAvailability(model);
  const photoSrc = color?.photo || model.photo;

  const tint = color && !color.plain;
  const photoStyle = {
    '--body-color': color?.hex || '#272B35',
    backgroundColor: tint
      ? `color-mix(in srgb, var(--body-color) var(--tint), var(--photo-plain))`
      : 'var(--photo-plain)',
  };

  const buyText = useMemo(() => {
    const bits = [`Здравствуйте! Хочу ${model.name}`];
    if (memory) bits[0] += `, ${memory.label}`;
    if ((model.sim || []).length > 1) bits[0] += `, ${sim === 'esim' ? 'eSIM' : 'SIM'}`;
    if (color) bits[0] += `, ${color.name}`;
    bits[0] += `, ${city.name}`;
    return bits[0];
  }, [model, memory, sim, color, city]);

  const onBuy = () => {
    haptic('success');
    openWhatsApp(buyText);
  };

  const closeTrade = () => setTradeIn(false);
  useBackButton(tradeIn ? closeTrade : onBack);

  return (
    <div className="page product-page">
      <div className="product-scroll">
        <div className="photo-block" style={photoStyle}>
          {photoSrc ? (
            <img src={photoSrc} alt={model.name} />
          ) : (
            <PhonePlaceholder name={model.name} />
          )}
        </div>
        <div className="product-body">
          <h1 className="product-name">{model.name}</h1>
          <div className={`product-price${price == null ? ' is-ask' : ''}`}>
            {price != null ? formatMoney(price) : 'Цена у менеджера'}
          </div>
          {price == null && <div className="price-hint">Здесь может быть ваш прайс</div>}
          <button type="button" className="trade-link" onClick={() => setTradeIn(true)}>
            Trade-In
          </button>

          <div className="block">
            <div className="chip-row">
              {model.memories.map((m) => {
                const cell = memoryInCity(m, city.id);
                const off = !cell?.available;
                return (
                  <button
                    key={m.id}
                    type="button"
                    disabled={off}
                    className={`mem-chip${m.id === memory?.id ? ' is-on' : ''}${off ? ' is-off' : ''}`}
                    onClick={() => {
                      haptic('select');
                      setMemoryId(m.id);
                    }}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {(model.sim || []).length > 1 && (
            <div className="block">
              <div className="chip-row">
                {model.sim.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`mem-chip${sim === s ? ' is-on' : ''}`}
                    onClick={() => {
                      haptic('select');
                      setSim(s);
                    }}
                  >
                    {s === 'esim' ? 'eSIM' : 'SIM'}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="block">
            <div className="color-row">
              {model.colors.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`color-dot-wrap${c.id === color?.id ? ' is-on' : ''}`}
                  aria-label={c.name}
                  onClick={() => {
                    haptic('select');
                    setColorId(c.id);
                  }}
                >
                  <span className="color-dot" style={{ background: c.hex }} />
                </button>
              ))}
            </div>
            {color && <div className="color-name">{color.name}</div>}
          </div>

          <div className={`avail-line${specific && available ? ' is-yes' : ' is-no'}`}>
            <span className="avail-dot" />
            {specific
              ? available
                ? `В наличии в ${city.inName || city.name}`
                : other
                  ? `Нет в ${city.inName || city.name}, есть в ${other.inName || other.name}`
                  : `Нет в ${city.inName || city.name}`
              : 'Уточнить наличие'}
          </div>
        </div>
      </div>

      <div className="buy-bar">
        <button type="button" className="btn buy-btn" onClick={onBuy}>
          <WhatsAppIcon />
          Купить в WhatsApp
        </button>
      </div>

      {tradeIn && (
        <TradeInSheet
          model={model}
          memory={memory}
          color={color}
          city={city}
          onClose={closeTrade}
        />
      )}
    </div>
  );
}

const TRADE_MODELS = [
  'iPhone 11',
  'iPhone 12',
  'iPhone 13',
  'iPhone 13 Pro',
  'iPhone 14',
  'iPhone 14 Pro',
  'iPhone 15',
  'iPhone 15 Pro',
  'iPhone 16',
  'iPhone 16 Pro',
  'iPhone 17',
  'iPhone 17 Pro',
];
const TRADE_MEM = ['64 ГБ', '128 ГБ', '256 ГБ', '512 ГБ', '1 ТБ'];
const TRADE_COND = ['Отличное', 'Хорошее', 'Есть дефекты'];

function TradeInSheet({ model, memory, color, city, onClose }) {
  const [ownModel, setOwnModel] = useState('');
  const [ownMem, setOwnMem] = useState('');
  const [cond, setCond] = useState('');
  const ready = ownModel && ownMem && cond;

  const send = () => {
    if (!ready) return;
    const looking = [model.name, memory?.label, color?.name, city.name].filter(Boolean).join(', ');
    const text = `Здравствуйте! Хочу сдать в Trade-In: ${ownModel}, ${ownMem}, состояние: ${cond}. Интересует ${looking}`;
    haptic('success');
    openWhatsApp(text);
  };

  return (
    <div className="sheet-root" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Trade-In">
        <div className="sheet-handle" />
        <h2 className="subtitle sheet-title">Trade-In</h2>
        <p className="caption sheet-cap">Модель, которую сдаёте</p>
        <div className="chip-row wrap">
          {TRADE_MODELS.map((m) => (
            <button
              key={m}
              type="button"
              className={`mem-chip${ownModel === m ? ' is-on' : ''}`}
              onClick={() => setOwnModel(m)}
            >
              {m}
            </button>
          ))}
        </div>
        <p className="caption sheet-cap">Память</p>
        <div className="chip-row wrap">
          {TRADE_MEM.map((m) => (
            <button
              key={m}
              type="button"
              className={`mem-chip${ownMem === m ? ' is-on' : ''}`}
              onClick={() => setOwnMem(m)}
            >
              {m}
            </button>
          ))}
        </div>
        <p className="caption sheet-cap">Состояние</p>
        <div className="chip-row wrap">
          {TRADE_COND.map((m) => (
            <button
              key={m}
              type="button"
              className={`mem-chip${cond === m ? ' is-on' : ''}`}
              onClick={() => setCond(m)}
            >
              {m}
            </button>
          ))}
        </div>
        <button type="button" className="btn buy-btn sheet-btn" disabled={!ready} onClick={send}>
          <WhatsAppIcon />
          Отправить в WhatsApp
        </button>
      </div>
    </div>
  );
}
