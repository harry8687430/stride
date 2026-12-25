import {
  PRESET_ORIGINS,
  BUS_ROUTES,
  YOUBIKE_STATIONS,
  TRA_STATIONS,
  DEFAULT_PLANS,
  DEFAULT_WALK_OVERRIDES,
  HOME_DEST_NAME,
  COOLDOWN_SEC
} from '../config/routes.js';
import {
  defaultPrefs,
  loadPrefs,
  savePrefs,
  loadCreds,
  saveCreds,
  clearCreds,
  loadCachedToken,
  clearCachedToken,
  loadQuota,
  addQuotaCalls,
  loadLastSnapshot,
  saveLastSnapshot,
  loadActiveTrip,
  saveActiveTrip,
  exportSafeConfig,
  importSafeConfig
} from '../services/storage.js';
import {
  buildDemoSnapshot,
  refreshAllLiveData,
  refreshSingleNextLeg,
  testApiConnection
} from '../services/api.js';
import {
  resolveGpsOrigin,
  classifyWeather,
  evaluateAndRankPlans,
  sortDestinations
} from '../engine/decision.js';
import {
  buildGoogleMapsTransitUrl,
  getBusOfficialUrl,
  OFFICIAL_FALLBACK_LINKS
} from '../services/deeplinks.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatClock(isoOrDate) {
  if (!isoOrDate) return '尚未更新';
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '尚未更新';
  try {
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Taipei',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(d);
  } catch {
    return d.toTimeString().slice(0, 5);
  }
}

function minutesAgo(isoStr) {
  if (!isoStr) return null;
  const ms = Date.parse(isoStr);
  if (Number.isNaN(ms)) return null;
  return Math.max(0, Math.floor((Date.now() - ms) / 60000));
}

const WALK_LABELS = {
  shulinTransferWalk: '樹林月台 → 後站公車站牌',
  sandongToHomeWalk: '三東紡織下車 → 走回家',
  wenlinToHomeWalk: '文林國小(潭興街) → 走回家',
  yadongTransferWalk: '亞東醫院捷運 → 公車站牌',
  huilongTransferWalk: '迴龍捷運 → 985 站牌',
  homeToBusStopWalk: '家樂福公司 → 附近站牌'
};

const STRATEGIES = [
  { id: 'fastest', label: '最快抵達' },
  { id: 'least_wait', label: '最少等待' },
  { id: 'safe_transfer', label: '轉乘穩健' },
  { id: 'least_walk', label: '最少步行' }
];

const WEATHER_DEMO_BUTTONS = [
  { id: 'comfort', label: '舒適 23°C' },
  { id: 'rain', label: '下雨 80%' },
  { id: 'cold', label: '很冷 12°C' },
  { id: 'hot', label: '很熱 35°C' }
];

// Application state (in-memory UI state backed by localStorage)
let prefs = loadPrefs();
let creds = loadCreds();
let activeTrip = loadActiveTrip();
let activeTab = 'decision';
let isRefreshing = false;
let cooldownRemain = 0;
let cooldownTimer = null;
let toastTimer = null;
let demoExpanded = false;
let originPickerOpen = false;
let lastGpsHubs = [];
let apiTestResult = null;
let demoScenarios = {
  weatherPreset: 'comfort',
  simulateTraDelay: false,
  miss858: false,
  miss843: false,
  noRearYouBike: false
};
let snapshot = initSnapshot();

function initSnapshot() {
  if (prefs.dataMode === 'live') {
    const cached = loadLastSnapshot();
    if (cached && cached.mode === 'live') return cached;
  }
  return buildDemoSnapshot(demoScenarios);
}

function showToast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'light' || theme === 'dark') {
    root.setAttribute('data-theme', theme);
  } else {
    root.removeAttribute('data-theme');
  }
}

function computeRemainingCooldown() {
  const q = loadQuota();
  if (!q.lastRefreshAt) return 0;
  const elapsedSec = Math.floor((Date.now() - q.lastRefreshAt) / 1000);
  return Math.max(0, COOLDOWN_SEC - elapsedSec);
}

function startCooldownTicker(initialSec = null) {
  cooldownRemain = initialSec !== null ? initialSec : computeRemainingCooldown();
  clearInterval(cooldownTimer);
  updateHeaderState();
  if (cooldownRemain <= 0) return;
  cooldownTimer = setInterval(() => {
    cooldownRemain = Math.max(0, cooldownRemain - 1);
    updateHeaderState();
    if (cooldownRemain <= 0) {
      clearInterval(cooldownTimer);
    }
  }, 1000);
}

function updateHeaderState() {
  const titles = {
    decision: '通勤決策',
    routes: '路線與方向',
    settings: 'API與設定'
  };
  document.getElementById('headerTitle').textContent = titles[activeTab] || '通勤決策';

  const subtitle = document.getElementById('headerSubtitle');
  const btn = document.getElementById('refreshBtn');
  const label = document.getElementById('refreshLabel');

  if (activeTrip) {
    subtitle.textContent = '行程進行中 · 已停止背景與手動查詢';
    btn.disabled = true;
    btn.classList.remove('loading');
    label.textContent = '已停止查詢';
  } else if (isRefreshing) {
    subtitle.textContent = '正在手動更新即時動態…';
    btn.disabled = true;
    btn.classList.add('loading');
    label.textContent = '更新中';
  } else if (cooldownRemain > 0) {
    subtitle.textContent = prefs.dataMode === 'live' ? '即時模式 · 手動更新' : '模擬模式 · 不耗 API 額度';
    btn.disabled = true;
    btn.classList.remove('loading');
    label.textContent = `冷卻 ${cooldownRemain}s`;
  } else {
    subtitle.textContent = prefs.dataMode === 'live' ? '即時模式 · 手動更新' : '模擬模式 · 不耗 API 額度';
    btn.disabled = false;
    btn.classList.remove('loading');
    label.textContent = '手動更新';
  }
}

function getSelectedDest() {
  return prefs.destinations.find((d) => d.id === prefs.selectedDestId) || prefs.destinations[0];
}

function renderStatusStrip() {
  const el = document.getElementById('statusStrip');
  const q = loadQuota();
  const isLive = prefs.dataMode === 'live';
  const ageMin = minutesAgo(snapshot?.fetchedAt);
  const isStale = isLive && ageMin !== null && ageMin >= 15;
  const hasErrors = Array.isArray(snapshot?.partialErrors) && snapshot.partialErrors.length > 0;

  let chipClass = 'mode-chip';
  let chipText = '模擬資料';
  if (isLive) {
    if (isStale || hasErrors) {
      chipClass = 'mode-chip warn';
      chipText = isStale ? `即時・已過 ${ageMin} 分` : '部分來源異常';
    } else {
      chipClass = 'mode-chip live';
      chipText = '即時資料';
    }
  }

  el.innerHTML = `
    <span class="status-left">
      <span class="${chipClass}">${escapeHtml(chipText)}</span>
      <span class="tabular">今日呼叫 ${q.count} 次</span>
    </span>
    <span class="status-right tabular">
      ${snapshot?.fetchedAt ? `更新 ${escapeHtml(formatClock(snapshot.fetchedAt))}` : '尚未更新'}
    </span>
  `;
}

