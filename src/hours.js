/** Kazakhstan time as a fixed UTC+5 offset — not the device timezone. */
const KZ_OFFSET_MS = 5 * 60 * 60 * 1000;

export function kazakhstanParts(date = new Date()) {
  const kz = new Date(date.getTime() + KZ_OFFSET_MS);
  return { hours: kz.getUTCHours(), minutes: kz.getUTCMinutes() };
}

function hhmm(hour) {
  return `${String(hour).padStart(2, '0')}:00`;
}

export function shopStatus(city, date = new Date()) {
  const openHour = city.openHour ?? 10;
  const closeHour = city.closeHour ?? 21;
  const { hours, minutes } = kazakhstanParts(date);
  const now = hours * 60 + minutes;
  const open = now >= openHour * 60 && now < closeHour * 60;
  if (open) {
    return { open: true, label: `Открыто до ${hhmm(closeHour)}` };
  }
  return { open: false, label: `Закрыто · откроется в ${hhmm(openHour)}` };
}
