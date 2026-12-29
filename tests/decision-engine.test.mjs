import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_PLANS,
  DEFAULT_DESTINATIONS,
  YOUBIKE_STATIONS,
  BUS_ROUTES
} from '../js/config/routes.js';
import {
  parseTdxBusEstimates,
  parseTdxTraLiveBoard,
  parseTdxTraTimetable,
  mergeTraTimetableWithLive,
  parseTdxYouBike,
  parseCwaForecast,
  buildDemoSnapshot,
  busEntryKey
} from '../js/services/api.js';
import {
  haversineMeters,
  resolveGpsOrigin,
  classifyWeather,
  classifyBuffer,
  evaluatePlan,
  evaluateAndRankPlans,
  sortDestinations
} from '../js/engine/decision.js';

const FIXED_NOW = new Date('2026-12-25T10:00:00+08:00');

test('1. Multi-leg transfer timing, missed-first-bus rollover, and buffer classification', () => {
  assert.deepEqual(classifyBuffer(6), { level: 'ok', text: '餘裕充足 6 分' });
  assert.deepEqual(classifyBuffer(3), { level: 'warn', text: '銜接剛好 3 分' });
  assert.deepEqual(classifyBuffer(1), { level: 'danger', text: '很趕！僅剩 1 分' });

  const plan = DEFAULT_PLANS.find((p) => p.id === 'h_tpe_tra_858');
  assert.ok(plan);

  const snapshot = buildDemoSnapshot({ weatherPreset: 'comfort' }, FIXED_NOW);
  // TRA leaves at +9m, ride 18m -> arrives Shulin at 27m, walk 3m -> arrives stop at 30m.
  // 858 firstEst is 5m (< 30m) with headway 15m => rolls over 5 -> 20 -> 35 (wait 5m, 餘裕充足)
  const ev = evaluatePlan(plan, snapshot, { nowDate: FIXED_NOW });
  assert.equal(ev.unavailableReason, null);
  assert.equal(ev.legResults[1].missedFirst, true);
  assert.equal(ev.legResults[1].arriveStopAt, 30);
  assert.equal(ev.legResults[1].boardAt, 35);
  assert.equal(ev.legResults[1].waitAtStop, 5);
  assert.equal(ev.legResults[1].bufferStatus.level, 'ok');
  assert.equal(ev.totalMin, 45);
});

test('2. TRA delay recalculation shifts recommendation', () => {
  const onTimeSnap = buildDemoSnapshot({ simulateTraDelay: false, weatherPreset: 'rain' }, FIXED_NOW);
  const delayedSnap = buildDemoSnapshot({ simulateTraDelay: true, weatherPreset: 'rain' }, FIXED_NOW);

  const onTime = evaluateAndRankPlans(DEFAULT_PLANS, onTimeSnap, {
    origin: '台北車站',
    destId: 'home',
    strategy: 'fastest',
    nowDate: FIXED_NOW
  }).ranked;

  const delayed = evaluateAndRankPlans(DEFAULT_PLANS, delayedSnap, {
    origin: '台北車站',
    destId: 'home',
    strategy: 'fastest',
    nowDate: FIXED_NOW
  }).ranked;

  const traOnTime = onTime.find((p) => p.id === 'h_tpe_tra_858');
  const traDelayed = delayed.find((p) => p.id === 'h_tpe_tra_858');
  assert.equal(onTime[0].id, 'h_tpe_tra_858');
  assert.ok(traDelayed.hasDelay);
  assert.ok(traDelayed.maxDelay >= 10);
  assert.ok(traDelayed.totalMin > traOnTime.totalMin);
  // In rain (no YouBike) with TRA delayed +10m, MRT BL -> 843 beats delayed TRA -> 858
  assert.equal(delayed[0].id, 'h_tpe_bl_843');
});

test('3. 843 missed / unavailable auto-fallback tags and promotes 712 / 藍37', () => {
  const snap = buildDemoSnapshot({ miss843: true }, FIXED_NOW);
  const { ranked } = evaluateAndRankPlans(DEFAULT_PLANS, snap, {
    origin: '亞東醫院站',
    destId: 'home',
    strategy: 'fastest',
    nowDate: FIXED_NOW
  });

  assert.equal(ranked[0].id, 'h_yz_712');
  assert.equal(ranked[0].contextTag, '843 久候・替代備案');
  const b37 = ranked.find((p) => p.id === 'h_yz_b37');
  assert.equal(b37.contextTag, '843 久候・替代備案');
});