function renderBoardedPanel() {
  const panel = document.getElementById('boardedPanel');
  const planning = document.getElementById('planningArea');

  if (!activeTrip) {
    panel.classList.add('hidden');
    planning.classList.remove('hidden');
    return;
  }

  panel.classList.remove('hidden');
  planning.classList.add('hidden');

  const t = activeTrip;
  const nextLegHtml = t.hasNextLeg
    ? `
      <div class="next-leg-block">
        <div class="picker-label">下一段轉乘準備</div>
        <div>
          <strong>${escapeHtml(t.nextLegDisplay)}</strong> · ${escapeHtml(t.nextLegDir)}
        </div>
        <div class="leg-stop">${escapeHtml(t.nextLegStop)}</div>
        ${t.nextLegStatus ? `<div class="metric-tag ok">${escapeHtml(t.nextLegStatus)}</div>` : ''}
        <button id="checkNextLegBtn" type="button" class="btn-secondary">
          快到站了，手動查下一段（+1 次）
        </button>
      </div>
    `
    : '';

  panel.innerHTML = `
    <div class="boarded-head">
      <div>
        <div class="boarded-status">已上車／開始騎車 · 停止所有查詢</div>
        <h2 class="boarded-title">${escapeHtml(t.legDisplay)}</h2>
        <div class="leg-dir">${escapeHtml(t.directionText)}</div>
      </div>
      <div class="winner-eta-box">
        <div class="origin-caption">預計抵達</div>
        <div class="winner-minutes tabular">${escapeHtml(t.etaClock)}</div>
      </div>
    </div>
    <div class="boarded-meta">
      <div class="meta-kv"><span>出發時間</span><span class="tabular">${escapeHtml(t.boardedAt)}</span></div>
      <div class="meta-kv"><span>目的地</span><span>${escapeHtml(t.destLabel)}</span></div>
      <div class="meta-kv"><span>背景 API 請求</span><span>已關閉（0 次）</span></div>
    </div>
    ${nextLegHtml}
    <div class="button-pair">
      <button id="arrivedBtn" type="button" class="btn-primary">已抵達目的地</button>
      <button id="resumeQueryBtn" type="button" class="btn-secondary">返回重查</button>
    </div>
  `;

  const nextBtn = document.getElementById('checkNextLegBtn');
  if (nextBtn) {
    nextBtn.addEventListener('click', async () => {
      if (prefs.dataMode === 'live') {
        try {
          nextBtn.disabled = true;
          nextBtn.textContent = '查詢中…';
          snapshot = await refreshSingleNextLeg(t.nextLegType || 'bus', creds, snapshot);
          saveLastSnapshot(snapshot);
          const { ranked } = evaluateAndRankPlans(DEFAULT_PLANS, snapshot, {
            origin: t.origin,
            destId: t.destId,
            strategy: prefs.strategy,
            walkOverrides: prefs.walkOverrides,
            showBackup: true
          });
          const samePlan = ranked.find((p) => p.id === t.planId);
          const leg2 = samePlan?.legResults?.[1];
          t.nextLegStatus = leg2
            ? `${formatClock(new Date())} 查詢：${leg2.boardClock} 發車（${leg2.statusText}）`
            : `${formatClock(new Date())} 已更新下一段`;
          showToast('已手動更新下一段轉乘動態');
        } catch (err) {
          showToast(`更新失敗：${err.message}`);
        } finally {
          saveActiveTrip(t);
          renderDecision();
        }
      } else {
        addQuotaCalls(1);
        t.nextLegStatus = `${formatClock(new Date())} 模擬查詢：約 6 分後發車`;
        saveActiveTrip(t);
        renderDecision();
        showToast('已模擬手動查詢下一段（+1 次）');
      }
    });
  }

  document.getElementById('arrivedBtn').addEventListener('click', () => {
    activeTrip = null;
    saveActiveTrip(null);
    updateHeaderState();
    renderDecision();
    showToast('行程已結束，待機不發送任何請求');
  });

  document.getElementById('resumeQueryBtn').addEventListener('click', () => {
    activeTrip = null;
    saveActiveTrip(null);
    updateHeaderState();
    renderDecision();
    showToast('已恢復查詢畫面');
  });
}

function renderWeatherAndYouBike(weatherInfo) {
  const el = document.getElementById('weatherYouBikePanel');
  const sr = snapshot?.youbikeMap?.[YOUBIKE_STATIONS.shulinRear.uid] || null;
  const srPark = snapshot?.youbikeMap?.[YOUBIKE_STATIONS.shulinRearPark.uid] || null;
  const wl = snapshot?.youbikeMap?.[YOUBIKE_STATIONS.wenlin.uid] || null;

  const tempText = weatherInfo.temp !== null ? `${weatherInfo.temp}°C` : '--°C';
  const popText = weatherInfo.pop !== null ? `降雨 ${weatherInfo.pop}%` : '降雨 --';
  const sourceText = snapshot?.weather?.source || '中央氣象署 CWA';

  const bikeNumHtml = (val) => {
    if (val === null || val === undefined) return '<strong>--</strong>';
    return `<strong class="${val > 0 ? 'num-ok' : 'num-zero'}">${val}</strong>`;
  };

  const showParkAlt = srPark && (sr?.rent === 0 || (sr?.rent ?? 0) <= 2 || !sr);
  const partialNotice = Array.isArray(snapshot?.partialErrors) && snapshot.partialErrors.length > 0
    ? `<div class="wy-divider"></div><div class="unavailable-note">${escapeHtml(snapshot.partialErrors.join('；'))}</div>`
    : '';

  el.innerHTML = `
    <div class="wy-row">
      <div class="wy-weather">
        <div class="wy-temp-line">
          <span class="wy-temp tabular">新北樹林 ${escapeHtml(tempText)}</span>
          <span class="wy-pop tabular ${weatherInfo.isBadWeather ? 'bad' : ''}">${escapeHtml(popText)}</span>
          ${weatherInfo.wx ? `<span class="wy-pop">${escapeHtml(weatherInfo.wx)}</span>` : ''}
        </div>
        <div class="wy-source">氣象來源：${escapeHtml(sourceText)}（非 AccuWeather）</div>
      </div>
      ${weatherInfo.isBadWeather ? `<span class="wy-badge">${escapeHtml(weatherInfo.label)}・少步行</span>` : ''}
    </div>
    <div class="wy-divider"></div>
    <div class="ubike-strip">
      <div class="ubike-station">
        <span class="ubike-name">樹林火車站(後站)</span>
        <span class="ubike-counts tabular">可借 ${bikeNumHtml(sr?.rent)} · 空位 ${bikeNumHtml(sr?.ret)}</span>
      </div>
      <div class="ubike-station">
        <span class="ubike-name">文林國小(潭興街)</span>
        <span class="ubike-counts tabular">可借 ${bikeNumHtml(wl?.rent)} · 空位 ${bikeNumHtml(wl?.ret)}</span>
      </div>
    </div>
    ${showParkAlt ? `
      <div class="ubike-alt-note tabular">
        <span>後站停車場（NWT500231077）</span>
        <span>可借 ${bikeNumHtml(srPark.rent)} · 空位 ${bikeNumHtml(srPark.ret)}</span>
      </div>
    ` : ''}
    ${partialNotice}
  `;
}

