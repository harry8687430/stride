import {
  PRESET_ORIGINS,
  KEY_HUBS,
  GPS_SNAP_RADIUS_M,
  BUS_ROUTES,
  YOUBIKE_STATIONS,
  DEFAULT_WALK_OVERRIDES
} from '../config/routes.js';
import { busEntryKey } from '../services/api.js';

export function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function resolveGpsOrigin(lat, lng, snapRadiusM = GPS_SNAP_RADIUS_M) {
  const distances = PRESET_ORIGINS.map((p) => ({
    ...p,
    distanceM: Math.round(haversineMeters(lat, lng, p.lat, p.lng))
  })).sort((a, b) => a.distanceM - b.distanceM);

  const nearest = distances[0];
  const hubDistances = distances
    .filter((d) => KEY_HUBS.includes(d.id))
    .sort((a, b) => a.distanceM - b.distanceM);

  if (nearest && nearest.distanceM <= snapRadiusM) {
    return {
      snapped: true,
      origin: nearest.id,
      distanceM: nearest.distanceM,
      coords: { lat, lng },
      hubDistances
    };
  }

  return {
    snapped: false,
    origin: `目前位置 (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
    distanceM: nearest ? nearest.distanceM : null,
    coords: { lat, lng },
    hubDistances
  };
}

export function classifyWeather(weather) {
  if (!weather) {
    return {
      isBadWeather: false,
      label: '暫無氣象',
      reason: '',
      temp: null,
      pop: null,
      wx: ''
    };
  }
  const temp = Number.isFinite(Number(weather.temp)) ? Number(weather.temp) : null;
  const pop = Number.isFinite(Number(weather.pop)) ? Number(weather.pop) : null;

  const isRain = pop !== null && pop >= 50;
  const isCold = temp !== null && temp <= 14;
  const isHot = temp !== null && temp >= 33;

  if (isRain) {
    return { isBadWeather: true, label: '下雨', reason: `降雨機率 ${pop}%（≥50%）`, temp, pop, wx: weather.wx || '' };
  }
  if (isCold) {
    return { isBadWeather: true, label: '很冷', reason: `氣溫 ${temp}°C（≤14°C）`, temp, pop, wx: weather.wx || '' };
  }
  if (isHot) {
    return { isBadWeather: true, label: '很熱', reason: `氣溫 ${temp}°C（≥33°C）`, temp, pop, wx: weather.wx || '' };
  }

  return { isBadWeather: false, label: '舒適', reason: '', temp, pop, wx: weather.wx || '' };
}

function formatClock(baseDate, minsFromNow) {
  const d = new Date(baseDate.getTime() + minsFromNow * 60000);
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

function resolveBusEstimate(leg, snapshot) {
  const routeMeta = BUS_ROUTES[leg.busKey];
  if (!routeMeta) return { estimateMin: null, status: 4, note: '未知路線' };
  const key = busEntryKey(routeMeta.tdxRouteName, leg.direction, leg.stopName);
  const entry = snapshot?.busMap?.[key];
  if (!entry) return null;
  return entry;
}

function getBusStatusUnavailable(entry) {
  if (!entry) return '暫無即時到站資料';
  if (entry.status === 2) return '交管不停靠';
  if (entry.status === 3) return '末班車已過';
  if (entry.status === 4) return '今日未營運';
  if (entry.estimateMin === null) return entry.status === 1 ? '尚未發車（暫無班次）' : '暫無預估時間';
  return null;
}

export function evaluatePlan(plan, snapshot, options = {}) {
  const nowDate = options.nowDate || new Date();
  const walkOverrides = { ...DEFAULT_WALK_OVERRIDES, ...(options.walkOverrides || {}) };
  const weatherInfo = options.weatherInfo || classifyWeather(snapshot?.weather);

  let currentTime = 0;
  let totalWait = 0;
  let totalWalk = 0;
  let hasDelay = false;
  let maxDelay = 0;
  let minTransferBuffer = null;
  let unavailableReason = null;
  let ubikeNote = null;
  let usedBusKeys = [];

  // Pre-check YouBike station availability & weather
  if (plan.usesUbike) {
    const primaryMeta = YOUBIKE_STATIONS[plan.usesUbike];
    const fallbackMeta = plan.ubikeFallback ? YOUBIKE_STATIONS[plan.ubikeFallback] : null;
    const retMeta = YOUBIKE_STATIONS[plan.ubikeReturn];
    const retFallbackMeta = plan.ubikeReturnFallback ? YOUBIKE_STATIONS[plan.ubikeReturnFallback] : null;

    const primaryRack = primaryMeta ? snapshot?.youbikeMap?.[primaryMeta.uid] : null;
    const fallbackRack = fallbackMeta ? snapshot?.youbikeMap?.[fallbackMeta.uid] : null;
    const retRack = retMeta ? snapshot?.youbikeMap?.[retMeta.uid] : null;
    const retFallbackRack = retFallbackMeta ? snapshot?.youbikeMap?.[retFallbackMeta.uid] : null;

    if (weatherInfo.isBadWeather) {
      unavailableReason = `${weatherInfo.label}不建議騎 YouBike`;
    } else if (!primaryRack && !fallbackRack) {
      unavailableReason = '暫無 YouBike 即時車位資料';
    } else {
      const primaryRent = primaryRack?.rent ?? 0;
      const fallbackRent = fallbackRack?.rent ?? 0;
      if (primaryRent <= 0 && fallbackRent > 0 && fallbackMeta) {
        ubikeNote = `${primaryMeta.shortName}無車，改至${fallbackMeta.shortName}借車（可借 ${fallbackRent}）`;
      } else if (primaryRent <= 0 && fallbackRent <= 0) {
        unavailableReason = `${primaryMeta.shortName} 目前無車可借`;
      }

      if (!unavailableReason && retRack) {
        const retFree = retRack.ret ?? 0;
        const retFbFree = retFallbackRack?.ret ?? 0;
        if (retFree <= 0 && retFbFree > 0 && retFallbackMeta) {
          ubikeNote = [ubikeNote, `${retMeta.shortName}已滿，可改停${retFallbackMeta.shortName}（${retFbFree} 空位）`].filter(Boolean).join('；');
        } else if (retFree <= 0 && retFbFree <= 0) {
          unavailableReason = `${retMeta.shortName} 目前無空位可還`;
        }
      }
    }
  }

  if (plan.weatherSensitiveWalk && weatherInfo.isBadWeather && !unavailableReason) {
    unavailableReason = `${weatherInfo.label}不建議全程步行`;
  }

  const legResults = plan.legs.map((leg, idx) => {
    const effectiveWalkKey = (options.origin === '文林國小潭興街' && leg.walkKey === 'homeToBusStopWalk')
      ? 'wenlinToHomeWalk'
      : leg.walkKey;
    const walk = effectiveWalkKey && Number.isFinite(Number(walkOverrides[effectiveWalkKey]))
      ? Number(walkOverrides[effectiveWalkKey])
      : (Number(leg.walkMin) || 0);
    const extraWalk = leg.extraWalkKey && Number.isFinite(Number(walkOverrides[leg.extraWalkKey]))
      ? Number(walkOverrides[leg.extraWalkKey])
      : (Number(leg.extraWalkMin) || 0);
    const ride = Number(leg.rideMin) || 0;
    const hw = Math.max(2, Number(leg.headwayMin) || 12);

    totalWalk += walk + extraWalk;
    const arriveStopAt = currentTime + walk;

    // Pure walking or YouBike leg
    if (leg.type === 'walk' || leg.type === 'ubike') {
      const departAt = currentTime + walk;
      const alightAt = departAt + ride;
      currentTime = alightAt + extraWalk;
      return {
        ...leg,
        walkMin: walk,
        extraWalkMin: extraWalk,
        arriveStopAt,
        boardAt: departAt,
        waitAtStop: 0,
        alightAt,
        delayMin: 0,
        missedFirst: false,
        boardClock: formatClock(nowDate, departAt),
        alightClock: formatClock(nowDate, alightAt),
        bufferStatus: null,
        statusText: leg.type === 'ubike' ? (ubikeNote || '可立即借車') : '直接步行',
        plateNumb: ''
      };
    }

    // MRT leg (frequency estimate — Taipei MRT live headway is steady)
    if (leg.type === 'mrt') {
      const waitAtStop = Math.round(hw / 2);
      const boardAt = arriveStopAt + waitAtStop;
      const alightAt = boardAt + ride;
      totalWait += waitAtStop;
      if (idx > 0) {
        minTransferBuffer = minTransferBuffer === null ? waitAtStop : Math.min(minTransferBuffer, waitAtStop);
      }
      currentTime = alightAt + extraWalk;
      return {
        ...leg,
        walkMin: walk,
        extraWalkMin: extraWalk,
        arriveStopAt,
        boardAt,
        waitAtStop,
        alightAt,
        delayMin: 0,
        missedFirst: false,
        boardClock: formatClock(nowDate, boardAt),
        alightClock: formatClock(nowDate, alightAt),
        bufferStatus: idx > 0 ? classifyBuffer(waitAtStop) : null,
        statusText: `約每 ${hw} 分一班`,
        plateNumb: ''
      };
    }

    // TRA live leg (falls back to headway estimation if StationLiveBoard has no train >= arriveStopAt)
    if (leg.type === 'tra') {
      const hasTraMap = Boolean(snapshot?.traMap?.[leg.stationId]);
      const list = snapshot?.traMap?.[leg.stationId]?.[leg.traDir] || [];
      const catchable = list.find((t) => t.effectiveDepMin >= arriveStopAt);
      const firstTrain = list[0] || null;

      if (!catchable) {
        if (!hasTraMap && !unavailableReason) {
          unavailableReason = '暫無台鐵即時資料';
        }
        let fallbackBoard = arriveStopAt + Math.round(hw / 2);
        if (list.length > 0) {
          const lastDep = list[list.length - 1].effectiveDepMin;
          fallbackBoard = lastDep + hw;
          while (fallbackBoard < arriveStopAt) fallbackBoard += hw;
        }
        const waitAtStop = Math.max(0, fallbackBoard - arriveStopAt);
        const alightAt = fallbackBoard + ride;
        totalWait += waitAtStop;
        if (idx > 0) {
          minTransferBuffer = minTransferBuffer === null ? waitAtStop : Math.min(minTransferBuffer, waitAtStop);
        }
        currentTime = alightAt + extraWalk;
        return {
          ...leg,
          walkMin: walk,
          extraWalkMin: extraWalk,
          arriveStopAt,
          boardAt: fallbackBoard,
          waitAtStop,
          alightAt,
          delayMin: 0,
          missedFirst: list.length > 0,
          isEstimated: true,
          boardClock: hasTraMap ? formatClock(nowDate, fallbackBoard) : '--:--',
          alightClock: hasTraMap ? formatClock(nowDate, alightAt) : '--:--',
          bufferStatus: idx > 0 && hasTraMap ? classifyBuffer(waitAtStop) : null,
          statusText: hasTraMap
            ? `約 ${fallbackBoard} 分後（即時看板尚無較晚班次，依約每 ${hw} 分估算）`
            : '暫無台鐵即時班次',
          trainInfo: null
        };
      }

      const missedFirst = firstTrain && firstTrain.effectiveDepMin < arriveStopAt;
      const waitAtStop = Math.max(0, catchable.effectiveDepMin - arriveStopAt);
      const boardAt = catchable.effectiveDepMin;
      const alightAt = boardAt + ride;
      const delayMin = Number(catchable.delayMin) || 0;
      if (delayMin > 0) {
        hasDelay = true;
        maxDelay = Math.max(maxDelay, delayMin);
      }

      totalWait += waitAtStop;
      if (idx > 0) {
        minTransferBuffer = minTransferBuffer === null ? waitAtStop : Math.min(minTransferBuffer, waitAtStop);
      }
      currentTime = alightAt + extraWalk;

      const depEtaText = boardAt <= 1 ? '即將發車' : `約 ${boardAt} 分後發車`;
      return {
        ...leg,
        walkMin: walk,
        extraWalkMin: extraWalk,
        arriveStopAt,
        boardAt,
        waitAtStop,
        alightAt,
        delayMin,
        missedFirst,
        isEstimated: false,
        boardClock: formatClock(nowDate, boardAt),
        alightClock: formatClock(nowDate, alightAt),
        bufferStatus: idx > 0 ? classifyBuffer(waitAtStop) : null,
        trainInfo: catchable,
        statusText: `${depEtaText} · ${catchable.trainType} ${catchable.trainNo}（表定 ${catchable.scheduledTime}${delayMin > 0 ? `，誤點 +${delayMin} 分` : '，準點'}）`
      };
    }

    // Bus live leg (NewTaipei TDX N1)
    usedBusKeys.push(leg.busKey);
    const entry = resolveBusEstimate(leg, snapshot);
    const busUnavail = getBusStatusUnavailable(entry);
    if (busUnavail) {
      if (!unavailableReason) unavailableReason = `${leg.displayName} ${busUnavail}`;
      const fallbackBoard = arriveStopAt + hw;
      const alightAt = fallbackBoard + ride;
      currentTime = alightAt + extraWalk;
      return {
        ...leg,
        walkMin: walk,
        extraWalkMin: extraWalk,
        arriveStopAt,
        boardAt: fallbackBoard,
        waitAtStop: null,
        alightAt,
        delayMin: 0,
        missedFirst: false,
        boardClock: '--:--',
        alightClock: '--:--',
        bufferStatus: null,
        statusText: busUnavail,
        plateNumb: entry?.plateNumb || ''
      };
    }

    const estimates = Array.isArray(entry.estimatesMin) && entry.estimatesMin.length > 0
      ? entry.estimatesMin
      : [entry.estimateMin];
    const firstEst = estimates[0];
    let missedFirst = false;
    let boardAt = firstEst;
    let usedRealNextBus = false;

    if (firstEst < arriveStopAt) {
      missedFirst = true;
      const realNext = estimates.find((m) => m >= arriveStopAt);
      if (realNext !== undefined) {
        boardAt = realNext;
        usedRealNextBus = true;
      } else {
        // Estimate effective headway from multi-bus gap or opposite-direction turnaround if available
        let estHw = hw;
        if (estimates.length >= 2 && estimates[1] > estimates[0]) {
          estHw = Math.max(5, estimates[1] - estimates[0]);
        } else if (leg.busKey === '843' && leg.direction === 1 && leg.stopName === '捷運亞東醫院站') {
          const oppKey = busEntryKey(BUS_ROUTES['843'].tdxRouteName, 0, '捷運亞東醫院站');
          const oppEst = snapshot?.busMap?.[oppKey]?.estimateMin;
          if (Number.isFinite(oppEst) && oppEst > 0) {
            const turnaroundArrival = oppEst + 22;
            if (turnaroundArrival > firstEst + 8) {
              estHw = Math.min(hw, turnaroundArrival - firstEst);
            }
          }
        }
        let nextDep = firstEst + estHw;
        while (nextDep < arriveStopAt) nextDep += estHw;
        boardAt = nextDep;
      }
    }

    const waitAtStop = Math.max(0, boardAt - arriveStopAt);
    const alightAt = boardAt + ride;
    totalWait += waitAtStop;
    if (idx > 0) {
      minTransferBuffer = minTransferBuffer === null ? waitAtStop : Math.min(minTransferBuffer, waitAtStop);
    }
    currentTime = alightAt + extraWalk;

    const missGap = arriveStopAt - firstEst;
    let statusText;
    if (missedFirst) {
      const nearMissPrefix = missGap <= 2
        ? `前班約 ${firstEst} 分到（僅差 ${missGap} 分，走快點仍有機會）`
        : `前班約 ${firstEst} 分到站恐趕不上`;
      statusText = usedRealNextBus
        ? `${nearMissPrefix}，下下班即時約 ${boardAt} 分後來`
        : `${nearMissPrefix}，下下班估約 ${boardAt} 分後來`;
    } else {
      statusText = firstEst <= 1 ? `進站中（約 ${firstEst} 分）` : `約 ${firstEst} 分後來`;
    }

    return {
      ...leg,
      walkMin: walk,
      extraWalkMin: extraWalk,
      arriveStopAt,
      boardAt,
      waitAtStop,
      alightAt,
      firstEst,
      delayMin: 0,
      missedFirst,
      boardClock: formatClock(nowDate, boardAt),
      alightClock: formatClock(nowDate, alightAt),
      bufferStatus: idx > 0 ? classifyBuffer(waitAtStop) : null,
      statusText,
      plateNumb: entry.plateNumb || '',
      isLastBus: Boolean(entry.isLastBus)
    };
  });

  return {
    ...plan,
    legResults,
    usedBusKeys,
    totalMin: currentTime,
    totalWait,
    totalWalk,
    hasDelay,
    maxDelay,
    minTransferBuffer,
    etaClock: formatClock(nowDate, currentTime),
    isTransfer: plan.legs.length > 1,
    unavailableReason,
    ubikeNote,
    contextTag: null
  };
}

export function classifyBuffer(waitMin) {
  if (waitMin >= 5) {
    return { level: 'ok', text: `餘裕充足 ${waitMin} 分` };
  }
  if (waitMin >= 2) {
    return { level: 'warn', text: `銜接剛好 ${waitMin} 分` };
  }
  return { level: 'danger', text: `很趕！僅剩 ${waitMin} 分` };
}

function getEffectiveStrategy(strategy, weatherInfo) {
  return strategy || (weatherInfo?.isBadWeather ? 'least_walk' : 'fastest');
}

function rearYouBikeUnavailable(snapshot) {
  const main = snapshot?.youbikeMap?.[YOUBIKE_STATIONS.shulinRear.uid]?.rent ?? 0;
  const park = snapshot?.youbikeMap?.[YOUBIKE_STATIONS.shulinRearPark.uid]?.rent ?? 0;
  return main <= 0 && park <= 0;
}

/**
 * Rank evaluated plans according to strategy, weather, and contextual fallback triggers:
 * - 858/859 unavailable or wait > 15m AND (bad weather OR no rear YouBike) => highlight 藍38 / 橘26 → 三東紡織
 * - 843 unavailable or wait > 18m => highlight 712 / 藍37 backup
 */
export function rankPlans(evaluated, { strategy = 'fastest', weatherInfo = null, snapshot = null } = {}) {
  const mode = getEffectiveStrategy(strategy, weatherInfo);
  const wInfo = weatherInfo || classifyWeather(snapshot?.weather);
  const noBike = snapshot ? rearYouBikeUnavailable(snapshot) : false;

  // Check primary 858 / 859 wait status
  const p858 = evaluated.filter((p) => p.usedBusKeys.includes('858'));
  const p859 = evaluated.filter((p) => p.usedBusKeys.includes('859'));
  const primaries858 = [...p858, ...p859];
  const noGood858Or859 =
    primaries858.length > 0 &&
    primaries858.every((p) => {
      if (p.unavailableReason) return true;
      const busLeg = p.legResults.find((l) => l.busKey === '858' || l.busKey === '859');
      return busLeg && busLeg.waitAtStop !== null && busLeg.waitAtStop > 15;
    });

  // Check primary 843 wait status
  const p843 = evaluated.filter((p) => p.usedBusKeys.includes('843'));
  const noGood843 =
    p843.length > 0 &&
    p843.every((p) => {
      if (p.unavailableReason) return true;
      const busLeg = p.legResults.find((l) => l.busKey === '843');
      return busLeg && busLeg.waitAtStop !== null && busLeg.waitAtStop > 18;
    });

  const tagged = evaluated.map((p) => {
    let contextTag = null;
    if (p.category === 'sandong_backup' && noGood858Or859 && (wInfo.isBadWeather || noBike)) {
      contextTag = '無858/859・三東紡織少步行';
    } else if (p.category === 'backup_843' && noGood843) {
      contextTag = '843 久候・替代備案';
    } else if (p.category === 'tra_walk' && noGood858Or859 && !wInfo.isBadWeather) {
      contextTag = '公車久候・火車走回家';
    }
    return { ...p, contextTag };
  });

  const unavailPenalty = (p) => (p.unavailableReason ? 10000 : 0);
  const untriggeredBackupPenalty = (p) => (p.isBackup && !p.contextTag ? 6 : 0);

  return tagged.sort((a, b) => {
    if (mode === 'least_walk') {
      const aWalkScore = unavailPenalty(a) + a.totalWalk;
      const bWalkScore = unavailPenalty(b) + b.totalWalk;
      return aWalkScore - bWalkScore || a.totalMin - b.totalMin;
    }
    if (mode === 'least_wait') {
      const aScore = unavailPenalty(a) + a.totalWait;
      const bScore = unavailPenalty(b) + b.totalWait;
      return aScore - bScore || a.totalMin - b.totalMin;
    }
    if (mode === 'safe_transfer') {
      const score = (p) => {
        let s = unavailPenalty(p) + untriggeredBackupPenalty(p) + p.totalMin;
        if (p.hasDelay && p.maxDelay >= 5) s += 15;
        if (p.isTransfer && p.minTransferBuffer !== null && p.minTransferBuffer < 3) s += 12;
        if (p.isTransfer && p.legResults.some((l) => l.missedFirst)) s += 8;
        if (p.contextTag) s -= 6;
        return s;
      };
      return score(a) - score(b);
    }
    // fastest (prefer primary routes over untriggered backups; boost triggered contextual backup)
    const fastScore = (p) => {
      let s = unavailPenalty(p) + untriggeredBackupPenalty(p) + p.totalMin;
      if (p.category === 'sandong_backup' && p.contextTag) s -= 2;
      return s;
    };
    return fastScore(a) - fastScore(b) || a.totalWait - b.totalWait;
  });
}

export function evaluateAndRankPlans(plans, snapshot, { origin, destId, strategy, walkOverrides, showBackup = true, nowDate = new Date() } = {}) {
  const weatherInfo = classifyWeather(snapshot?.weather);
  const allMatching = plans.filter((p) => p.destId === destId && p.origins.includes(origin));
  let matching = allMatching;
  if (!showBackup) {
    const primaries = allMatching.filter((p) => !p.isBackup);
    matching = primaries.length >= 2 ? primaries : allMatching;
  }
  const evaluated = matching.map((p) => evaluatePlan(p, snapshot, { origin, walkOverrides, weatherInfo, nowDate }));
  return {
    weatherInfo,
    ranked: rankPlans(evaluated, { strategy, weatherInfo, snapshot })
  };
}

const ORIGIN_SELF_DEST = {
  '家樂福公司': 'home',
  '文林國小潭興街': 'home',
  '台北車站': 'tpe',
  '行天宮站': 'xingtian',
  '忠孝新生站': 'zhongxiao',
  '民權西路站': 'minquan',
  '亞東醫院站': 'yadong'
};

export function sortDestinations(destinations, { origin = '', destUsage = {} } = {}) {
  const selfDestId = ORIGIN_SELF_DEST[origin] || null;
  return destinations
    .map((d, index) => ({
      dest: d,
      index,
      isSelf: selfDestId !== null && d.id === selfDestId,
      count: Number(destUsage?.[d.id]) || 0
    }))
    .sort((a, b) => {
      if (a.isSelf !== b.isSelf) return a.isSelf ? 1 : -1;
      if (b.count !== a.count) return b.count - a.count;
      return a.index - b.index;
    })
    .map((item) => item.dest);
}