test('4. 樹林火車站 with no 858/859 + rain OR no YouBike recommends 藍38 (Dir 1) / 橘26 (Dir 0) to 三東紡織', () => {
  // Verify exact directions in config
  assert.equal(BUS_ROUTES['藍38'].directions[1].label, '往樹林／文化街二');
  assert.equal(BUS_ROUTES['橘26'].directions[0].label, '往捷運迴龍站／丹鳳派出所');

  // Case A: no 858/859 + rain
  const rainSnap = buildDemoSnapshot({ miss858: true, weatherPreset: 'rain' }, FIXED_NOW);
  const rainRes = evaluateAndRankPlans(DEFAULT_PLANS, rainSnap, {
    origin: '樹林火車站',
    destId: 'home',
    strategy: 'least_walk',
    nowDate: FIXED_NOW
  });
  assert.equal(rainRes.weatherInfo.isBadWeather, true);
  assert.equal(rainRes.ranked[0].category, 'sandong_backup');
  assert.equal(rainRes.ranked[0].contextTag, '無858/859・三東紡織少步行');
  assert.equal(rainRes.ranked[0].legResults[0].direction, rainRes.ranked[0].id === 'h_sl_b38_sandong' ? 1 : 0);

  // Ensure pure walk and YouBike are demoted when raining
  const walkPlan = rainRes.ranked.find((p) => p.id === 'h_sl_walk');
  const bikePlan = rainRes.ranked.find((p) => p.id === 'h_sl_ubike');
  assert.ok(walkPlan.unavailableReason);
  assert.ok(bikePlan.unavailableReason);

  // Case B: comfortable weather, no 858/859 + no rear YouBike
  const noBikeSnap = buildDemoSnapshot({ miss858: true, weatherPreset: 'comfort', noRearYouBike: true }, FIXED_NOW);
  const noBikeRes = evaluateAndRankPlans(DEFAULT_PLANS, noBikeSnap, {
    origin: '樹林火車站',
    destId: 'home',
    strategy: 'fastest',
    nowDate: FIXED_NOW
  });
  assert.equal(noBikeRes.ranked[0].category, 'sandong_backup');
  assert.equal(noBikeRes.ranked[0].contextTag, '無858/859・三東紡織少步行');
});

test('5. YouBike companion rack (NWT500231077) fallback when NWT500231016 has 0 bikes, plus weather lockout', () => {
  const snap = buildDemoSnapshot({ weatherPreset: 'comfort' }, FIXED_NOW);
  snap.youbikeMap[YOUBIKE_STATIONS.shulinRear.uid].rent = 0;
  snap.youbikeMap[YOUBIKE_STATIONS.shulinRearPark.uid].rent = 9;

  const ubikePlan = DEFAULT_PLANS.find((p) => p.id === 'h_sl_ubike');
  const ev = evaluatePlan(ubikePlan, snap, { nowDate: FIXED_NOW });
  assert.equal(ev.unavailableReason, null);
  assert.match(ev.ubikeNote, /後站停車場/);
  assert.match(ev.ubikeNote, /9/);

  // Weather lockout in cold temperature (<= 14°C)
  const coldSnap = buildDemoSnapshot({ weatherPreset: 'cold' }, FIXED_NOW);
  const coldEv = evaluatePlan(ubikePlan, coldSnap, { nowDate: FIXED_NOW });
  assert.match(coldEv.unavailableReason, /很冷不建議騎 YouBike/);
});

