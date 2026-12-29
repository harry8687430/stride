import {
  BUS_ROUTES,
  TDX_BUS_ROUTE_NAMES,
  YOUBIKE_STATIONS
} from '../config/routes.js';
import {
  loadCachedToken,
  saveCachedToken,
  clearCachedToken,
  addQuotaCalls,
  loadCachedTraTimetable,
  saveCachedTraTimetable
} from './storage.js';

const TDX_TOKEN_URL = 'https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token';
const TDX_API_BASE = 'https://tdx.transportdata.tw/api/basic';
const CWA_API_BASE = 'https://opendata.cwa.gov.tw/api/v1/rest/datastore';
const REQUEST_TIMEOUT_MS = 8000;

function fetchWithTimeout(url, options = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
}

function taipeiMinutesOfDay(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Taipei',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).formatToParts(date);
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? date.getHours());
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? date.getMinutes());
    return (h === 24 ? 0 : h) * 60 + m;
  } catch {
    return date.getHours() * 60 + date.getMinutes();
  }
}

function parseTimeStrToMinutes(timeStr) {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const m = timeStr.match(/(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min)) return null;
  return h * 60 + min;
}

function diffMinutesFromNow(targetMinutesOfDay, nowMinutesOfDay) {
  let diff = targetMinutesOfDay - nowMinutesOfDay;
  if (diff < -720) diff += 1440;
  if (diff > 720) diff -= 1440;
  return diff;
}

function minutesUntilIso(isoStr, nowDate = new Date()) {
  if (!isoStr || typeof isoStr !== 'string') return null;
  const parsed = Date.parse(isoStr);
  if (Number.isNaN(parsed)) return null;
  return Math.max(0, Math.floor((parsed - nowDate.getTime()) / 60000));
}

export function busEntryKey(tdxRouteName, direction, stopName) {
  return `${tdxRouteName}|${direction}|${stopName}`;
}

/**
 * Parse TDX Bus EstimatedTimeOfArrival (N1) JSON rows.
 * EstimateTime is in seconds as of SrcUpdateTime/UpdateTime; subtract elapsed lag (up to 180s)
 * and floor to minutes to stay aligned with Bus+ / eBus.
 */
export function parseTdxBusEstimates(rows, nowDate = new Date()) {
  const busMap = {};
  if (!Array.isArray(rows)) return busMap;

  for (const row of rows) {
    const routeName = row?.RouteName?.Zh_tw || row?.RouteName || '';
    const stopName = row?.StopName?.Zh_tw || row?.StopName || '';
    const direction = Number(row?.Direction);
    if (!routeName || !stopName || !Number.isFinite(direction)) continue;

    const status = Number.isFinite(Number(row?.StopStatus)) ? Number(row.StopStatus) : 0;
    const refTs = Date.parse(row?.SrcUpdateTime || row?.UpdateTime || '');
    const elapsedSec = Number.isNaN(refTs)
      ? 0
      : Math.max(0, Math.min(180, (nowDate.getTime() - refTs) / 1000));

    const toCountdownMin = (rawSec) => Math.max(0, Math.floor((Number(rawSec) - elapsedSec) / 60));
    const candidates = [];

    if (status === 0 && Number.isFinite(Number(row?.EstimateTime))) {
      candidates.push(toCountdownMin(row.EstimateTime));
    }
    if (Array.isArray(row?.Estimates)) {
      for (const est of row.Estimates) {
        if (Number.isFinite(Number(est?.EstimateTime))) {
          candidates.push(toCountdownMin(est.EstimateTime));
        }
      }
    }
    if (row?.NextBusTime && (status === 0 || status === 1)) {
      const nextMin = minutesUntilIso(row.NextBusTime, nowDate);
      if (nextMin !== null) candidates.push(nextMin);
    }

    const estimatesMin = [...new Set(candidates)].sort((a, b) => a - b);
    const estimateMin = estimatesMin.length > 0 ? estimatesMin[0] : null;

    const entry = {
      routeName,
      direction,
      stopName,
      estimateMin,
      estimatesMin,
      status,
      nextBusTime: row?.NextBusTime || null,
      plateNumb: row?.PlateNumb || '',
      isLastBus: Boolean(row?.IsLastBus),
      updateTime: row?.UpdateTime || null
    };

    const key = busEntryKey(routeName, direction, stopName);
    const existing = busMap[key];
    // Merge estimates when duplicate sub-routes exist, preferring sooner arrival
    if (!existing) {
      busMap[key] = entry;
    } else {
      const merged = [...new Set([...(existing.estimatesMin || []), ...estimatesMin])].sort((a, b) => a - b);
      const preferNew =
        (existing.estimateMin === null && entry.estimateMin !== null) ||
        (existing.estimateMin !== null && entry.estimateMin !== null && entry.estimateMin < existing.estimateMin);
      busMap[key] = {
        ...(preferNew ? entry : existing),
        estimatesMin: merged,
        estimateMin: merged.length > 0 ? merged[0] : null
      };
    }
  }
  return busMap;
}