function renderDemoScenarioBar() {
  const el = document.getElementById('demoScenarioBar');
  if (prefs.dataMode === 'live') {
    el.classList.add('hidden');
    return;
  }
  el.classList.remove('hidden');

  const activeLabels = [];
  if (demoScenarios.weatherPreset !== 'comfort') {
    const map = { rain: '下雨', cold: '很冷', hot: '很熱' };
    activeLabels.push(map[demoScenarios.weatherPreset]);
  }
  if (demoScenarios.simulateTraDelay) activeLabels.push('台鐵誤點');
  if (demoScenarios.miss858) activeLabels.push('無858/859');
  if (demoScenarios.miss843) activeLabels.push('無843');
  if (demoScenarios.noRearYouBike) activeLabels.push('後站沒車');

  const summary = activeLabels.length ? activeLabels.join('、') : '正常天候與班次';

  el.innerHTML = `
    <button id="toggleDemoBtn" type="button" class="demo-bar-header" aria-expanded="${demoExpanded}">
      <span>模擬情境：${escapeHtml(summary)}</span>
      <span>${demoExpanded ? '收合' : '調整'}</span>
    </button>
    <div class="demo-controls ${demoExpanded ? '' : 'hidden'}">
      <div class="chip-row">
        ${WEATHER_DEMO_BUTTONS.map((w) => `
          <button type="button" class="chip-btn demo-weather-btn ${demoScenarios.weatherPreset === w.id ? 'active' : ''}" data-weather="${w.id}">${escapeHtml(w.label)}</button>
        `).join('')}
      </div>
      <div class="chip-row">
        <button id="demoTraDelayBtn" type="button" class="chip-btn ${demoScenarios.simulateTraDelay ? 'danger-active' : ''}">台鐵誤點 +10m</button>
        <button id="demoMiss858Btn" type="button" class="chip-btn ${demoScenarios.miss858 ? 'warn-active' : ''}">無 858/859</button>
        <button id="demoMiss843Btn" type="button" class="chip-btn ${demoScenarios.miss843 ? 'warn-active' : ''}">無 843</button>
        <button id="demoNoBikeBtn" type="button" class="chip-btn ${demoScenarios.noRearYouBike ? 'warn-active' : ''}">後站無 YouBike</button>
      </div>
    </div>
  `;

  document.getElementById('toggleDemoBtn').addEventListener('click', () => {
    demoExpanded = !demoExpanded;
    renderDemoScenarioBar();
  });

  el.querySelectorAll('.demo-weather-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      demoScenarios.weatherPreset = btn.dataset.weather;
      if (btn.dataset.weather !== 'comfort') {
        prefs.strategy = 'least_walk';
        savePrefs(prefs);
      } else if (prefs.strategy === 'least_walk') {
        prefs.strategy = 'fastest';
        savePrefs(prefs);
      }
      snapshot = buildDemoSnapshot(demoScenarios);
      renderDecision();
    });
  });

  const bindToggle = (id, key, msg) => {
    document.getElementById(id).addEventListener('click', () => {
      demoScenarios[key] = !demoScenarios[key];
      snapshot = buildDemoSnapshot(demoScenarios);
      renderDecision();
      if (demoScenarios[key] && msg) showToast(msg);
    });
  };
  bindToggle('demoTraDelayBtn', 'simulateTraDelay', '已模擬台鐵誤點 +10 分並重算銜接');
  bindToggle('demoMiss858Btn', 'miss858', '已模擬無 858/859 直達車');
  bindToggle('demoMiss843Btn', 'miss843', '已模擬無 843 班次，改看 712 / 藍37 備案');
  bindToggle('demoNoBikeBtn', 'noRearYouBike', '已模擬樹林後站無 YouBike');
}

function renderOrigin() {
  const card = document.getElementById('originCard');
  const caption = prefs.originFromGps ? '出發地（GPS 定位）' : '出發地';
  card.innerHTML = `
    <div class="origin-info">
      <div class="origin-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1">
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="2" fill="currentColor" />
        </svg>
      </div>
      <div style="min-width:0">
        <div class="origin-caption">${escapeHtml(caption)}</div>
        <div class="origin-value">${escapeHtml(prefs.origin)}</div>
      </div>
    </div>
    <div class="origin-actions">
      <button id="gpsLocateBtn" type="button" class="btn-ghost">定位</button>
      <button id="toggleOriginPickerBtn" type="button" class="btn-ghost">${originPickerOpen ? '收合' : '切換'}</button>
    </div>
  `;

  document.getElementById('gpsLocateBtn').addEventListener('click', handleGpsLocate);
  document.getElementById('toggleOriginPickerBtn').addEventListener('click', () => {
    originPickerOpen = !originPickerOpen;
    renderOrigin();
  });

  const picker = document.getElementById('originPicker');
  if (!originPickerOpen) {
    picker.classList.add('hidden');
    return;
  }
  picker.classList.remove('hidden');
  picker.innerHTML = `
    <div class="picker-label">常用車站／地點</div>
    <div class="chip-row">
      ${PRESET_ORIGINS.map((p) => `
        <button type="button" class="chip-btn preset-origin-btn ${prefs.origin === p.id && !prefs.originCustom ? 'active' : ''}" data-origin="${escapeHtml(p.id)}">${escapeHtml(p.label)}</button>
      `).join('')}
    </div>
    <div class="picker-divider"></div>
    <div class="picker-label">其他任意位置</div>
    <form id="customOriginForm" class="input-row">
      <input id="customOriginInput" type="text" class="text-input" placeholder="例：西門町、信義區" maxlength="40" />
      <button type="submit" class="btn-primary">套用</button>
    </form>
  `;

  picker.querySelectorAll('.preset-origin-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const nextOrigin = btn.dataset.origin;
      prefs.origin = nextOrigin;
      prefs.originCustom = false;
      prefs.originFromGps = false;
      prefs.originCoords = null;
      if ((nextOrigin === '家樂福公司' || nextOrigin === '文林國小潭興街') && prefs.selectedDestId === 'home') {
        const sorted = sortDestinations(prefs.destinations, { origin: nextOrigin, destUsage: prefs.destUsage });
        prefs.selectedDestId = sorted[0]?.id || 'tpe';
      } else if (nextOrigin !== '家樂福公司' && nextOrigin !== '文林國小潭興街' && prefs.selectedDestId !== 'home' && nextOrigin !== '樹林火車站' && nextOrigin !== '迴龍站' && nextOrigin !== '亞東醫院站' && nextOrigin !== '府中站') {
        prefs.selectedDestId = 'home';
      }
      savePrefs(prefs);
      originPickerOpen = false;
      renderDecision();
    });
  });

  document.getElementById('customOriginForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const val = document.getElementById('customOriginInput').value.trim();
    if (!val) return;
    prefs.origin = val;
    prefs.originCustom = true;
    prefs.originFromGps = false;
    prefs.originCoords = null;
    prefs.selectedDestId = 'home';
    lastGpsHubs = [];
    savePrefs(prefs);
    originPickerOpen = false;
    renderDecision();
    showToast(`已切換出發地：${val}`);
  });
}