test('6. Real TDX Bus N1, TRA v3, Bike v2, and CWA F-D0047-069 (PascalCase + camelCase) parsers', () => {
  // TDX Bus N1 including exact RouteName '985萬大樹林先導公車' and StopStatus handling
  const busRows = [
    {
      RouteName: { Zh_tw: '985萬大樹林先導公車' },
      StopName: { Zh_tw: '捷運迴龍站' },
      Direction: 0,
      EstimateTime: 420,
      StopStatus: 0,
      PlateNumb: '139-U5',
      IsLastBus: false
    },
    {
      RouteName: { Zh_tw: '843' },
      StopName: { Zh_tw: '捷運亞東醫院站' },
      Direction: 1,
      StopStatus: 1,
      NextBusTime: '2026-12-25T10:18:00+08:00'
    },
    {
      RouteName: { Zh_tw: '858' },
      StopName: { Zh_tw: '樹林後火車站' },
      Direction: 0,
      StopStatus: 3
    }
  ];
  const busMap = parseTdxBusEstimates(busRows, FIXED_NOW);
  assert.equal(busMap[busEntryKey('985萬大樹林先導公車', 0, '捷運迴龍站')].estimateMin, 7);
  assert.equal(busMap[busEntryKey('843', 1, '捷運亞東醫院站')].estimateMin, 18);
  assert.equal(busMap[busEntryKey('858', 0, '樹林後火車站')].status, 3);

  // TDX TRA v3 StationLiveBoard
  const traPayload = {
    StationLiveBoards: [
      {
        StationID: '1000',
        TrainNo: '1181',
        TrainTypeName: { Zh_tw: '區間車' },
        EndingStationName: { Zh_tw: '新竹' },
        Direction: 1,
        ScheduledDepartureTime: '10:07:00',
        DelayTime: 6
      },
      {
        StationID: '1040',
        TrainNo: '1182',
        TrainTypeName: { Zh_tw: '區間車' },
        EndingStationName: { Zh_tw: '基隆' },
        ScheduledDepartureTime: '10:12:00',
        DelayTime: 2
      }
    ]
  };
  const traMap = parseTdxTraLiveBoard(traPayload, FIXED_NOW);
  assert.equal(traMap['1000'].south.length, 1);
  assert.equal(traMap['1000'].south[0].effectiveDepMin, 13);
  assert.equal(traMap['1000'].south[0].delayMin, 6);
  // Even TrainNo 1182 inferred as northbound
  assert.equal(traMap['1040'].north.length, 1);
  assert.equal(traMap['1040'].north[0].effectiveDepMin, 14);

  // TDX Bike v2 Availability
  const bikeMap = parseTdxYouBike([
    { StationUID: 'NWT500231016', AvailableRentBikes: 15, AvailableReturnBikes: 22, AvailableRentBikesDetail: { GeneralBikes: 13, ElectricBikes: 2 }, ServiceStatus: 1 },
    { StationUID: 'NWT500231077', AvailableRentBikes: 11, AvailableReturnBikes: 53, ServiceStatus: 1 },
    { StationUID: 'NWT500231007', AvailableRentBikes: 13, AvailableReturnBikes: 31, ServiceStatus: 1 }
  ]);
  assert.equal(bikeMap['NWT500231016'].rent, 15);
  assert.equal(bikeMap['NWT500231016'].electricBikes, 2);
  assert.equal(bikeMap['NWT500231007'].ret, 31);

  // CWA F-D0047-069 PascalCase schema
  const cwaPascal = {
    records: {
      Locations: [{
        Location: [{
          LocationName: '樹林區',
          WeatherElement: [
            { ElementName: '溫度', Time: [{ DataTime: '2026-12-25T10:00:00+08:00', ElementValue: [{ Temperature: '13' }] }] },
            { ElementName: '3小時降雨機率', Time: [{ StartTime: '2026-12-25T09:00:00+08:00', EndTime: '2026-12-25T12:00:00+08:00', ElementValue: [{ ProbabilityOfPrecipitation: '70' }] }] },
            { ElementName: '天氣現象', Time: [{ StartTime: '2026-12-25T09:00:00+08:00', EndTime: '2026-12-25T12:00:00+08:00', ElementValue: [{ Weather: '陰有雨' }] }] }
          ]
        }]
      }]
    }
  };
  const wp = parseCwaForecast(cwaPascal, { nowDate: FIXED_NOW });
  assert.equal(wp.temp, 13);
  assert.equal(wp.pop, 70);
  assert.equal(wp.wx, '陰有雨');
  assert.equal(classifyWeather(wp).isBadWeather, true);

  // CWA F-D0047-069 legacy camelCase schema
  const cwaCamel = {
    records: {
      locations: [{
        location: [{
          locationName: '樹林區',
          weatherElement: [
            { elementName: 'T', time: [{ dataTime: '2026-12-25T10:00:00+08:00', elementValue: [{ value: '24' }] }] },
            { elementName: 'PoP6h', time: [{ startTime: '2026-12-25T09:00:00+08:00', endTime: '2026-12-25T15:00:00+08:00', elementValue: [{ value: '20' }] }] },
            { elementName: 'Wx', time: [{ startTime: '2026-12-25T09:00:00+08:00', endTime: '2026-12-25T15:00:00+08:00', elementValue: [{ value: '多雲' }] }] }
          ]
        }]
      }]
    }
  };
  const wc = parseCwaForecast(cwaCamel, { nowDate: FIXED_NOW });
  assert.equal(wc.temp, 24);
  assert.equal(wc.pop, 20);
  assert.equal(wc.wx, '多雲');
  assert.equal(classifyWeather(wc).isBadWeather, false);
});