/**
 * Parse TDX TRA v3 StationLiveBoard JSON (handles { StationLiveBoards: [...] } or direct array).
 * On Western Trunk Line: Direction 1 (odd TrainNo) = Southbound (臺北→樹林),
 * Direction 0 (even TrainNo) = Northbound (樹林→臺北).
 */
export function parseTdxTraLiveBoard(payload, nowDate = new Date()) {
  const result = {
    '1000': { south: [], north: [] },
    '1020': { south: [], north: [] },
    '1040': { south: [], north: [] }
  };

  const rows = Array.isArray(payload)
    ? payload
    : (Array.isArray(payload?.StationLiveBoards) ? payload.StationLiveBoards : []);

  const nowMins = taipeiMinutesOfDay(nowDate);

  for (const row of rows) {
    const stationId = String(row?.StationID || '');
    if (!stationId) continue;
    if (!result[stationId]) result[stationId] = { south: [], north: [] };

    const trainNo = String(row?.TrainNo || '');
    const numericNo = Number.parseInt(trainNo, 10);
    let dirKey = null;
    if (row?.Direction === 1 || row?.Direction === '1') {
      dirKey = 'south';
    } else if (row?.Direction === 0 || row?.Direction === '0') {
      dirKey = 'north';
    } else if (Number.isFinite(numericNo)) {
      dirKey = numericNo % 2 === 1 ? 'south' : 'north';
    }
    if (!dirKey) continue;

    const scheduledTime = row?.ScheduledDepartureTime || row?.ScheduledArrivalTime || '';
    const schedMins = parseTimeStrToMinutes(scheduledTime);
    if (schedMins === null) continue;

    const delayMin = Math.max(0, Number(row?.DelayTime) || 0);
    const baseDiff = diffMinutesFromNow(schedMins, nowMins);
    const effectiveDepMin = baseDiff + delayMin;

    // Filter out trains that already departed more than 2 minutes ago
    if (effectiveDepMin < -2) continue;

    const trainType = row?.TrainTypeName?.Zh_tw || row?.TrainTypeName || '列車';
    const endingStation = row?.EndingStationName?.Zh_tw || row?.EndingStationName || '';

    result[stationId][dirKey].push({
      trainNo,
      trainType,
      endingStation,
      scheduledTime: scheduledTime.slice(0, 5),
      delayMin,
      effectiveDepMin: Math.max(0, effectiveDepMin),
      platform: row?.Platform || ''
    });
  }

  for (const sid of Object.keys(result)) {
    result[sid].south.sort((a, b) => a.effectiveDepMin - b.effectiveDepMin);
    result[sid].north.sort((a, b) => a.effectiveDepMin - b.effectiveDepMin);
  }
  return result;
}

/**
 * Parse TDX TRA v3 DailyStationTimetable/Today into { [stationId]: { south: [...], north: [...] } }
 */
export function parseTdxTraTimetable(payload) {
  const result = {
    '1000': { south: [], north: [] },
    '1020': { south: [], north: [] },
    '1040': { south: [], north: [] }
  };
  const blocks = Array.isArray(payload)
    ? payload
    : (Array.isArray(payload?.StationTimetables) ? payload.StationTimetables : []);

  for (const block of blocks) {
    const stationId = String(block?.StationID || '');
    if (!stationId) continue;
    if (!result[stationId]) result[stationId] = { south: [], north: [] };

    const blockDir = block?.Direction;
    const rows = Array.isArray(block?.TimeTables) ? block.TimeTables : [];
    for (const row of rows) {
      const trainNo = String(row?.TrainNo || '');
      if (!trainNo) continue;
      const numericNo = Number.parseInt(trainNo, 10);
      let dirKey = null;
      if (blockDir === 1 || blockDir === '1') {
        dirKey = 'south';
      } else if (blockDir === 0 || blockDir === '0') {
        dirKey = 'north';
      } else if (Number.isFinite(numericNo)) {
        dirKey = numericNo % 2 === 1 ? 'south' : 'north';
      }
      if (!dirKey) continue;

      const scheduledTime = row?.DepartureTime || row?.ArrivalTime || '';
      if (parseTimeStrToMinutes(scheduledTime) === null) continue;
      const trainType = row?.TrainTypeName?.Zh_tw || row?.TrainTypeName || '列車';
      const endingStation = row?.EndingStationName?.Zh_tw || row?.EndingStationName || '';

      if (!result[stationId][dirKey].some((t) => t.trainNo === trainNo)) {
        result[stationId][dirKey].push({
          trainNo,
          trainType,
          endingStation,
          scheduledTime: scheduledTime.slice(0, 5)
        });
      }
    }
  }
  return result;
}