function handleGpsLocate() {
  if (!navigator.geolocation) {
    showToast('此瀏覽器不支援 GPS 定位，請手動切換');
    return;
  }
  showToast('正在取得定位…');
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const resolved = resolveGpsOrigin(pos.coords.latitude, pos.coords.longitude);
      prefs.originCoords = resolved.coords;
      prefs.originFromGps = true;
      lastGpsHubs = resolved.hubDistances;
      if (resolved.snapped) {
        prefs.origin = resolved.origin;
        prefs.originCustom = false;
        if ((resolved.origin === '家樂福公司' || resolved.origin === '文林國小潭興街') && prefs.selectedDestId === 'home') {
          const sorted = sortDestinations(prefs.destinations, { origin: resolved.origin, destUsage: prefs.destUsage });
          prefs.selectedDestId = sorted[0]?.id || 'tpe';
        }
        showToast(`已自動定位至最近站點：${resolved.origin}（約 ${resolved.distanceM}m）`);
      } else {
        prefs.origin = resolved.origin;
        prefs.originCustom = true;
        prefs.selectedDestId = 'home';
        showToast('離常用站點較遠，已顯示最近轉乘樞紐與導航');
      }
      savePrefs(prefs);
      renderDecision();
    },
    (err) => {
      const msg = err?.code === 1
        ? '未允許定位權限，請到 iPhone 設定開啟或手動切換'
        : '無法取得 GPS 定位，請稍後再試或手動切換';
      showToast(msg);
    },
    { enableHighAccuracy: false, timeout: 6000, maximumAge: 60000 }
  );
}

function bumpDestUsage(destId) {
  if (!destId) return;
  if (!prefs.destUsage || typeof prefs.destUsage !== 'object') {
    prefs.destUsage = {};
  }
  prefs.destUsage[destId] = (Number(prefs.destUsage[destId]) || 0) + 1;
}

function renderDestAndStrategy() {
  const destEl = document.getElementById('destPills');
  if (!prefs.destinations.some((d) => d.id === prefs.selectedDestId)) {
    prefs.selectedDestId = prefs.destinations[0]?.id || 'home';
  }
  const orderedDestinations = sortDestinations(prefs.destinations, {
    origin: prefs.origin,
    destUsage: prefs.destUsage
  });
  destEl.innerHTML = orderedDestinations.map((d) => `
    <button type="button" role="tab" aria-selected="${d.id === prefs.selectedDestId}" class="dest-pill ${d.id === prefs.selectedDestId ? 'active' : ''}" data-dest="${escapeHtml(d.id)}">${escapeHtml(d.label)}</button>
  `).join('');
  destEl.querySelectorAll('.dest-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const destId = btn.dataset.dest;
      prefs.selectedDestId = destId;
      bumpDestUsage(destId);
      savePrefs(prefs);
      renderDecision();
    });
  });

  const stratEl = document.getElementById('strategyBar');
  stratEl.innerHTML = STRATEGIES.map((s) => `
    <button type="button" class="strategy-btn ${prefs.strategy === s.id ? 'active' : ''}" data-strategy="${s.id}">${escapeHtml(s.label)}</button>
  `).join('');
  stratEl.querySelectorAll('.strategy-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      prefs.strategy = btn.dataset.strategy;
      savePrefs(prefs);
      renderDecision();
    });
  });

  const backupEl = document.getElementById('backupRow');
  const dest = getSelectedDest();
  const mapsUrl = buildGoogleMapsTransitUrl({
    origin: prefs.origin,
    originCoords: prefs.originCoords,
    destination: dest?.mapsQuery || HOME_DEST_NAME
  });
  backupEl.innerHTML = `
    <label class="checkbox-label">
      <input id="showBackupCheckbox" type="checkbox" ${prefs.showBackup ? 'checked' : ''} />
      <span>顯示備案（藍38／橘26／712／藍37）</span>
    </label>
    <a class="btn-link" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer">Google Maps ↗</a>
  `;
  document.getElementById('showBackupCheckbox').addEventListener('change', (e) => {
    prefs.showBackup = e.target.checked;
    savePrefs(prefs);
    renderDecision();
  });
}

function renderOtherOriginCard() {
  const el = document.getElementById('otherOriginCard');
  if (!prefs.originCustom) {
    el.classList.add('hidden');
    return;
  }
  const dest = getSelectedDest();
  const mapsUrl = buildGoogleMapsTransitUrl({
    origin: prefs.origin,
    originCoords: prefs.originCoords,
    destination: dest?.mapsQuery || HOME_DEST_NAME
  });
  const hubs = lastGpsHubs.length
    ? lastGpsHubs
    : ['台北車站', '迴龍站', '亞東醫院站', '樹林火車站'].map((id) => ({ id, distanceM: null }));

  el.classList.remove('hidden');
  el.innerHTML = `
    <h2 class="other-origin-title">其他位置出發：${escapeHtml(prefs.origin)}</h2>
    <p class="other-origin-desc">
      目前不在預設車站附近。可以先用 Google Maps 查怎麼抵達最近的轉乘樞紐，再切回下方站點看精準公車／台鐵銜接。
    </p>
    <a class="btn-primary" style="text-align:center;text-decoration:none;display:block" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer">
      用 Google Maps 規劃前往「${escapeHtml(dest?.label || '家樂福公司')}」↗
    </a>
    <div class="picker-label">或直接交給轉乘樞紐接手</div>
    <div class="chip-row">
      ${hubs.map((h) => `
        <button type="button" class="chip-btn hub-handoff-btn" data-hub="${escapeHtml(h.id)}">
          ${escapeHtml(h.id)}${h.distanceM !== null ? ` (${(h.distanceM / 1000).toFixed(1)}km)` : ''}
        </button>
      `).join('')}
    </div>
  `;

  el.querySelectorAll('.hub-handoff-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      prefs.origin = btn.dataset.hub;
      prefs.originCustom = false;
      prefs.selectedDestId = 'home';
      savePrefs(prefs);
      renderDecision();
    });
  });
}

