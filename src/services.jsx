import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useBackButton } from './buttons.jsx';
import { formatMoney } from './catalog.js';
import { openWhatsApp, openComplaintsWhatsApp } from './links.js';
import { haptic } from './tg.js';

function Chip({ on, children, onClick }) {
  return (
    <button type="button" className={`line-chip${on ? ' is-on' : ''}`} onClick={onClick}>
      {children}
    </button>
  );
}

function ChipGroup({ label, children }) {
  return (
    <div className="chip-group">
      <div className="chip-group-label">{label}</div>
      <div className="chip-row">{children}</div>
    </div>
  );
}

function tradeInEstimate(catalog, sel) {
  const table = catalog.tradein?.prices?.[sel.modelId];
  const cond = catalog.tradein?.priceIf;
  if (!table || !cond) return null;
  if (sel.battery !== cond.battery || sel.condition !== cond.condition || sel.box !== cond.box) {
    return null;
  }
  const n = table[sel.memoryId];
  return typeof n === 'number' ? n : null;
}

function findLabel(list, id) {
  return list?.find((x) => x.id === id)?.label || '';
}

function findModel(catalog, modelId) {
  for (const line of catalog.tradein?.lines || []) {
    const m = line.models.find((x) => x.id === modelId);
    if (m) return m;
  }
  return null;
}

export function TradeInEvalScreen({ catalog, city, onBack }) {
  useBackButton(onBack);
  const ti = catalog.tradein;
  const [kind, setKind] = useState(null);
  const [lineId, setLineId] = useState(null);
  const [modelId, setModelId] = useState(null);
  const [memoryId, setMemoryId] = useState(null);
  const [battery, setBattery] = useState(null);
  const [condition, setCondition] = useState(null);
  const [box, setBox] = useState(null);

  const models = ti.lines.find((l) => l.id === lineId)?.models || [];
  const complete = kind && lineId && modelId && memoryId && battery && condition && box;
  const estimate = complete
    ? tradeInEstimate(catalog, { modelId, memoryId, battery, condition, box })
    : null;

  const pickLine = (id) => {
    setLineId(id);
    setModelId(null);
    haptic('select');
  };
  const pickModel = (id) => {
    setModelId(id);
    haptic('select');
  };

  const send = () => {
    if (!complete) return;
    const model = findModel(catalog, modelId);
    const parts = [
      `Здравствуйте! Оценка и обмен, ${city.name}.`,
      `Состояние: ${findLabel(ti.types, kind)}`,
      `Линейка: ${findLabel(ti.lines, lineId)}`,
      `Модель: ${model?.name || modelId}`,
      `Память: ${findLabel(ti.memories, memoryId)}`,
      `Батарея: ${findLabel(ti.batteries, battery)}`,
      `Состояние корпуса: ${findLabel(ti.conditions, condition)}`,
      `Коробка: ${findLabel(ti.boxes, box)}`,
      `Предварительная оценка: ${estimate != null ? `до ${formatMoney(estimate)}` : 'оценит менеджер'}`,
    ];
    haptic('select');
    openWhatsApp(parts.join('\n'));
  };

  return (
    <div className="page service-page">
      <header className="header">
        <h1 className="subtitle">Оценка и обмен</h1>
      </header>
      <div className="service-scroll">
        <ChipGroup label="Состояние">
          {ti.types.map((t) => (
            <Chip key={t.id} on={kind === t.id} onClick={() => { setKind(t.id); haptic('select'); }}>
              {t.label}
            </Chip>
          ))}
        </ChipGroup>
        <ChipGroup label="Линейка">
          {ti.lines.map((l) => (
            <Chip key={l.id} on={lineId === l.id} onClick={() => pickLine(l.id)}>
              {l.label}
            </Chip>
          ))}
        </ChipGroup>
        <ChipGroup label="Модель">
          {(models.length ? models : [{ id: '_', name: 'Сначала линейку' }]).map((m) =>
            m.id === '_' ? (
              <span key="_" className="chip-hint">
                {m.name}
              </span>
            ) : (
              <Chip key={m.id} on={modelId === m.id} onClick={() => pickModel(m.id)}>
                {m.name}
              </Chip>
            ),
          )}
        </ChipGroup>
        <ChipGroup label="Память">
          {ti.memories.map((m) => (
            <Chip key={m.id} on={memoryId === m.id} onClick={() => { setMemoryId(m.id); haptic('select'); }}>
              {m.label}
            </Chip>
          ))}
        </ChipGroup>
        <ChipGroup label="Батарея">
          {ti.batteries.map((b) => (
            <Chip key={b.id} on={battery === b.id} onClick={() => { setBattery(b.id); haptic('select'); }}>
              {b.label}
            </Chip>
          ))}
        </ChipGroup>
        <ChipGroup label="Состояние корпуса">
          {ti.conditions.map((c) => (
            <Chip key={c.id} on={condition === c.id} onClick={() => { setCondition(c.id); haptic('select'); }}>
              {c.label}
            </Chip>
          ))}
        </ChipGroup>
        <ChipGroup label="Коробка">
          {ti.boxes.map((b) => (
            <Chip key={b.id} on={box === b.id} onClick={() => { setBox(b.id); haptic('select'); }}>
              {b.label}
            </Chip>
          ))}
        </ChipGroup>
      </div>
      <div className="service-bar">
        <div className="estimate-card">
          <div className={`estimate-sum${estimate == null ? ' is-ask' : ''}`}>
            {estimate != null ? `до ${formatMoney(estimate)}` : 'Оценит менеджер'}
          </div>
          <div className="estimate-note">предварительная оценка · точная только при осмотре</div>
        </div>
        <button type="button" className="btn" disabled={!complete} onClick={send}>
          Отправить менеджеру
        </button>
      </div>
    </div>
  );
}