/**
 * Merge today's cached station timetable with live StationLiveBoard DelayTime.
 * Filters 1000/1020 southbound to trains that also stop at Shulin (1040),
 * and 1040/1020 northbound to trains that also stop at Taipei (1000).
 */
export function mergeTraTimetableWithLive(timetableMap, liveMap, nowDate = new Date()) {
  if (!timetableMap) return liveMap;
  const nowMins = taipeiMinutesOfDay(nowDate);
  const shulinSouthSet = new Set((timetableMap['1040']?.south || []).map((t) => t.trainNo));
  const tpeNorthSet = new Set((timetableMap['1000']?.north || []).map((t) => t.trainNo));

  const merged = {
    '1000': { south: [], north: [] },
    '1020': { south: [], north: [] },
    '1040': { south: [], north: [] }
  };

  for (const sid of Object.keys(merged)) {
    for (const dirKey of ['south', 'north']) {
      const liveList = liveMap?.[sid]?.[dirKey] || [];
      const liveByTrain = new Map(liveList.map((t) => [t.trainNo, t]));
      const schedList = timetableMap?.[sid]?.[dirKey] || [];
      const seen = new Set();

      for (const item of schedList) {
        if (dirKey === 'south' && (sid === '1000' || sid === '1020') && shulinSouthSet.size > 0 && !shulinSouthSet.has(item.trainNo)) {
          continue;
        }
        if (dirKey === 'north' && (sid === '1040' || sid === '1020') && tpeNorthSet.size > 0 && !tpeNorthSet.has(item.trainNo)) {
          continue;
        }
        const schedMins = parseTimeStrToMinutes(item.scheduledTime);
        if (schedMins === null) continue;
        const live = liveByTrain.get(item.trainNo);
        const delayMin = live ? live.delayMin : 0;
        const baseDiff = diffMinutesFromNow(schedMins, nowMins);
        const effectiveDepMin = baseDiff + delayMin;
        if (effectiveDepMin < -2) continue;

        seen.add(item.trainNo);
        merged[sid][dirKey].push({
          trainNo: item.trainNo,
          trainType: live?.trainType || item.trainType,
          endingStation: live?.endingStation || item.endingStation,
          scheduledTime: item.scheduledTime,
          delayMin,
          effectiveDepMin: Math.max(0, effectiveDepMin),
          platform: live?.platform || ''
        });
      }

      for (const live of liveList) {
        if (!seen.has(live.trainNo)) {
          merged[sid][dirKey].push(live);
        }
      }
      merged[sid][dirKey].sort((a, b) => a.effectiveDepMin - b.effectiveDepMin);
    }
  }
  return merged;
}

/**
 * Parse TDX Bike Availability v2 JSON rows.
 */
export function parseTdxYouBike(rows) {
  const map = {};
  if (!Array.isArray(rows)) return map;

  for (const row of rows) {
    const uid = row?.StationUID;
    if (!uid) continue;
    const rent = Number.isFinite(Number(row?.AvailableRentBikes))
      ? Number(row.AvailableRentBikes)
      : 0;
    const ret = Number.isFinite(Number(row?.AvailableReturnBikes))
      ? Number(row.AvailableReturnBikes)
      : 0;
    const detail = row?.AvailableRentBikesDetail || null;
    map[uid] = {
      uid,
      rent,
      ret,
      generalBikes: detail ? (Number(detail.GeneralBikes) || 0) : rent,
      electricBikes: detail ? (Number(detail.ElectricBikes) || 0) : 0,
      serviceStatus: Number.isFinite(Number(row?.ServiceStatus)) ? Number(row.ServiceStatus) : 1,
      updateTime: row?.UpdateTime || row?.SrcUpdateTime || null
    };
  }
  return map;
}

