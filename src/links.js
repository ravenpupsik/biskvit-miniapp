import { DEMO_WHATSAPP, COMPLAINTS_WHATSAPP } from './config.js';
import { openLink, openTelegramLink } from './tg.js';

export function openWhatsApp(text, number = DEMO_WHATSAPP) {
  const url = `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
  openLink(url);
}

export function openComplaintsWhatsApp(text) {
  openWhatsApp(text, COMPLAINTS_WHATSAPP);
}

export function openCityChannel(city) {
  if (!city?.telegramChannel) return;
  openTelegramLink(city.telegramChannel);
}

export function openCityManager(city) {
  if (city?.managerTelegram) {
    openTelegramLink(city.managerTelegram);
    return;
  }
  openWhatsApp(`Здравствуйте! Хочу связаться с менеджером, ${city.name}.`);
}