export function RepairScreen({ catalog, city, onBack }) {
  useBackButton(onBack);
  const ti = catalog.tradein;
  const [lineId, setLineId] = useState(null);
  const [modelId, setModelId] = useState(null);
  const [text, setText] = useState('');
  const models = ti.lines.find((l) => l.id === lineId)?.models || [];
  const canSend = text.trim().length > 0;

  const send = () => {
    if (!canSend) return;
    const model = findModel(catalog, modelId);
    const parts = [
      `Здравствуйте! Ремонт, ${city.name}.`,
      model ? `Модель: ${model.name}` : lineId ? `Линейка: ${findLabel(ti.lines, lineId)}` : null,
      `Что случилось: ${text.trim()}`,
    ].filter(Boolean);
    haptic('select');
    openWhatsApp(parts.join('\n'));
  };

  return (
    <div className="page service-page">
      <header className="header">
        <h1 className="subtitle">Ремонт</h1>
      </header>
      <div className="service-scroll">
        <ChipGroup label="Линейка">
          {ti.lines.map((l) => (
            <Chip
              key={l.id}
              on={lineId === l.id}
              onClick={() => {
                setLineId(l.id);
                setModelId(null);
                haptic('select');
              }}
            >
              {l.label}
            </Chip>
          ))}
        </ChipGroup>
        <ChipGroup label="Модель">
          {(models.length ? models : [{ id: '_', name: 'Сначала линейку' }]).map((m) =>
            m.id === '_' ? (
              <span key="_" className="chip-hint">
                {m.name}
              </span>
            ) : (
              <Chip
                key={m.id}
                on={modelId === m.id}
                onClick={() => {
                  setModelId(m.id);
                  haptic('select');
                }}
              >
                {m.name}
              </Chip>
            ),
          )}
        </ChipGroup>
        <label className="chip-group-label" htmlFor="repair-text">
          Что случилось
        </label>
        <textarea
          id="repair-text"
          className="field"
          placeholder="Опишите неисправность"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      <div className="service-bar">
        <button type="button" className="btn" disabled={!canSend} onClick={send}>
          Отправить менеджеру
        </button>
      </div>
    </div>
  );
}

export function ComplaintsScreen({ city, onBack }) {
  useBackButton(onBack);
  const [text, setText] = useState('');
  const canSend = text.trim().length > 0;

  const send = () => {
    if (!canSend) return;
    haptic('select');
    openComplaintsWhatsApp(`Город: ${city.name}\n\n${text.trim()}`);
  };

  return (
    <div className="page service-page">
      <header className="header">
        <h1 className="subtitle">Жалобы</h1>
      </header>
      <div className="service-scroll">
        <textarea
          className="field"
          placeholder="Опишите ситуацию"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Текст жалобы"
        />
      </div>
      <div className="service-bar">
        <button type="button" className="btn" disabled={!canSend} onClick={send}>
          Отправить
        </button>
      </div>
    </div>
  );
}

export function FaqScreen({ catalog, onBack }) {
  useBackButton(onBack);
  const items = catalog.faq || [];
  const [openIds, setOpenIds] = useState(() => new Set());

  const toggle = (id) => {
    setOpenIds((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    haptic('select');
  };

  return (
    <div className="page service-page">
      <header className="header">
        <h1 className="subtitle">Вопросы</h1>
      </header>
      <div className="faq-list">
        {items.map((item) => {
          const open = openIds.has(item.id);
          return (
            <div key={item.id} className={`faq-item${open ? ' is-open' : ''}`}>
              <button
                type="button"
                className="faq-row"
                aria-expanded={open}
                onClick={() => toggle(item.id)}
              >
                <span className="faq-q">{item.q}</span>
                <ChevronDown className="faq-chevron" size={20} strokeWidth={1.75} aria-hidden="true" />
              </button>
              {open ? <div className="faq-body">{item.a}</div> : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