function readElementValue(valObj, targetKeys) {
  if (!valObj) return null;
  if (typeof valObj === 'string' || typeof valObj === 'number') return String(valObj);
  for (const k of targetKeys) {
    if (valObj[k] !== undefined && valObj[k] !== null && valObj[k] !== '') {
      return String(valObj[k]);
    }
  }
  const first = Object.values(valObj)[0];
  return first !== undefined && first !== null ? String(first) : null;
}

function pickNearestSlot(times, nowMs) {
  if (!Array.isArray(times) || times.length === 0) return null;
  let best = times[0];
  let bestScore = Infinity;
  for (const slot of times) {
    const startMs = Date.parse(slot?.StartTime || slot?.startTime || '');
    const endMs = Date.parse(slot?.EndTime || slot?.endTime || '');
    const dataMs = Date.parse(slot?.DataTime || slot?.dataTime || '');
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && nowMs >= startMs && nowMs <= endMs) {
      return slot;
    }
    const refMs = !Number.isNaN(dataMs) ? dataMs : startMs;
    if (!Number.isNaN(refMs)) {
      const dist = Math.abs(refMs - nowMs);
      if (dist < bestScore) {
        bestScore = dist;
        best = slot;
      }
    }
  }
  return best;
}

/**
 * Defensively parse CWA F-D0047-069 (新北市未來3天鄉鎮預報) supporting BOTH
 * PascalCase (Locations/Location/WeatherElement/Time/ElementValue) and
 * legacy camelCase (locations/location/weatherElement/time/elementValue).
 */
export function parseCwaForecast(payload, { locationName = '樹林區', nowDate = new Date() } = {}) {
  const records = payload?.records || payload?.Records;
  const locationGroups = records?.Locations || records?.locations;
  if (!Array.isArray(locationGroups) || locationGroups.length === 0) {
    throw new Error('中央氣象署回傳格式缺少 Locations');
  }

  const group = locationGroups[0];
  const locations = group?.Location || group?.location;
  if (!Array.isArray(locations) || locations.length === 0) {
    throw new Error('中央氣象署回傳格式缺少 Location');
  }

  const loc = locations.find((l) => (l?.LocationName || l?.locationName) === locationName) || locations[0];
  const elements = loc?.WeatherElement || loc?.weatherElement || [];
  const nowMs = nowDate.getTime();

  let temp = null;
  let pop = null;
  let wx = '';

  for (const el of elements) {
    const name = String(el?.ElementName || el?.elementName || '');
    const times = el?.Time || el?.time || [];
    const slot = pickNearestSlot(times, nowMs);
    if (!slot) continue;
    const rawVals = slot?.ElementValue || slot?.elementValue;
    const valObj = Array.isArray(rawVals) ? rawVals[0] : rawVals;

    if (temp === null && (name === '溫度' || name === 'T')) {
      const v = readElementValue(valObj, ['Temperature', 'value']);
      const n = Number(v);
      if (Number.isFinite(n)) temp = n;
    } else if (
      pop === null &&
      (name === '3小時降雨機率' || name === 'PoP3h' || name === '6小時降雨機率' || name === 'PoP6h' || name === '12小時降雨機率' || name === 'PoP12h')
    ) {
      const v = readElementValue(valObj, ['ProbabilityOfPrecipitation', 'value']);
      const n = Number(v);
      if (Number.isFinite(n)) pop = n;
    } else if (!wx && (name === '天氣現象' || name === 'Wx')) {
      const v = readElementValue(valObj, ['Weather', 'value']);
      if (v) wx = v;
    }
  }

  if (temp === null && pop === null) {
    throw new Error('無法解析樹林區氣溫或降雨機率');
  }

  return {
    source: 'CWA',
    locationName: loc?.LocationName || loc?.locationName || locationName,
    temp: temp ?? 22,
    pop: pop ?? 0,
    wx: wx || (pop !== null && pop >= 50 ? '陣雨' : '多雲'),
    updatedAt: nowDate.toISOString()
  };
}

function buildTdxUrl(pathWithQuery, proxyBaseUrl) {
  const full = `${TDX_API_BASE}${pathWithQuery}`;
  if (proxyBaseUrl) {
    return `${proxyBaseUrl}/proxy/tdx?url=${encodeURIComponent(full)}`;
  }
  return full;
}

function buildCwaUrl(apiKey, proxyBaseUrl) {
  const qs = new URLSearchParams({
    Authorization: apiKey,
    LocationName: '樹林區',
    format: 'JSON'
  });
  const full = `${CWA_API_BASE}/F-D0047-069?${qs.toString()}`;
  if (proxyBaseUrl) {
    return `${proxyBaseUrl}/proxy/cwa?url=${encodeURIComponent(full)}`;
  }
  return full;
}

