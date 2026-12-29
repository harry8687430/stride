import {
  DEFAULT_DESTINATIONS,
  DEFAULT_WALK_OVERRIDES
} from '../config/routes.js';

const STORAGE_KEYS = {
  prefs: 'commute_shulin_prefs_v1',
  creds: 'commute_shulin_creds_v1',
  token: 'commute_shulin_tdx_token_v1',
  quota: 'commute_shulin_quota_v1',
  snapshot: 'commute_shulin_snapshot_v1',
  trip: 'commute_shulin_active_trip_v1',
  traTimetable: 'commute_shulin_tra_timetable_v1'
};

export function taipeiDateKey(now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Taipei',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function defaultPrefs() {
  return {
    origin: '樹林火車站',
    originCoords: null,
    originFromGps: false,
    originCustom: false,
    selectedDestId: 'home',
    strategy: 'fastest',
    theme: 'auto', // 'auto' | 'light' | 'dark'
    showBackup: true,
    dataMode: 'demo', // 'demo' | 'live'
    destinations: DEFAULT_DESTINATIONS.map((d) => ({ ...d })),
    destUsage: {},
    walkOverrides: { ...DEFAULT_WALK_OVERRIDES }
  };
}

export function loadPrefs() {
  const saved = readJson(STORAGE_KEYS.prefs, null);
  const base = defaultPrefs();
  if (!saved || typeof saved !== 'object') return base;
  return {
    ...base,
    ...saved,
    destinations: Array.isArray(saved.destinations) && saved.destinations.length
      ? saved.destinations
      : base.destinations,
    destUsage: saved.destUsage && typeof saved.destUsage === 'object'
      ? { ...saved.destUsage }
      : {},
    walkOverrides: {
      ...base.walkOverrides,
      ...(saved.walkOverrides && typeof saved.walkOverrides === 'object' ? saved.walkOverrides : {})
    }
  };
}

export function savePrefs(prefs) {
  writeJson(STORAGE_KEYS.prefs, prefs);
}

export function loadCreds() {
  const saved = readJson(STORAGE_KEYS.creds, null);
  return {
    tdxClientId: saved?.tdxClientId || '',
    tdxClientSecret: saved?.tdxClientSecret || '',
    cwaApiKey: saved?.cwaApiKey || '',
    proxyBaseUrl: saved?.proxyBaseUrl || ''
  };
}

export function saveCreds(creds) {
  writeJson(STORAGE_KEYS.creds, {
    tdxClientId: (creds.tdxClientId || '').trim(),
    tdxClientSecret: (creds.tdxClientSecret || '').trim(),
    cwaApiKey: (creds.cwaApiKey || '').trim(),
    proxyBaseUrl: (creds.proxyBaseUrl || '').trim().replace(/\/+$/, '')
  });
}

export function clearCreds() {
  localStorage.removeItem(STORAGE_KEYS.creds);
  localStorage.removeItem(STORAGE_KEYS.token);
}

export function loadCachedToken() {
  const tok = readJson(STORAGE_KEYS.token, null);
  if (!tok || !tok.accessToken || !tok.expiresAt) return null;
  // Require at least 5 minutes remaining before reuse
  if (tok.expiresAt - Date.now() < 5 * 60 * 1000) return null;
  return tok;
}

export function saveCachedToken(accessToken, expiresInSec = 86400) {
  // Reuse for ~23 hours max to avoid edge-of-expiry 401s
  const safeMs = Math.max(60, Math.min(expiresInSec - 300, 23 * 3600)) * 1000;
  writeJson(STORAGE_KEYS.token, {
    accessToken,
    expiresAt: Date.now() + safeMs
  });
}

export function clearCachedToken() {
  localStorage.removeItem(STORAGE_KEYS.token);
}

export function loadQuota(now = new Date()) {
  const today = taipeiDateKey(now);
  const q = readJson(STORAGE_KEYS.quota, null);
  if (!q || q.date !== today) {
    return { date: today, count: 0, lastRefreshAt: q?.lastRefreshAt || 0 };
  }
  return {
    date: today,
    count: Number(q.count) || 0,
    lastRefreshAt: Number(q.lastRefreshAt) || 0
  };
}

export function addQuotaCalls(delta, { updateCooldown = false, now = new Date() } = {}) {
  const q = loadQuota(now);
  q.count += Math.max(0, Number(delta) || 0);
  if (updateCooldown) q.lastRefreshAt = now.getTime();
  writeJson(STORAGE_KEYS.quota, q);
  return q;
}

export function loadLastSnapshot() {
  return readJson(STORAGE_KEYS.snapshot, null);
}

export function saveLastSnapshot(snapshot) {
  writeJson(STORAGE_KEYS.snapshot, snapshot);
}

export function loadActiveTrip() {
  return readJson(STORAGE_KEYS.trip, null);
}

export function saveActiveTrip(trip) {
  if (!trip) {
    localStorage.removeItem(STORAGE_KEYS.trip);
  } else {
    writeJson(STORAGE_KEYS.trip, trip);
  }
}

// Export safe config JSON (API secrets omitted intentionally)
export function exportSafeConfig(prefs) {
  return JSON.stringify(
    {
      version: 1,
      exportedAt: new Date().toISOString(),
      destinations: prefs.destinations,
      walkOverrides: prefs.walkOverrides,
      strategy: prefs.strategy,
      theme: prefs.theme,
      showBackup: prefs.showBackup,
      origin: prefs.origin
    },
    null,
    2
  );
}

export function importSafeConfig(jsonText, currentPrefs) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('設定檔格式不正確');
  }
  const next = { ...currentPrefs };
  if (Array.isArray(parsed.destinations) && parsed.destinations.length > 0) {
    const cleaned = parsed.destinations
      .filter((d) => d && typeof d.label === 'string' && d.label.trim())
      .map((d, i) => ({
        id: typeof d.id === 'string' && d.id ? d.id : `dest_${Date.now()}_${i}`,
        label: d.label.trim().slice(0, 24),
        mapsQuery: typeof d.mapsQuery === 'string' && d.mapsQuery.trim()
          ? d.mapsQuery.trim()
          : d.label.trim()
      }));
    if (cleaned.length > 0) next.destinations = cleaned;
  }
  if (parsed.walkOverrides && typeof parsed.walkOverrides === 'object') {
    const ov = { ...next.walkOverrides };
    for (const [k, v] of Object.entries(parsed.walkOverrides)) {
      if (k in ov && Number.isFinite(Number(v))) {
        ov[k] = Math.max(0, Math.min(40, Math.round(Number(v))));
      }
    }
    next.walkOverrides = ov;
  }
  if (['fastest', 'least_wait', 'safe_transfer', 'least_walk'].includes(parsed.strategy)) {
    next.strategy = parsed.strategy;
  }
  if (['auto', 'light', 'dark'].includes(parsed.theme)) {
    next.theme = parsed.theme;
  }
  if (typeof parsed.showBackup === 'boolean') {
    next.showBackup = parsed.showBackup;
  }
  return next;
}

export function loadCachedTraTimetable(now = new Date()) {
  const cached = readJson(STORAGE_KEYS.traTimetable, null);
  if (!cached || cached.dateKey !== taipeiDateKey(now) || !cached.data) return null;
  return cached.data;
}

export function saveCachedTraTimetable(data, now = new Date()) {
  writeJson(STORAGE_KEYS.traTimetable, {
    dateKey: taipeiDateKey(now),
    data
  });
}