function startBoardedTrip(plan) {
  const dest = getSelectedDest();
  bumpDestUsage(prefs.selectedDestId);
  savePrefs(prefs);
  const leg1 = plan.legResults[0];
  const leg2 = plan.legResults[1] || null;
  activeTrip = {
    planId: plan.id,
    origin: prefs.origin,
    destId: prefs.selectedDestId,
    destLabel: dest?.label || '目的地',
    boardedAt: formatClock(new Date()),
    legDisplay: leg1.displayName,
    directionText: leg1.directionText,
    etaClock: plan.etaClock,
    hasNextLeg: Boolean(leg2),
    nextLegType: leg2 ? leg2.type : null,
    nextLegDisplay: leg2 ? leg2.displayName : '',
    nextLegDir: leg2 ? leg2.directionText : '',
    nextLegStop: leg2 ? leg2.stopHint : '',
    nextLegStatus: ''
  };
  saveActiveTrip(activeTrip);
  updateHeaderState();
  renderDecision();
  showToast('已進入行程模式，停止所有查詢');
}

function renderWinnerAndList(ranked) {
  const winnerEl = document.getElementById('winnerCard');
  const listEl = document.getElementById('routesList');
  const countEl = document.getElementById('routeCountLabel');
  countEl.textContent = `${ranked.length} 個方案`;

  if (ranked.length === 0) {
    const dest = getSelectedDest();
    const mapsUrl = buildGoogleMapsTransitUrl({
      origin: prefs.origin,
      originCoords: prefs.originCoords,
      destination: dest?.mapsQuery || HOME_DEST_NAME
    });
    winnerEl.innerHTML = `
      <div class="empty-state">
        目前「${escapeHtml(prefs.origin)} → ${escapeHtml(dest?.label || '')}」尚無預設轉乘方案。<br/>
        <div style="margin-top:10px">
          <a class="btn-link" href="${escapeHtml(mapsUrl)}" target="_blank" rel="noopener noreferrer">開啟 Google Maps 規劃 ↗</a>
        </div>
      </div>
    `;
    listEl.innerHTML = '';
    return;
  }

  const best = ranked[0];
  const leg1 = best.legResults[0];
  const stratLabel = STRATEGIES.find((s) => s.id === prefs.strategy)?.label || '最快抵達';

  const bestTags = [];
  if (!best.unavailableReason && leg1.boardClock !== '--:--') {
    if (leg1.type === 'bus' || leg1.type === 'tra') {
      const etaLabel = leg1.boardAt <= 1
        ? `${leg1.displayName} 即將進站`
        : `${leg1.displayName} 約 ${leg1.boardAt} 分後來（${leg1.boardClock}）`;
      bestTags.push(`<span class="metric-tag ok tabular">${escapeHtml(etaLabel)}</span>`);
    } else if (leg1.type === 'mrt') {
      bestTags.push(`<span class="metric-tag tabular">${escapeHtml(leg1.displayName)} 約 ${leg1.boardAt} 分後發車</span>`);
    } else if (leg1.type === 'ubike') {
      bestTags.push('<span class="metric-tag ok">YouBike 可立即借車</span>');
    }
  }
  bestTags.push(
    `<span class="metric-tag tabular">步行 ${best.totalWalk} 分</span>`,
    `<span class="metric-tag tabular">等待 ${best.totalWait} 分</span>`
  );
  if (best.isTransfer && best.minTransferBuffer !== null) {
    const bLevel = best.minTransferBuffer >= 5 ? 'ok' : best.minTransferBuffer >= 2 ? 'warn' : 'danger';
    bestTags.push(`<span class="metric-tag ${bLevel} tabular">轉乘緩衝 ${best.minTransferBuffer} 分</span>`);
  }
  if (best.hasDelay) {
    bestTags.push(`<span class="metric-tag danger tabular">台鐵誤點 +${best.maxDelay} 分</span>`);
  }
  if (best.contextTag) {
    bestTags.push(`<span class="metric-tag warn">${escapeHtml(best.contextTag)}</span>`);
  }

  winnerEl.innerHTML = `
    <div class="winner-top">
      <div class="winner-heading">
        <div class="winner-eyebrow">
          <span>${best.unavailableReason ? '目前無可用班次' : `推薦方案 · ${escapeHtml(stratLabel)}`}</span>
        </div>
        <h2 class="winner-title">${escapeHtml(best.title)}</h2>
        <p class="winner-sub">${escapeHtml(leg1.displayName)} · ${escapeHtml(leg1.directionText)}</p>
      </div>
      <div class="winner-eta-box">
        <div class="winner-minutes tabular">${best.unavailableReason ? '--' : best.totalMin}<small>${best.unavailableReason ? '' : '分'}</small></div>
        <div class="winner-clock tabular">${best.unavailableReason ? '暫無法銜接' : `${escapeHtml(best.etaClock)} 抵達`}</div>
      </div>
    </div>
    <div class="metrics-row">${bestTags.join('')}</div>
    ${best.unavailableReason
      ? `<div class="hint-line"><strong>注意：</strong>${escapeHtml(best.unavailableReason)}，建議改看官方即時動態或 Google Maps。</div>`
      : `<div class="hint-line"><strong>防看錯提醒：</strong>${escapeHtml(leg1.stopHint)}${leg1.avoidText ? `（${escapeHtml(leg1.avoidText)}）` : ''}${best.ubikeNote ? `<br/>${escapeHtml(best.ubikeNote)}` : ''}</div>`}
    <div class="winner-actions">
      <button id="boardBestBtn" type="button" class="btn-primary">我已上車／開始騎車，停止查詢</button>
    </div>
  `;

  document.getElementById('boardBestBtn').addEventListener('click', () => startBoardedTrip(best));

  listEl.innerHTML = ranked.map((plan, idx) => {
    const legsHtml = plan.legResults.map((lr, li) => {
      const transferNote = li > 0
        ? `
          <div class="leg-transfer-note tabular">
            <span>轉乘步行 ${lr.walkMin} 分</span>
            ${lr.bufferStatus ? `<span class="${lr.bufferStatus.level}">· ${escapeHtml(lr.bufferStatus.text)}</span>` : ''}
          </div>
        `
        : '';

      const officialLink = lr.type === 'bus'
        ? `<a class="btn-link" href="${escapeHtml(getBusOfficialUrl(lr.busKey))}" target="_blank" rel="noopener noreferrer">大臺北公車 ↗</a>`
        : lr.type === 'tra'
          ? `<a class="btn-link" href="${escapeHtml(OFFICIAL_FALLBACK_LINKS.tra)}" target="_blank" rel="noopener noreferrer">台鐵時刻 ↗</a>`
          : lr.type === 'ubike'
            ? `<a class="btn-link" href="${escapeHtml(OFFICIAL_FALLBACK_LINKS.youbike)}" target="_blank" rel="noopener noreferrer">YouBike 地圖 ↗</a>`
            : '';

      let timeHead = `${escapeHtml(lr.boardClock)} 發`;
      let timeSub = `${escapeHtml(lr.alightClock)} 到`;
      if (lr.boardClock !== '--:--') {
        if (lr.type === 'bus' || lr.type === 'tra') {
          timeHead = lr.boardAt <= 1 ? '即將進站' : `${lr.boardAt} 分後來`;
          timeSub = `${escapeHtml(lr.boardClock)} 發 → ${escapeHtml(lr.alightClock)} 到`;
        } else if (lr.type === 'mrt') {
          timeHead = `約 ${lr.boardAt} 分後`;
          timeSub = `${escapeHtml(lr.boardClock)} 發 → ${escapeHtml(lr.alightClock)} 到`;
        } else {
          timeHead = `${escapeHtml(lr.boardClock)} 出發`;
          timeSub = `${escapeHtml(lr.alightClock)} 到`;
        }
      }

      return `
        <div class="leg-row">
          ${transferNote}
          <div class="leg-main">
            <div class="leg-left">
              <div class="leg-line-row">
                <span class="line-badge ${escapeHtml(lr.lineClass || 'bus')}">${escapeHtml(lr.displayName)}</span>
                ${lr.delayMin > 0 ? `<span class="metric-tag danger tabular">誤點 +${lr.delayMin}m</span>` : ''}
                ${lr.plateNumb ? `<span class="leg-stop tabular">${escapeHtml(lr.plateNumb)}</span>` : ''}
              </div>
              <div class="leg-dir">${escapeHtml(lr.directionText)}</div>
              <div class="leg-stop">${escapeHtml(lr.stopHint)}${lr.avoidText ? ` · ${escapeHtml(lr.avoidText)}` : ''}</div>
            </div>
            <div class="leg-times tabular">
              <strong>${timeHead}</strong>
              <span>${timeSub}</span>
            </div>
          </div>
          <div class="leg-foot">
            <span>${escapeHtml(lr.statusText || '')}</span>
            ${officialLink}
          </div>
        </div>
      `;
    }).join('');

    return `
      <article class="route-card ${plan.unavailableReason ? 'unavailable' : ''}">
        <div class="route-head">
          <div class="route-title-wrap">
            <h3 class="route-title">${escapeHtml(plan.title)}</h3>
            <div class="route-tags">
              ${idx === 0 && !plan.unavailableReason ? '<span class="metric-tag ok">推薦</span>' : ''}
              ${plan.contextTag ? `<span class="metric-tag warn">${escapeHtml(plan.contextTag)}</span>` : ''}
              ${plan.isBackup && !plan.contextTag ? '<span class="metric-tag">備案</span>' : ''}
            </div>
          </div>
          <div class="route-time-summary tabular">
            <strong>${plan.unavailableReason ? '--' : `${plan.totalMin} 分`}</strong>
            <span>走 ${plan.totalWalk} 分</span>
          </div>
        </div>
        ${plan.unavailableReason ? `<div class="unavailable-note">${escapeHtml(plan.unavailableReason)}</div>` : ''}
        <div class="legs-list">${legsHtml}</div>
        <div class="route-actions">
          <button type="button" class="btn-secondary board-plan-btn" data-plan-idx="${idx}">搭這班（停止查詢）</button>
        </div>
      </article>
    `;
  }).join('');

  listEl.querySelectorAll('.board-plan-btn').forEach((btn) => {
    btn.addEventListener('click', () => startBoardedTrip(ranked[Number(btn.dataset.planIdx)]));
  });
}