test('7. GPS Haversine snapping (<= 650m vs custom origin > 650m)', () => {
  // Very close to 樹林火車站
  const near = resolveGpsOrigin(24.9914, 121.4240);
  assert.equal(near.snapped, true);
  assert.equal(near.origin, '樹林火車站');
  assert.ok(near.distanceM <= 650);

  // Ximending area — far from presets
  const far = resolveGpsOrigin(25.0422, 121.5082);
  assert.equal(far.snapped, false);
  assert.ok(far.hubDistances.length === 4);
  assert.equal(far.hubDistances[0].id, '台北車站');
  assert.ok(haversineMeters(25.0422, 121.5082, 25.0478, 121.5170) > 650);
});

test('8. Origin snapped to 文林國小潭興街 still offers outbound plans boarding at 家樂福公司', () => {
  const snap = buildDemoSnapshot({ weatherPreset: 'comfort' }, FIXED_NOW);

  const yd = evaluateAndRankPlans(DEFAULT_PLANS, snap, {
    origin: '文林國小潭興街',
    destId: 'yadong',
    strategy: 'fastest',
    nowDate: FIXED_NOW
  }).ranked;
  assert.ok(yd.some((p) => p.id === 'out_yd_843'));
  assert.ok(yd.some((p) => p.id === 'out_yd_712'));
  assert.equal(yd.find((p) => p.id === 'out_yd_843').legResults[0].stopName, '家樂福公司');

  const tpe = evaluateAndRankPlans(DEFAULT_PLANS, snap, {
    origin: '文林國小潭興街',
    destId: 'tpe',
    strategy: 'fastest',
    nowDate: FIXED_NOW
  }).ranked;
  assert.ok(tpe.some((p) => p.id === 'out_tpe_843_bl'));
  assert.ok(tpe.some((p) => p.id === 'out_tpe_858_tra'));

  const xt = evaluateAndRankPlans(DEFAULT_PLANS, snap, {
    origin: '文林國小潭興街',
    destId: 'xingtian',
    strategy: 'fastest',
    nowDate: FIXED_NOW
  }).ranked;
  assert.ok(xt.some((p) => p.id === 'out_o_985_line'));
  assert.ok(xt.some((p) => p.id === 'out_xt_843_bl_o'));
});

test('9. TRA headway fallback keeps transfer plans available and h_tpe_tra_walk activates when buses are slow', () => {
  // Case A: StationLiveBoard at 1040 only has a train at +5m, while 858 arrives at +15m
  const sparseTraSnap = buildDemoSnapshot({ weatherPreset: 'comfort' }, FIXED_NOW);
  sparseTraSnap.traMap['1040'].north = [
    { trainNo: '1182', trainType: '區間車', endingStation: '基隆', scheduledTime: '10:05', delayMin: 0, effectiveDepMin: 5, platform: '1' }
  ];
  const outTpe = evaluateAndRankPlans(DEFAULT_PLANS, sparseTraSnap, {
    origin: '家樂福公司',
    destId: 'tpe',
    strategy: 'fastest',
    nowDate: FIXED_NOW
  }).ranked;
  const traOut = outTpe.find((p) => p.id === 'out_tpe_858_tra');
  assert.equal(traOut.unavailableReason, null);
  assert.equal(traOut.legResults[1].isEstimated, true);
  assert.ok(traOut.legResults[1].boardAt >= traOut.legResults[1].arriveStopAt);

  // Case B: From 台北車站 when 858/859 are unavailable in comfort weather, 台鐵 → 樹林 → 步行回家 is available & tagged
  const noBusSnap = buildDemoSnapshot({ miss858: true, weatherPreset: 'comfort', noRearYouBike: true }, FIXED_NOW);
  const homeRes = evaluateAndRankPlans(DEFAULT_PLANS, noBusSnap, {
    origin: '台北車站',
    destId: 'home',
    strategy: 'fastest',
    nowDate: FIXED_NOW
  }).ranked;
  const traWalk = homeRes.find((p) => p.id === 'h_tpe_tra_walk');
  assert.ok(traWalk);
  assert.equal(traWalk.unavailableReason, null);
  assert.equal(traWalk.contextTag, '公車久候・火車走回家');
  assert.match(traWalk.legResults[0].statusText, /分後發車/);
});