async function getTdxToken(creds, { forceRefresh = false } = {}) {
  if (!creds.tdxClientId || !creds.tdxClientSecret) {
    throw new Error('尚未填寫 TDX Client ID / Client Secret');
  }
  if (!forceRefresh) {
    const cached = loadCachedToken();
    if (cached) return cached.accessToken;
  }

  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: creds.tdxClientId,
    client_secret: creds.tdxClientSecret
  });

  const url = creds.proxyBaseUrl ? `${creds.proxyBaseUrl}/proxy/tdx-token` : TDX_TOKEN_URL;
  const res = await fetchWithTimeout(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  });
  addQuotaCalls(1);

  if (!res.ok) {
    throw new Error(`TDX 驗證失敗 (HTTP ${res.status})`);
  }
  const data = await res.json();
  if (!data?.access_token) {
    throw new Error('TDX 未回傳 access_token');
  }
  saveCachedToken(data.access_token, Number(data.expires_in) || 86400);
  return data.access_token;
}

async function fetchTdxJson(pathWithQuery, creds, token) {
  const url = buildTdxUrl(pathWithQuery, creds.proxyBaseUrl);
  let res = await fetchWithTimeout(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json'
    }
  });
  addQuotaCalls(1);

  // Retry once on 401 with refreshed token
  if (res.status === 401) {
    clearCachedToken();
    const freshToken = await getTdxToken(creds, { forceRefresh: true });
    res = await fetchWithTimeout(url, {
      headers: {
        Authorization: `Bearer ${freshToken}`,
        Accept: 'application/json'
      }
    });
    addQuotaCalls(1);
  }

  if (!res.ok) {
    throw new Error(`TDX API 錯誤 (HTTP ${res.status})`);
  }
  return res.json();
}

function buildBusFilterPath() {
  const filter = TDX_BUS_ROUTE_NAMES.map((name) => `RouteName/Zh_tw eq '${name}'`).join(' or ');
  const qs = new URLSearchParams({
    $filter: filter,
    $format: 'JSON'
  });
  return `/v2/Bus/EstimatedTimeOfArrival/City/NewTaipei?${qs.toString()}`;
}

function buildTraPath() {
  const qs = new URLSearchParams({
    $filter: "StationID eq '1000' or StationID eq '1020' or StationID eq '1040'",
    $format: 'JSON'
  });
  return `/v3/Rail/TRA/StationLiveBoard?${qs.toString()}`;
}

function buildTraTimetablePath() {
  const qs = new URLSearchParams({
    $filter: "StationID eq '1000' or StationID eq '1020' or StationID eq '1040'",
    $format: 'JSON'
  });
  return `/v3/Rail/TRA/DailyStationTimetable/Today?${qs.toString()}`;
}

function buildYouBikePath() {
  const uids = Object.values(YOUBIKE_STATIONS).map((s) => `StationUID eq '${s.uid}'`).join(' or ');
  const qs = new URLSearchParams({
    $filter: uids,
    $format: 'JSON'
  });
  return `/v2/Bike/Availability/City/NewTaipei?${qs.toString()}`;
}

function formatCorsHint(err) {
  const msg = String(err?.message || err || '');
  if (err?.name === 'AbortError') return '連線逾時 (8 秒)';
  if (msg.includes('Failed to fetch') || msg.includes('Load failed') || msg.includes('NetworkError')) {
    return '瀏覽器可能因 CORS 或網路阻擋，可改用本機代理伺服器或官方連結兜底';
  }
  return msg;
}

/**
 * Strictly manual-only refresh: at most 4 merged calls in parallel (plus 1/day cached TRA timetable).
 */