function renderDecision() {
  renderStatusStrip();
  renderBoardedPanel();
  if (activeTrip) return;

  const { weatherInfo, ranked } = evaluateAndRankPlans(DEFAULT_PLANS, snapshot, {
    origin: prefs.origin,
    destId: prefs.selectedDestId,
    strategy: prefs.strategy,
    walkOverrides: prefs.walkOverrides,
    showBackup: prefs.showBackup
  });

  renderWeatherAndYouBike(weatherInfo);
  renderDemoScenarioBar();
  renderOrigin();
  renderDestAndStrategy();
  renderOtherOriginCard();
  renderWinnerAndList(ranked);
}

function renderRoutesGuide() {
  const container = document.getElementById('routesGuideContent');
  const busRows = Object.values(BUS_ROUTES).map((r) => `
    <div class="list-row">
      <div class="dir-line">
        <div>
          <span class="line-badge bus">${escapeHtml(r.shortName)}</span>
          <span class="leg-stop" style="margin-left:6px">${escapeHtml(r.operator)}</span>
        </div>
        <a class="btn-link" href="${escapeHtml(r.ebusUrl)}" target="_blank" rel="noopener noreferrer">即時 ↗</a>
      </div>
      <div class="leg-stop">TDX 路線名稱：<code>${escapeHtml(r.tdxRouteName)}</code></div>
      <div class="dir-line">
        <span class="dir-go">Dir 0：${escapeHtml(r.directions[0].label)}</span>
        <span class="dir-avoid">${escapeHtml(r.directions[0].note)}</span>
      </div>
      <div class="dir-line">
        <span class="dir-go">Dir 1：${escapeHtml(r.directions[1].label)}</span>
        <span class="dir-avoid">${escapeHtml(r.directions[1].note)}</span>
      </div>
    </div>
  `).join('');

  const destRows = prefs.destinations.map((d) => `
    <div class="list-row list-row-inline">
      <div>
        <div class="leg-dir" style="margin:0">${escapeHtml(d.label)}</div>
        <div class="leg-stop">${escapeHtml(d.mapsQuery)}</div>
      </div>
      ${d.id !== 'home' && prefs.destinations.length > 1
        ? `<button type="button" class="btn-danger-text del-dest-btn" data-id="${escapeHtml(d.id)}">刪除</button>`
        : '<span class="metric-tag">預設</span>'}
    </div>
  `).join('');

  const walkFields = Object.entries(WALK_LABELS).map(([key, label]) => `
    <label class="field" style="margin-top:0">
      <span class="field-label">${escapeHtml(label)}（分）</span>
      <input type="number" class="text-input tabular walk-override-input" data-walk-key="${key}" min="0" max="40" value="${escapeHtml(prefs.walkOverrides[key] ?? DEFAULT_WALK_OVERRIDES[key])}" />
    </label>
  `).join('');

  container.innerHTML = `
    <div class="panel">
      <h2 class="card-title">新北公車方向速查表（防坐錯）</h2>
      <p class="card-desc">以下方向編號（Dir 0 / Dir 1）已對照 TDX 新北市公車資料；藍38 從樹林後火車站往三東紡織為 Dir 1，橘26 為 Dir 0。</p>
      <div class="list-rows">${busRows}</div>
    </div>

    <div class="panel">
      <h2 class="card-title">台鐵與 YouBike 關注站點</h2>
      <div class="list-rows">
        <div class="list-row">
          <div class="dir-line"><span class="line-badge tra">台鐵西部幹線</span><a class="btn-link" href="${escapeHtml(OFFICIAL_FALLBACK_LINKS.tra)}" target="_blank" rel="noopener noreferrer">台鐵官網 ↗</a></div>
          <div class="leg-stop">車站代碼：${Object.values(TRA_STATIONS).map((s) => `${s.name} ${s.id}`).join('、')}</div>
          <div class="leg-stop">南下（往樹林）= 順行 / 奇數車次（Direction 1）；北上（往臺北）= 逆行 / 偶數車次（Direction 0）</div>
        </div>
        <div class="list-row">
          <div class="dir-line"><span class="line-badge ubike">YouBike 2.0</span><a class="btn-link" href="${escapeHtml(OFFICIAL_FALLBACK_LINKS.youbike)}" target="_blank" rel="noopener noreferrer">站點地圖 ↗</a></div>
          <div class="leg-stop">${Object.values(YOUBIKE_STATIONS).map((s) => `${s.name}（${s.uid}）`).join(' / ')}</div>
        </div>
      </div>
    </div>

    <div class="panel">
      <h2 class="card-title">常用目的地管理</h2>
      <form id="addDestForm" class="input-row" style="margin-top:10px">
        <input id="newDestLabel" type="text" class="text-input" placeholder="新增目的地（例：爸媽家）" maxlength="24" />
        <button type="submit" class="btn-primary">新增</button>
      </form>
      <div class="list-rows">${destRows}</div>
    </div>

    <div class="panel">
      <h2 class="card-title">轉乘與步行時間微調</h2>
      <p class="card-desc">依自己的腳程調整後即時儲存，決策引擎會用這些時間算趕車與轉乘緩衝。</p>
      <div class="field-grid">${walkFields}</div>
    </div>
  `;

  document.getElementById('addDestForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const label = document.getElementById('newDestLabel').value.trim();
    if (!label) return;
    prefs.destinations.push({
      id: `dest_${Date.now()}`,
      label,
      mapsQuery: label
    });
    savePrefs(prefs);
    renderRoutesGuide();
    showToast(`已新增目的地「${label}」`);
  });

  container.querySelectorAll('.del-dest-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.id;
      prefs.destinations = prefs.destinations.filter((d) => d.id !== id);
      if (prefs.selectedDestId === id) prefs.selectedDestId = 'home';
      savePrefs(prefs);
      renderRoutesGuide();
      showToast('已刪除目的地');
    });
  });

  container.querySelectorAll('.walk-override-input').forEach((input) => {
    input.addEventListener('change', () => {
      const key = input.dataset.walkKey;
      const num = Math.max(0, Math.min(40, Math.round(Number(input.value) || 0)));
      input.value = num;
      prefs.walkOverrides[key] = num;
      savePrefs(prefs);
      showToast('已更新步行時間');
    });
  });
}

