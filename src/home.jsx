import {
  LayoutGrid,
  Package,
  ArrowLeftRight,
  Wrench,
  UserRound,
  CircleHelp,
  MessageSquareWarning,
  ArrowUpRight,
} from 'lucide-react';
import { shopStatus } from './hours.js';
import { openCityChannel, openCityManager } from './links.js';
import { haptic } from './tg.js';

export function HomeScreen({ city, onOpenCity, onOpen }) {
  const status = shopStatus(city);
  return (
    <div className="page home-page">
      <header className="header">
        <div className="logo" role="img" aria-label="Radjabov Mobile" />
        <button type="button" className="city-chip" onClick={onOpenCity}>
          {city.name} ▾
        </button>
      </header>
      <div className="home-body">
        <div className="home-status">
          <div className="home-addr">{city.address}</div>
          <div className={`home-hours${status.open ? ' is-open' : ' is-closed'}`}>
            <span className="avail-dot" aria-hidden="true" />
            {status.label}
          </div>
        </div>
        <button type="button" className="home-change" onClick={onOpenCity}>
          Сменить город
        </button>

        <div className="home-tiles">
          <Tile className="tile-catalog" icon={LayoutGrid} label="Каталог" onClick={() => onOpen('catalog')} />
          <div className="home-grid">
            <Tile
              icon={Package}
              label="Товар в наличии"
              external
              onClick={() => {
                haptic('select');
                openCityChannel(city);
              }}
            />
            <Tile icon={ArrowLeftRight} label="Оценка и обмен" onClick={() => onOpen('tradein')} />
            <Tile icon={Wrench} label="Ремонт" onClick={() => onOpen('repair')} />
            <Tile
              icon={UserRound}
              label="Менеджер"
              external
              onClick={() => {
                haptic('select');
                openCityManager(city);
              }}
            />
            <Tile icon={CircleHelp} label="Вопросы" onClick={() => onOpen('faq')} />
            <Tile icon={MessageSquareWarning} label="Жалобы" onClick={() => onOpen('complaints')} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Tile({ icon: Icon, label, external, onClick, className }) {
  return (
    <button type="button" className={`tile ${className || 'tile-small'}`} onClick={onClick}>
      <Icon className="tile-icon" size={24} strokeWidth={1.75} />
      {external ? <ArrowUpRight className="tile-ext" size={16} strokeWidth={1.75} aria-hidden="true" /> : null}
      <span className="tile-label">{label}</span>
    </button>
  );
}