export async function refreshAllLiveData(creds, previousSnapshot = null) {
  const nowDate = new Date();
  const hasTdx = Boolean(creds.tdxClientId && creds.tdxClientSecret);
  const hasCwa = Boolean(creds.cwaApiKey);

  if (!hasTdx && !hasCwa) {
    throw new Error('請先到「API與設定」填入免費 TDX 或中央氣象署 CWA 金鑰');
  }

  let token = null;
  const partialErrors = [];
  if (hasTdx) {
    try {
      token = await getTdxToken(creds);
    } catch (err) {
      partialErrors.push(`TDX 驗證：${formatCorsHint(err)}`);
    }
  }

  let cachedTimetable = loadCachedTraTimetable(nowDate);
  const tasks = {
    bus: token ? fetchTdxJson(buildBusFilterPath(), creds, token) : Promise.reject(new Error('跳過公車')),
    tra: token ? fetchTdxJson(buildTraPath(), creds, token) : Promise.reject(new Error('跳過台鐵')),
    traTimetable: (token && !cachedTimetable)
      ? fetchTdxJson(buildTraTimetablePath(), creds, token)
      : Promise.resolve(null),
    youbike: token ? fetchTdxJson(buildYouBikePath(), creds, token) : Promise.reject(new Error('跳過 YouBike')),
    weather: hasCwa
      ? fetchWithTimeout(buildCwaUrl(creds.cwaApiKey, creds.proxyBaseUrl)).then(async (r) => {
          addQuotaCalls(1);
          if (!r.ok) throw new Error(`CWA HTTP ${r.status}`);
          return r.json();
        })
      : Promise.reject(new Error('尚未填入 CWA 授權碼'))
  };

  const keys = Object.keys(tasks);
  const settled = await Promise.allSettled(keys.map((k) => tasks[k]));
  const mapResult = Object.fromEntries(keys.map((k, i) => [k, settled[i]]));

  let busMap = previousSnapshot?.busMap || {};
  let traMap = previousSnapshot?.traMap || { '1000': { south: [], north: [] }, '1020': { south: [], north: [] }, '1040': { south: [], north: [] } };
  let youbikeMap = previousSnapshot?.youbikeMap || {};
  let weather = previousSnapshot?.weather || null;
  let anySuccess = false;

  if (mapResult.bus.status === 'fulfilled') {
    busMap = parseTdxBusEstimates(mapResult.bus.value, nowDate);
    anySuccess = true;
  } else if (token) {
    partialErrors.push(`公車：${formatCorsHint(mapResult.bus.reason)}`);
  }

  if (mapResult.traTimetable.status === 'fulfilled' && mapResult.traTimetable.value) {
    cachedTimetable = parseTdxTraTimetable(mapResult.traTimetable.value);
    saveCachedTraTimetable(cachedTimetable, nowDate);
  }

  if (mapResult.tra.status === 'fulfilled') {
    const liveTra = parseTdxTraLiveBoard(mapResult.tra.value, nowDate);
    traMap = mergeTraTimetableWithLive(cachedTimetable, liveTra, nowDate);
    anySuccess = true;
  } else if (cachedTimetable) {
    traMap = mergeTraTimetableWithLive(cachedTimetable, { '1000': { south: [], north: [] }, '1020': { south: [], north: [] }, '1040': { south: [], north: [] } }, nowDate);
    anySuccess = true;
  } else if (token) {
    partialErrors.push(`台鐵：${formatCorsHint(mapResult.tra.reason)}`);
  }

  if (mapResult.youbike.status === 'fulfilled') {
    youbikeMap = parseTdxYouBike(mapResult.youbike.value);
    anySuccess = true;
  } else if (token) {
    partialErrors.push(`YouBike：${formatCorsHint(mapResult.youbike.reason)}`);
  }

  if (mapResult.weather.status === 'fulfilled') {
    try {
      weather = parseCwaForecast(mapResult.weather.value, { locationName: '樹林區', nowDate });
      anySuccess = true;
    } catch (err) {
      partialErrors.push(`氣象署：${err.message}`);
    }
  } else if (hasCwa) {
    partialErrors.push(`氣象署：${formatCorsHint(mapResult.weather.reason)}`);
  }

  addQuotaCalls(0, { updateCooldown: true, now: nowDate });

  if (!anySuccess) {
    const errMsg = partialErrors.join('；') || '全部資料來源連線失敗';
    const err = new Error(errMsg);
    err.partialErrors = partialErrors;
    throw err;
  }

  return {
    mode: 'live',
    fetchedAt: nowDate.toISOString(),
    busMap,
    traMap,
    youbikeMap,
    weather,
    partialErrors
  };
}

/**
 * Single targeted request while boarded (when user taps "快到站了，手動查下一段").
 */
export async function refreshSingleNextLeg(legType, creds, currentSnapshot) {
  const token = await getTdxToken(creds);
  const nowDate = new Date();
  const next = {
    ...(currentSnapshot || {}),
    mode: 'live',
    fetchedAt: nowDate.toISOString()
  };

  if (legType === 'youbike') {
    const rows = await fetchTdxJson(buildYouBikePath(), creds, token);
    next.youbikeMap = parseTdxYouBike(rows);
  } else if (legType === 'tra') {
    const payload = await fetchTdxJson(buildTraPath(), creds, token);
    next.traMap = parseTdxTraLiveBoard(payload, nowDate);
  } else {
    const rows = await fetchTdxJson(buildBusFilterPath(), creds, token);
    next.busMap = parseTdxBusEstimates(rows, nowDate);
  }
  return next;
}