test('10. Destination pills sort by selection frequency while pushing current-origin destination last', () => {
  const usage = { home: 12, yadong: 7, tpe: 3, xingtian: 1 };

  // Outside home: most-used ('home') is first, then 'yadong', 'tpe', 'xingtian'
  const fromShulin = sortDestinations(DEFAULT_DESTINATIONS, { origin: '樹林火車站', destUsage: usage });
  assert.equal(fromShulin[0].id, 'home');
  assert.equal(fromShulin[1].id, 'yadong');
  assert.equal(fromShulin[2].id, 'tpe');

  // Departing from home (家樂福公司 or 文林國小潭興街): 'home' moves to the very end, 'yadong' becomes first
  const fromHome = sortDestinations(DEFAULT_DESTINATIONS, { origin: '文林國小潭興街', destUsage: usage });
  assert.equal(fromHome[0].id, 'yadong');
  assert.equal(fromHome[fromHome.length - 1].id, 'home');

  // Departing from 台北車站: 'home' is first, 'tpe' moves to the very end
  const fromTpe = sortDestinations(DEFAULT_DESTINATIONS, { origin: '台北車站', destUsage: usage });
  assert.equal(fromTpe[0].id, 'home');
  assert.equal(fromTpe[fromTpe.length - 1].id, 'tpe');
});

test('11. Major OD pairs always return >= 2 plans and fastest vs least_walk differentiate', () => {
  const snap = buildDemoSnapshot({ weatherPreset: 'comfort' }, FIXED_NOW);
  const pairs = [
    ['家樂福公司', 'tpe'],
    ['家樂福公司', 'xingtian'],
    ['家樂福公司', 'zhongxiao'],
    ['家樂福公司', 'minquan'],
    ['家樂福公司', 'yadong'],
    ['文林國小潭興街', 'zhongxiao'],
    ['文林國小潭興街', 'minquan'],
    ['行天宮站', 'home'],
    ['民權西路站', 'home'],
    ['迴龍站', 'home'],
    ['樹林火車站', 'tpe'],
    ['亞東醫院站', 'tpe']
  ];
  for (const [origin, destId] of pairs) {
    const res = evaluateAndRankPlans(DEFAULT_PLANS, snap, {
      origin,
      destId,
      strategy: 'fastest',
      showBackup: false,
      nowDate: FIXED_NOW
    });
    assert.ok(res.ranked.length >= 2, `Expected >= 2 plans for ${origin} -> ${destId}, got ${res.ranked.length}`);
  }

  // Strategy differentiation: when 843/985 are slow/missed, fastest picks 858->TRA->BL (9m walk) while least_walk picks 985/843 (5m walk)
  const slowBusSnap = buildDemoSnapshot({ miss843: true, weatherPreset: 'comfort' }, FIXED_NOW);
  const fastZx = evaluateAndRankPlans(DEFAULT_PLANS, slowBusSnap, {
    origin: '家樂福公司',
    destId: 'zhongxiao',
    strategy: 'fastest',
    nowDate: FIXED_NOW
  }).ranked;
  const walkZx = evaluateAndRankPlans(DEFAULT_PLANS, slowBusSnap, {
    origin: '家樂福公司',
    destId: 'zhongxiao',
    strategy: 'least_walk',
    nowDate: FIXED_NOW
  }).ranked;
  assert.equal(fastZx[0].id, 'out_zx_858_tra_bl');
  assert.equal(walkZx[0].id, 'out_zx_985_o');
});

