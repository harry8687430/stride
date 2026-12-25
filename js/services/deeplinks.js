import { BUS_ROUTES, HOME_DEST_NAME } from '../config/routes.js';

export function buildGoogleMapsTransitUrl({ origin, originCoords, destination }) {
  const originParam = originCoords && Number.isFinite(originCoords.lat) && Number.isFinite(originCoords.lng)
    ? `${originCoords.lat},${originCoords.lng}`
    : (origin || '');
  const destParam = destination || HOME_DEST_NAME;
  const params = new URLSearchParams({
    api: '1',
    origin: originParam,
    destination: destParam,
    travelmode: 'transit'
  });
  return `https://www.google.com/maps/dir/?${params.toString()}`;
}

export function getBusOfficialUrl(busKey) {
  return BUS_ROUTES[busKey]?.ebusUrl || 'https://ebus.gov.taipei/';
}

export const OFFICIAL_FALLBACK_LINKS = {
  ebus: 'https://ebus.gov.taipei/',
  tra: 'https://www.railway.gov.tw/tra-tip-web/tip',
  cwaShulin: 'https://www.cwa.gov.tw/V8/C/W/Town/Town.html?TID=6500700',
  youbike: 'https://www.youbike.com.tw/region/ntpc/stations/'
};