/**
 * Lightweight API key test in Settings tab.
 */
export async function testApiConnection(creds) {
  const results = { tdx: null, cwa: null };
  if (creds.tdxClientId && creds.tdxClientSecret) {
    try {
      const token = await getTdxToken(creds, { forceRefresh: true });
      const qs = new URLSearchParams({
        $filter: "RouteName/Zh_tw eq '843'",
        $top: '1',
        $format: 'JSON'
      });
      await fetchTdxJson(`/v2/Bus/EstimatedTimeOfArrival/City/NewTaipei?${qs.toString()}`, creds, token);
      results.tdx = { ok: true, message: 'TDX 連線成功（已快取 Token 約 23 小時）' };
    } catch (err) {
      results.tdx = { ok: false, message: formatCorsHint(err) };
    }
  } else {
    results.tdx = { ok: false, message: '未填入 TDX 金鑰' };
  }

  if (creds.cwaApiKey) {
    try {
      const res = await fetchWithTimeout(buildCwaUrl(creds.cwaApiKey, creds.proxyBaseUrl));
      addQuotaCalls(1);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const w = parseCwaForecast(json);
      results.cwa = { ok: true, message: `CWA 連線成功（樹林區 ${w.temp}°C・降雨 ${w.pop}%）` };
    } catch (err) {
      results.cwa = { ok: false, message: formatCorsHint(err) };
    }
  } else {
    results.cwa = { ok: false, message: '未填入 CWA 授權碼' };
  }
  return results;
}

function addMinutesClock(baseDate, offsetMin) {
  const d = new Date(baseDate.getTime() + offsetMin * 60000);
  return d.toTimeString().slice(0, 5);
}

/**
 * Deterministic, realistic demo snapshot builder (never mixed into live mode).
 */