test('12. Bus parser extracts Estimates[] 2nd bus and decision engine uses next-next bus + near-miss hint', () => {
  const rows = [
    {
      RouteName: { Zh_tw: '843' },
      StopName: { Zh_tw: '捷運亞東醫院站' },
      Direction: 1,
      StopStatus: 0,
      EstimateTime: 24 * 60,
      Estimates: [
        { EstimateTime: 24 * 60 },
        { EstimateTime: 46 * 60 }
      ]
    }
  ];
  const busMap = parseTdxBusEstimates(rows, FIXED_NOW);
  assert.deepEqual(busMap[busEntryKey('843', 1, '捷運亞東醫院站')].estimatesMin, [24, 46]);

  const snap = buildDemoSnapshot({ weatherPreset: 'comfort' }, FIXED_NOW);
  snap.busMap[busEntryKey('843', 1, '捷運亞東醫院站')] = busMap[busEntryKey('843', 1, '捷運亞東醫院站')];

  const bl843 = DEFAULT_PLANS.find((p) => p.id === 'h_tpe_bl_843');
  const ev = evaluatePlan(bl843, snap, { nowDate: FIXED_NOW });
  // arriveStopAt = 4+2+16+4 = 26; firstEst = 24 (missed by 2m), real 2nd bus = 46
  assert.equal(ev.legResults[1].missedFirst, true);
  assert.equal(ev.legResults[1].boardAt, 46);
  assert.match(ev.legResults[1].statusText, /僅差 2 分/);
  assert.match(ev.legResults[1].statusText, /46 分後來/);
});

test('13. TRA DailyStationTimetable merges live DelayTime and filters trains that stop at Shulin', () => {
  const timetablePayload = {
    StationTimetables: [
      {
        StationID: '1000',
        Direction: 1,
        TimeTables: [
          { TrainNo: '123', TrainTypeName: { Zh_tw: '自強' }, DepartureTime: '10:08' }, // skips Shulin
          { TrainNo: '1181', TrainTypeName: { Zh_tw: '區間車' }, DepartureTime: '10:12' }, // stops at Shulin
          { TrainNo: '1183', TrainTypeName: { Zh_tw: '區間車' }, DepartureTime: '10:26' }  // stops at Shulin
        ]
      },
      {
        StationID: '1040',
        Direction: 1,
        TimeTables: [
          { TrainNo: '1181', TrainTypeName: { Zh_tw: '區間車' }, DepartureTime: '10:30' },
          { TrainNo: '1183', TrainTypeName: { Zh_tw: '區間車' }, DepartureTime: '10:44' }
        ]
      }
    ]
  };
  const livePayload = {
    StationLiveBoards: [
      {
        StationID: '1000',
        TrainNo: '1181',
        TrainTypeName: { Zh_tw: '區間車' },
        Direction: 1,
        ScheduledDepartureTime: '10:12:00',
        DelayTime: 3
      }
    ]
  };

  const tt = parseTdxTraTimetable(timetablePayload);
  const live = parseTdxTraLiveBoard(livePayload, FIXED_NOW);
  const merged = mergeTraTimetableWithLive(tt, live, FIXED_NOW);

  // Train 123 (doesn't stop at Shulin) is filtered out; 1181 (+3m delay -> 15m) and 1183 (26m) remain
  assert.equal(merged['1000'].south.length, 2);
  assert.equal(merged['1000'].south[0].trainNo, '1181');
  assert.equal(merged['1000'].south[0].delayMin, 3);
  assert.equal(merged['1000'].south[0].effectiveDepMin, 15);
  assert.equal(merged['1000'].south[1].trainNo, '1183');
});

test('14. Bus ETA subtracts TDX UpdateTime lag + floors minutes, and 府中站 queries 館前西路口', () => {
  const rows = [
    {
      RouteName: { Zh_tw: '843' },
      StopName: { Zh_tw: '捷運亞東醫院站' },
      Direction: 1,
      StopStatus: 0,
      EstimateTime: 1050, // 17.5m as of 90s ago -> 960s remaining -> floor = 16m
      UpdateTime: new Date(FIXED_NOW.getTime() - 90 * 1000).toISOString()
    }
  ];
  const busMap = parseTdxBusEstimates(rows, FIXED_NOW);
  assert.equal(busMap[busEntryKey('843', 1, '捷運亞東醫院站')].estimateMin, 16);

  const snap = buildDemoSnapshot({ weatherPreset: 'comfort' }, FIXED_NOW);
  const fzHome = evaluateAndRankPlans(DEFAULT_PLANS, snap, {
    origin: '府中站',
    destId: 'home',
    strategy: 'least_walk',
    nowDate: FIXED_NOW
  }).ranked;
  const fz843 = fzHome.find((p) => p.id === 'h_fz_843');
  assert.ok(fz843);
  assert.equal(fz843.legResults[0].stopName, '館前西路口');
});