function renderSettings() {
  const container = document.getElementById('settingsContent');
  const q = loadQuota();
  const cachedTok = loadCachedToken();
  const tokenStatus = cachedTok
    ? `已快取（至 ${formatClock(new Date(cachedTok.expiresAt))} 左右）`
    : '尚未取得';

  const testHtml = apiTestResult
    ? `
      <div class="hint-line" style="margin-top:10px">
        <div><strong>TDX：</strong>${escapeHtml(apiTestResult.tdx?.message || '')}</div>
        <div style="margin-top:4px"><strong>CWA：</strong>${escapeHtml(apiTestResult.cwa?.message || '')}</div>
      </div>
    `
    : '';

  container.innerHTML = `
    <div class="panel">
      <h2 class="card-title">資料來源模式</h2>
      <p class="card-desc">填好免費 TDX 與中央氣象署授權碼後可切至即時模式；平常不需背景輪詢，一天通常只呼叫 4～10 次。</p>
      <div class="chip-row" style="margin-top:10px">
        <button id="modeDemoBtn" type="button" class="chip-btn ${prefs.dataMode === 'demo' ? 'active' : ''}">模擬模式</button>
        <button id="modeLiveBtn" type="button" class="chip-btn ${prefs.dataMode === 'live' ? 'active' : ''}">即時 API 模式</button>
      </div>
      <div class="boarded-meta" style="margin-top:12px;padding-bottom:0;border-bottom:none">
        <div class="meta-kv"><span>今日 API 呼叫（台北時間 ${escapeHtml(q.date)}）</span><span class="tabular">${q.count} 次</span></div>
        <div class="meta-kv"><span>TDX Token 快取</span><span>${escapeHtml(tokenStatus)}</span></div>
      </div>
    </div>

    <div class="panel">
      <h2 class="card-title">本機 API 金鑰設定</h2>
      <p class="card-desc">金鑰僅儲存在你手機的瀏覽器本機 <code>localStorage</code>，匯出設定時不會包含金鑰。</p>
      <form id="credsForm">
        <label class="field">
          <span class="field-label">TDX Client ID</span>
          <input id="tdxIdInput" type="text" class="text-input" autocomplete="off" spellcheck="false" value="${escapeHtml(creds.tdxClientId)}" placeholder="從 tdx.transportdata.tw 會員中心取得" />
        </label>
        <label class="field">
          <span class="field-label">TDX Client Secret</span>
          <input id="tdxSecretInput" type="password" class="text-input" autocomplete="off" value="${escapeHtml(creds.tdxClientSecret)}" placeholder="填入後僅存於本機" />
        </label>
        <label class="field">
          <span class="field-label">中央氣象署 CWA 授權碼</span>
          <input id="cwaKeyInput" type="password" class="text-input" autocomplete="off" value="${escapeHtml(creds.cwaApiKey)}" placeholder="從 opendata.cwa.gov.tw 取得（F-D0047-069）" />
        </label>
        <label class="field">
          <span class="field-label">選填：CORS 代理伺服器網址</span>
          <input id="proxyUrlInput" type="url" class="text-input" autocomplete="off" value="${escapeHtml(creds.proxyBaseUrl)}" placeholder="留空為直連；若遇 CORS 可填入自架代理網址" />
        </label>
        <div class="button-pair">
          <button type="submit" class="btn-primary">儲存金鑰</button>
          <button id="testApiBtn" type="button" class="btn-secondary">測試連線</button>
        </div>
        <div class="button-pair">
          <button id="clearTokenBtn" type="button" class="btn-secondary">清除 Token 快取</button>
          <button id="clearCredsBtn" type="button" class="btn-danger-text" style="border:1px solid var(--border-strong);border-radius:var(--radius-md)">清除金鑰</button>
        </div>
      </form>
      ${testHtml}
    </div>

    <div class="panel">
      <h2 class="card-title">外觀與本機資料</h2>
      <div class="field">
        <span class="field-label">深淺色外觀</span>
        <div class="chip-row">
          <button type="button" class="chip-btn theme-btn ${prefs.theme === 'auto' ? 'active' : ''}" data-theme-val="auto">跟隨系統</button>
          <button type="button" class="chip-btn theme-btn ${prefs.theme === 'light' ? 'active' : ''}" data-theme-val="light">淺色</button>
          <button type="button" class="chip-btn theme-btn ${prefs.theme === 'dark' ? 'active' : ''}" data-theme-val="dark">深色</button>
        </div>
      </div>
      <div class="button-pair">
        <button id="exportJsonBtn" type="button" class="btn-secondary">匯出設定 JSON</button>
        <button id="importJsonBtn" type="button" class="btn-secondary">匯入設定 JSON</button>
      </div>
      <input id="importFileInput" type="file" accept="application/json" class="hidden" />
      <div style="margin-top:10px;text-align:center">
        <button id="resetAllBtn" type="button" class="btn-danger-text">重設所有偏好與預設站點</button>
      </div>
    </div>

    <div class="panel">
      <h2 class="card-title">iPhone 加入主畫面（PWA）步驟</h2>
      <ol class="help-list">
        <li>將本專案部署到 HTTPS 靜態空間（或透過區域網路開啟）。</li>
        <li>在 iPhone 使用 <strong>Safari</strong> 開啟網址。</li>
        <li>點底部「分享」圖示 → 選擇「<strong>加入主畫面</strong>」，即可當成獨立全螢幕 App 使用。</li>
        <li>若 Safari 直連官方 API 發生 CORS 阻擋，可搭配本專案附帶的 <code>server.mjs</code> 代理端點。</li>
      </ol>
      <div class="chip-row" style="margin-top:10px">
        <a class="btn-link" href="${escapeHtml(OFFICIAL_FALLBACK_LINKS.cwaShulin)}" target="_blank" rel="noopener noreferrer">氣象署樹林區 ↗</a>
        <a class="btn-link" href="${escapeHtml(OFFICIAL_FALLBACK_LINKS.ebus)}" target="_blank" rel="noopener noreferrer">大臺北公車 ↗</a>
        <a class="btn-link" href="${escapeHtml(OFFICIAL_FALLBACK_LINKS.tra)}" target="_blank" rel="noopener noreferrer">台鐵官網 ↗</a>
      </div>
    </div>
  `;

  document.getElementById('modeDemoBtn').addEventListener('click', () => {
    prefs.dataMode = 'demo';
    savePrefs(prefs);
    snapshot = buildDemoSnapshot(demoScenarios);
    updateHeaderState();
    renderSettings();
    showToast('已切回模擬模式');
  });

  document.getElementById('modeLiveBtn').addEventListener('click', () => {
    prefs.dataMode = 'live';
    savePrefs(prefs);
    const cached = loadLastSnapshot();
    if (cached && cached.mode === 'live') snapshot = cached;
    updateHeaderState();
    renderSettings();
    showToast('已切至即時模式，回「決策」頁按手動更新抓取資料');
  });

  document.getElementById('credsForm').addEventListener('submit', (e) => {
    e.preventDefault();
    creds = {
      tdxClientId: document.getElementById('tdxIdInput').value.trim(),
      tdxClientSecret: document.getElementById('tdxSecretInput').value.trim(),
      cwaApiKey: document.getElementById('cwaKeyInput').value.trim(),
      proxyBaseUrl: document.getElementById('proxyUrlInput').value.trim().replace(/\/+$/, '')
    };
    saveCreds(creds);
    showToast('金鑰已儲存在本機');
  });

  document.getElementById('testApiBtn').addEventListener('click', async () => {
    creds = {
      tdxClientId: document.getElementById('tdxIdInput').value.trim(),
      tdxClientSecret: document.getElementById('tdxSecretInput').value.trim(),
      cwaApiKey: document.getElementById('cwaKeyInput').value.trim(),
      proxyBaseUrl: document.getElementById('proxyUrlInput').value.trim().replace(/\/+$/, '')
    };
    saveCreds(creds);
    showToast('測試連線中…');
    apiTestResult = await testApiConnection(creds);
    renderSettings();
  });

  document.getElementById('clearTokenBtn').addEventListener('click', () => {
    clearCachedToken();
    renderSettings();
    showToast('已清除 TDX Token 快取');
  });

  document.getElementById('clearCredsBtn').addEventListener('click', () => {
    clearCreds();
    creds = { tdxClientId: '', tdxClientSecret: '', cwaApiKey: '', proxyBaseUrl: '' };
    apiTestResult = null;
    renderSettings();
    showToast('已清除本機金鑰');
  });

  container.querySelectorAll('.theme-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      prefs.theme = btn.dataset.themeVal;
      savePrefs(prefs);
      applyTheme(prefs.theme);
      renderSettings();
    });
  });

  document.getElementById('exportJsonBtn').addEventListener('click', () => {
    const content = exportSafeConfig(prefs);
    const blob = new Blob([content], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'commute-shulin-config.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast('已匯出設定檔（不含 API 金鑰）');
  });

  const fileInput = document.getElementById('importFileInput');
  document.getElementById('importJsonBtn').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      prefs = importSafeConfig(text, prefs);
      savePrefs(prefs);
      applyTheme(prefs.theme);
      renderSettings();
      showToast('已成功匯入設定');
    } catch (err) {
      showToast(`匯入失敗：${err.message}`);
    } finally {
      fileInput.value = '';
    }
  });

  document.getElementById('resetAllBtn').addEventListener('click', () => {
    prefs = defaultPrefs();
    activeTrip = null;
    savePrefs(prefs);
    saveActiveTrip(null);
    snapshot = buildDemoSnapshot(demoScenarios);
    applyTheme(prefs.theme);
    renderSettings();
    showToast('已重設為預設偏好');
  });
}

