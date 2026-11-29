// Loads the static catalog. To swap for a Google Sheet later, change loadCatalog()
// (or CATALOG_URL) — the rest of the app only uses the normalized shape.

const CATALOG_URL = '/catalog.json';

export async function loadCatalog() {
  const res = await fetch(CATALOG_URL);
  if (!res.ok) throw new Error('Не удалось загрузить каталог');
  return res.json();
}

export function formatMoney(n) {
  if (n == null || Number.isNaN(Number(n))) return '';
  return `${Math.round(Number(n)).toLocaleString('ru-RU')} ₸`;
}

export function memoryInCity(memory, cityId) {
  return memory?.cities?.[cityId] || null;
}

function isListed(cell) {
  return cell?.price != null && cell.example !== true;
}

// Official (non-example) price to show. Example placeholders stay hidden.
export function listedMinPrice(model, cityId) {
  const prices = (model.memories || [])
    .map((m) => memoryInCity(m, cityId))
    .filter(isListed)
    .map((c) => c.price);
  return prices.length ? Math.min(...prices) : null;
}

export function listedOfferPrice(offer) {
  return isListed(offer) ? offer.price : null;
}

export function isAvailableIn(model, cityId) {
  return (model.memories || []).some((m) => memoryInCity(m, cityId)?.available);
}

export function firstCityWithStock(model, cities, exceptId) {
  return cities.find((c) => c.id !== exceptId && isAvailableIn(model, c.id)) || null;
}

export function firstCityWithMemory(memory, cities, exceptId) {
  return cities.find((c) => c.id !== exceptId && memoryInCity(memory, c.id)?.available) || null;
}

// True when stock is not the same in every city — then we show specific labels.
export function hasSpecificAvailability(model) {
  const ids = new Set();
  for (const mem of model.memories || []) {
    for (const id of Object.keys(mem.cities || {})) ids.add(id);
  }
  if (ids.size < 2) return false;
  const flags = [...ids].map((id) => isAvailableIn(model, id));
  return flags.some((v) => v !== flags[0]);
}

export function defaultMemory(model, cityId) {
  return (
    model.memories.find((m) => memoryInCity(m, cityId)?.available) ||
    model.memories[0] ||
    null
  );
}

export function cityById(catalog, id) {
  return catalog.cities.find((c) => c.id === id) || catalog.cities[0];
}

export function modelsInLine(catalog, lineId) {
  return catalog.models.filter((m) => m.line === lineId);
}