export function buildDemoSnapshot(scenarios = {}, nowDate = new Date()) {
  const weatherPreset = scenarios.weatherPreset || 'comfort';
  const traDelay = Boolean(scenarios.simulateTraDelay);
  const miss858 = Boolean(scenarios.miss858);
  const miss843 = Boolean(scenarios.miss843);
  const noRearYouBike = Boolean(scenarios.noRearYouBike);

  const weatherPresets = {
    comfort: { source: 'CWA（模擬）', locationName: '樹林區', temp: 23, pop: 10, wx: '多雲時晴', updatedAt: nowDate.toISOString() },
    rain:    { source: 'CWA（模擬）', locationName: '樹林區', temp: 19, pop: 80, wx: '短暫陣雨', updatedAt: nowDate.toISOString() },
    cold:    { source: 'CWA（模擬）', locationName: '樹林區', temp: 12, pop: 20, wx: '陰冷', updatedAt: nowDate.toISOString() },
    hot:     { source: 'CWA（模擬）', locationName: '樹林區', temp: 35, pop: 10, wx: '晴朗炎熱', updatedAt: nowDate.toISOString() }
  };

  const makeBus = (key, dir, stopName, min, plate = '') => {
    const r = BUS_ROUTES[key];
    return {
      routeName: r.tdxRouteName,
      direction: dir,
      stopName,
      estimateMin: min,
      status: 0,
      nextBusTime: null,
      plateNumb: plate,
      isLastBus: false,
      updateTime: nowDate.toISOString()
    };
  };

  const busMap = {};
  const put = (b) => { busMap[busEntryKey(b.routeName, b.direction, b.stopName)] = b; };

  // Homebound from 樹林後火車站
  if (miss858) {
    put({ ...makeBus('858', 0, '樹林後火車站', null, ''), status: 1 });
    put({ ...makeBus('859', 1, '樹林後火車站', null, ''), status: 1 });
  } else {
    put(makeBus('858', 0, '樹林後火車站', 5, 'KKB-1526'));
    put(makeBus('859', 1, '樹林後火車站', 9, 'KKB-1577'));
  }
  put(makeBus('藍38', 1, '樹林後火車站', 6, '401-U5'));
  put(makeBus('橘26', 0, '樹林後火車站', 8, 'KKA-7512'));

  // Homebound from 捷運亞東醫院站 / 府中站(館前西路口)
  put(makeBus('843', 1, '捷運亞東醫院站', miss843 ? 35 : 6, 'KKA-1971'));
  put(makeBus('843', 1, '館前西路口', miss843 ? 31 : 2, 'KKA-1971'));
  put(makeBus('712', 1, '捷運亞東醫院站', 10, 'KKA-7513'));
  put(makeBus('藍37', 1, '捷運亞東醫院站', 13, '417-U5'));

  // Homebound from 捷運迴龍站
  put(makeBus('985', 0, '捷運迴龍站', 7, '139-U5'));

  // Outbound from 家樂福公司 / 三東紡織
  put(makeBus('843', 0, '家樂福公司', miss843 ? 34 : 5, 'KKA-1972'));
  put(makeBus('858', 1, '家樂福公司', 6, 'KKB-1528'));
  put(makeBus('985', 1, '家樂福公司', 8, '141-U5'));
  put(makeBus('712', 0, '三東紡織', 11, 'KKA-7515'));

  const extraDelay = traDelay ? 10 : 0;
  const traMap = {
    '1000': {
      south: [
        { trainNo: '1181', trainType: '區間車', endingStation: '苗栗', scheduledTime: addMinutesClock(nowDate, 8), delayMin: 1 + extraDelay, effectiveDepMin: 9 + extraDelay, platform: '3' },
        { trainNo: '1183', trainType: '區間車', endingStation: '新竹', scheduledTime: addMinutesClock(nowDate, 22), delayMin: extraDelay, effectiveDepMin: 22 + extraDelay, platform: '3' },
        { trainNo: '1185', trainType: '區間快', endingStation: '中壢', scheduledTime: addMinutesClock(nowDate, 36), delayMin: 2 + extraDelay, effectiveDepMin: 38 + extraDelay, platform: '3' }
      ],
      north: []
    },
    '1020': {
      south: [
        { trainNo: '1181', trainType: '區間車', endingStation: '苗栗', scheduledTime: addMinutesClock(nowDate, 17), delayMin: 1 + extraDelay, effectiveDepMin: 18 + extraDelay, platform: '2' },
        { trainNo: '1183', trainType: '區間車', endingStation: '新竹', scheduledTime: addMinutesClock(nowDate, 31), delayMin: extraDelay, effectiveDepMin: 31 + extraDelay, platform: '2' }
      ],
      north: [
        { trainNo: '1182', trainType: '區間車', endingStation: '基隆', scheduledTime: addMinutesClock(nowDate, 23), delayMin: 1 + extraDelay, effectiveDepMin: 24 + extraDelay, platform: '1' }
      ]
    },
    '1040': {
      south: [],
      north: [
        { trainNo: '1182', trainType: '區間車', endingStation: '基隆', scheduledTime: addMinutesClock(nowDate, 17), delayMin: 1 + extraDelay, effectiveDepMin: 18 + extraDelay, platform: '1' },
        { trainNo: '1184', trainType: '區間車', endingStation: '七堵', scheduledTime: addMinutesClock(nowDate, 31), delayMin: extraDelay, effectiveDepMin: 31 + extraDelay, platform: '1' }
      ]
    }
  };

  const youbikeMap = {
    [YOUBIKE_STATIONS.shulinRear.uid]: {
      uid: YOUBIKE_STATIONS.shulinRear.uid,
      rent: noRearYouBike ? 0 : 12,
      ret: 21,
      generalBikes: noRearYouBike ? 0 : 11,
      electricBikes: noRearYouBike ? 0 : 1,
      serviceStatus: 1,
      updateTime: nowDate.toISOString()
    },
    [YOUBIKE_STATIONS.shulinRearPark.uid]: {
      uid: YOUBIKE_STATIONS.shulinRearPark.uid,
      rent: noRearYouBike ? 0 : 8,
      ret: 34,
      generalBikes: noRearYouBike ? 0 : 8,
      electricBikes: 0,
      serviceStatus: 1,
      updateTime: nowDate.toISOString()
    },
    [YOUBIKE_STATIONS.wenlin.uid]: {
      uid: YOUBIKE_STATIONS.wenlin.uid,
      rent: 9,
      ret: 18,
      generalBikes: 8,
      electricBikes: 1,
      serviceStatus: 1,
      updateTime: nowDate.toISOString()
    }
  };

  return {
    mode: 'demo',
    fetchedAt: nowDate.toISOString(),
    busMap,
    traMap,
    youbikeMap,
    weather: weatherPresets[weatherPreset] || weatherPresets.comfort,
    partialErrors: []
  };
}