async function handleManualRefresh() {
  if (activeTrip || isRefreshing || cooldownRemain > 0) return;

  if (prefs.dataMode === 'live') {
    isRefreshing = true;
    updateHeaderState();
    try {
      const fresh = await refreshAllLiveData(creds, snapshot?.mode === 'live' ? snapshot : null);
      snapshot = fresh;
      saveLastSnapshot(fresh);
      showToast(fresh.partialErrors.length ? '已更新部分即時資料' : '已更新最新即時動態');
    } catch (err) {
      showToast(err.message || '即時資料更新失敗，保留上次快照');
    } finally {
      isRefreshing = false;
      startCooldownTicker();
      renderDecision();
    }
    return;
  }

  // Demo mode manual refresh (simulates 4 merged calls with cooldown, zero network traffic)
  addQuotaCalls(4, { updateCooldown: true });
  snapshot = buildDemoSnapshot(demoScenarios);
  startCooldownTicker(COOLDOWN_SEC);
  renderDecision();
  showToast('已手動更新（模擬合併 4 次查詢）');
}

function switchTab(tab) {
  activeTab = tab;
  ['decision', 'routes', 'settings'].forEach((t) => {
    document.getElementById(`view-${t}`).classList.toggle('hidden', t !== tab);
    const navBtn = document.getElementById(`nav-${t}`);
    navBtn.classList.toggle('active', t === tab);
    if (t === tab) {
      navBtn.setAttribute('aria-current', 'page');
    } else {
      navBtn.removeAttribute('aria-current');
    }
  });
  updateHeaderState();
  if (tab === 'decision') renderDecision();
  if (tab === 'routes') renderRoutesGuide();
  if (tab === 'settings') renderSettings();
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

// Boot
applyTheme(prefs.theme);
document.getElementById('refreshBtn').addEventListener('click', handleManualRefresh);
document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});
startCooldownTicker();
switchTab('decision');
registerServiceWorker();
