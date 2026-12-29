// Verified transit routes, stop names, TDX RouteName / StationUID, and directions
// for Shulin / Banqiao / Taipei daily commuting.

export const HOME_DEST_NAME = '家樂福公司（新北市樹林區）';
export const GPS_SNAP_RADIUS_M = 650;
export const COOLDOWN_SEC = 30;
export const MAX_AUTO_HUB_SUGGESTIONS = 4;

export const KEY_HUBS = ['台北車站', '迴龍站', '亞東醫院站', '樹林火車站'];

export const PRESET_ORIGINS = [
  { id: '家樂福公司', label: '家樂福公司', lat: 24.9994, lng: 121.4184, isHome: true },
  { id: '樹林火車站', label: '樹林火車站', lat: 24.9912, lng: 121.4242 },
  { id: '文林國小潭興街', label: '文林國小潭興街', lat: 24.9985, lng: 121.4202 },
  { id: '亞東醫院站', label: '亞東醫院站', lat: 24.9980, lng: 121.4525 },
  { id: '府中站', label: '府中站', lat: 25.0085, lng: 121.4594 },
  { id: '迴龍站', label: '迴龍站', lat: 25.0219, lng: 121.4119 },
  { id: '台北車站', label: '台北車站', lat: 25.0478, lng: 121.5170 },
  { id: '忠孝新生站', label: '忠孝新生站', lat: 25.0424, lng: 121.5329 },
  { id: '行天宮站', label: '行天宮站', lat: 25.0597, lng: 121.5332 },
  { id: '民權西路站', label: '民權西路站', lat: 25.0629, lng: 121.5193 }
];

// Exact TDX City: NewTaipei RouteName and Direction (0 = 去程, 1 = 返程)
export const BUS_ROUTES = {
  '843': {
    shortName: '843',
    tdxRouteName: '843',
    operator: '臺北客運（固定班次）',
    ebusUrl: 'https://ebus.gov.taipei/EBus/VsSimpleMap?routeid=0400084300&gb=1',
    directions: {
      0: { label: '往捷運府中站', short: '去程往府中', note: '家樂福公司 → 亞東醫院／府中' },
      1: { label: '往樹林藝文綜合行政大樓', short: '返程往樹林', note: '亞東醫院／府中 → 家樂福公司' }
    }
  },
  '858': {
    shortName: '858',
    tdxRouteName: '858',
    operator: '三重客運',
    ebusUrl: 'https://ebus.gov.taipei/EBus/VsSimpleMap?routeid=0412085800&gb=0',
    directions: {
      0: { label: '往桃園酒廠／華亞園區', short: '去程往華亞', note: '樹林後火車站 → 家樂福公司（直達）' },
      1: { label: '往東昇公園', short: '返程往樹林', note: '家樂福公司 → 樹林後火車站' }
    }
  },
  '859': {
    shortName: '859',
    tdxRouteName: '859',
    operator: '三重客運',
    ebusUrl: 'https://ebus.gov.taipei/EBus/VsSimpleMap?routeid=0412085900&gb=0',
    directions: {
      0: { label: '往東昇福德宮／樹林', short: '去程往樹林', note: '家樂福公司 → 樹林後火車站' },
      1: { label: '往泰山', short: '返程往泰山', note: '樹林後火車站 → 家樂福公司（直達）' }
    }
  },
  '985': {
    shortName: '985',
    tdxRouteName: '985萬大樹林先導公車',
    operator: '三重客運',
    ebusUrl: 'https://ebus.gov.taipei/EBus/VsSimpleMap?routeid=0410098500&gb=0',
    directions: {
      0: { label: '往捷運龍山寺站', short: '去程往龍山寺', note: '捷運迴龍站 → 家樂福公司' },
      1: { label: '往新莊／大安變電所', short: '返程往新莊', note: '家樂福公司 → 捷運迴龍站' }
    }
  },
  '712': {
    shortName: '712',
    tdxRouteName: '712',
    operator: '三重客運（843 備案）',
    ebusUrl: 'https://ebus.gov.taipei/EBus/VsSimpleMap?routeid=0412071200&gb=1',
    directions: {
      0: { label: '往捷運亞東醫院站', short: '去程往亞東醫院', note: '三東紡織／潭底 → 捷運亞東醫院站' },
      1: { label: '往迴龍／俊興俊安街口', short: '返程往迴龍', note: '捷運亞東醫院站 → 三東紡織／潭底／武林國小' }
    }
  },
  '藍37': {
    shortName: '藍37',
    tdxRouteName: '藍37',
    operator: '三重客運（843 備案）',
    ebusUrl: 'https://ebus.gov.taipei/EBus/VsSimpleMap?routeid=0412003700&gb=1',
    directions: {
      0: { label: '往萬坪公園／板橋', short: '去程往板橋', note: '大唐江山／十三公 → 捷運亞東醫院站' },
      1: { label: '往龍壽里', short: '返程往龍壽里', note: '捷運亞東醫院站 → 十三公／許厝／大唐江山' }
    }
  },
  '藍38': {
    shortName: '藍38',
    tdxRouteName: '藍38',
    operator: '三重客運（班次多備案）',
    ebusUrl: 'https://ebus.gov.taipei/EBus/VsSimpleMap?routeid=0412003800&gb=1',
    directions: {
      0: { label: '往萬坪公園／板橋', short: '去程往板橋', note: '三東紡織 → 樹林後火車站／亞東醫院' },
      1: { label: '往樹林／文化街二', short: '返程往樹林', note: '樹林後火車站 → 中山路口 → 三東紡織' }
    }
  },
  '橘26': {
    shortName: '橘26',
    tdxRouteName: '橘26',
    operator: '三重客運（班次多備案）',
    ebusUrl: 'https://ebus.gov.taipei/EBus/VsSimpleMap?routeid=0412260000&gb=0',
    directions: {
      0: { label: '往捷運迴龍站／丹鳳派出所', short: '去程往迴龍', note: '樹林後火車站 → 中山路口 → 三東紡織' },
      1: { label: '往東昇公園', short: '返程往樹林', note: '三東紡織 → 樹林後火車站' }
    }
  }
};

export const TDX_BUS_ROUTE_NAMES = Object.values(BUS_ROUTES).map((r) => r.tdxRouteName);

export const YOUBIKE_STATIONS = {
  shulinRear: {
    uid: 'NWT500231016',
    name: '樹林火車站(後站)',
    shortName: '樹林後站'
  },
  shulinRearPark: {
    uid: 'NWT500231077',
    name: '台鐵樹林車站(後站停車場)',
    shortName: '後站停車場'
  },
  wenlin: {
    uid: 'NWT500231007',
    name: '文林國小(潭興街)',
    shortName: '文林國小(潭興街)'
  }
};

export const TRA_STATIONS = {
  '1000': { id: '1000', name: '臺北', shortName: '台北車站' },
  '1020': { id: '1020', name: '板橋', shortName: '板橋車站' },
  '1040': { id: '1040', name: '樹林', shortName: '樹林火車站' }
};

export const DEFAULT_WALK_OVERRIDES = {
  shulinTransferWalk: 3,   // 樹林月台 → 後站公車站牌
  sandongToHomeWalk: 5,    // 三東紡織下車 → 走回家樂福公司
  wenlinToHomeWalk: 4,     // 文林國小(潭興街) 還車 → 走回家樂福公司
  yadongTransferWalk: 4,   // 捷運亞東醫院站 → 公車站牌
  huilongTransferWalk: 3,  // 捷運迴龍站 → 985 公車站牌
  homeToBusStopWalk: 2     // 家樂福公司 → 附近公車站牌
};

export const DEFAULT_DESTINATIONS = [
  { id: 'home', label: '回家（家樂福公司）', mapsQuery: HOME_DEST_NAME },
  { id: 'tpe', label: '往台北車站', mapsQuery: '台北車站' },
  { id: 'xingtian', label: '往行天宮', mapsQuery: '捷運行天宮站' },
  { id: 'zhongxiao', label: '往忠孝新生', mapsQuery: '捷運忠孝新生站' },
  { id: 'minquan', label: '往民權西路', mapsQuery: '捷運民權西路站' },
  { id: 'yadong', label: '往亞東醫院', mapsQuery: '捷運亞東醫院站' }
];

// Leg bus keys correspond to BUS_ROUTES[shortName]; direction strictly verified above.
export const DEFAULT_PLANS = [
  // ============== 回家（從樹林火車站） ==============
  {
    id: 'h_sl_858',
    destId: 'home',
    origins: ['樹林火車站'],
    title: '樹林後站 → 858 直達家樂福',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '858',
        direction: 0,
        stopName: '樹林後火車站',
        displayName: '858',
        lineClass: 'bus',
        directionText: '往 桃園酒廠／華亞園區',
        avoidText: '非往東昇公園',
        stopHint: '樹林後火車站上車 · 家樂福公司直達下車',
        walkKey: 'shulinTransferWalk',
        walkMin: 3,
        rideMin: 10,
        headwayMin: 15
      }
    ]
  },
  {
    id: 'h_sl_859',
    destId: 'home',
    origins: ['樹林火車站'],
    title: '樹林後站 → 859 直達家樂福',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '859',
        direction: 1,
        stopName: '樹林後火車站',
        displayName: '859',
        lineClass: 'bus',
        directionText: '往 泰山',
        avoidText: '非往東昇福德宮／樹林',
        stopHint: '樹林後火車站上車 · 家樂福公司直達下車',
        walkKey: 'shulinTransferWalk',
        walkMin: 3,
        rideMin: 11,
        headwayMin: 20
      }
    ]
  },
  {
    id: 'h_sl_ubike',
    destId: 'home',
    origins: ['樹林火車站'],
    title: 'YouBike：樹林後站 → 文林國小(潭興街)',
    category: 'ubike',
    isBackup: false,
    usesUbike: 'shulinRear',
    ubikeFallback: 'shulinRearPark',
    ubikeReturn: 'wenlin',
    legs: [
      {
        type: 'ubike',
        displayName: 'YouBike 2.0',
        lineClass: 'ubike',
        directionText: '樹林後站 → 文林國小(潭興街)',
        stopHint: '停文林國小(潭興街)再步行回家',
        walkMin: 3,
        extraWalkKey: 'wenlinToHomeWalk',
        extraWalkMin: 4,
        rideMin: 7
      }
    ]
  },
  {
    id: 'h_sl_b38_sandong',
    destId: 'home',
    origins: ['樹林火車站'],
    title: '藍38 → 三東紡織（少步行）',
    category: 'sandong_backup',
    isBackup: true,
    backupFor: ['858', '859'],
    legs: [
      {
        type: 'bus',
        busKey: '藍38',
        direction: 1,
        stopName: '樹林後火車站',
        displayName: '藍38',
        lineClass: 'bus',
        directionText: '往 樹林／文化街二',
        avoidText: '非往萬坪公園／板橋',
        stopHint: '樹林後火車站 → 三東紡織下車，步行回家',
        walkKey: 'shulinTransferWalk',
        extraWalkKey: 'sandongToHomeWalk',
        walkMin: 3,
        extraWalkMin: 5,
        rideMin: 6,
        headwayMin: 10
      }
    ]
  },
  {
    id: 'h_sl_o26_sandong',
    destId: 'home',
    origins: ['樹林火車站'],
    title: '橘26 → 三東紡織（少步行）',
    category: 'sandong_backup',
    isBackup: true,
    backupFor: ['858', '859'],
    legs: [
      {
        type: 'bus',
        busKey: '橘26',
        direction: 0,
        stopName: '樹林後火車站',
        displayName: '橘26',
        lineClass: 'bus',
        directionText: '往 捷運迴龍站／丹鳳派出所',
        avoidText: '非往東昇公園',
        stopHint: '樹林後火車站 → 三東紡織下車，步行回家',
        walkKey: 'shulinTransferWalk',
        extraWalkKey: 'sandongToHomeWalk',
        walkMin: 3,
        extraWalkMin: 5,
        rideMin: 6,
        headwayMin: 12
      }
    ]
  },
  {
    id: 'h_sl_walk',
    destId: 'home',
    origins: ['樹林火車站'],
    title: '從樹林火車站直接步行回家',
    category: 'walk',
    isBackup: false,
    weatherSensitiveWalk: true,
    legs: [
      {
        type: 'walk',
        displayName: '純步行',
        lineClass: 'walk',
        directionText: '樹林後站 → 家樂福公司',
        stopHint: '天氣舒適且不想等車時可直接走',
        walkMin: 18,
        rideMin: 0
      }
    ]
  },

  // ============== 回家（從文林國小潭興街） ==============
  {
    id: 'h_wl_walk',
    destId: 'home',
    origins: ['文林國小潭興街'],
    title: '文林國小(潭興街) 步行回家',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'walk',
        displayName: '步行',
        lineClass: 'walk',
        directionText: '潭興街 → 家樂福公司',
        stopHint: '還完 YouBike 後直接散步回家',
        walkKey: 'wenlinToHomeWalk',
        walkMin: 4,
        rideMin: 0
      }
    ]
  },

  // ============== 回家（從台北車站／忠孝新生站） ==============
  {
    id: 'h_tpe_tra_858',
    destId: 'home',
    origins: ['台北車站', '忠孝新生站'],
    title: '台鐵 → 樹林 → 858 直達',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'tra',
        stationId: '1000',
        traDir: 'south',
        displayName: '台鐵區間車',
        lineClass: 'tra',
        directionText: '南下往 樹林／中壢／新竹',
        stopHint: '台北車站 第 3 月台（南下順行／奇數車次）',
        walkMin: 5,
        rideMin: 18,
        headwayMin: 14
      },
      {
        type: 'bus',
        busKey: '858',
        direction: 0,
        stopName: '樹林後火車站',
        displayName: '858',
        lineClass: 'bus',
        directionText: '往 桃園酒廠／華亞園區',
        avoidText: '非往東昇公園',
        stopHint: '樹林後火車站 → 家樂福公司直達',
        walkKey: 'shulinTransferWalk',
        walkMin: 3,
        rideMin: 10,
        headwayMin: 15
      }
    ]
  },
  {
    id: 'h_tpe_tra_859',
    destId: 'home',
    origins: ['台北車站', '忠孝新生站'],
    title: '台鐵 → 樹林 → 859 直達',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'tra',
        stationId: '1000',
        traDir: 'south',
        displayName: '台鐵區間車',
        lineClass: 'tra',
        directionText: '南下往 樹林／中壢／新竹',
        stopHint: '台北車站 第 3 月台（南下順行／奇數車次）',
        walkMin: 5,
        rideMin: 18,
        headwayMin: 14
      },
      {
        type: 'bus',
        busKey: '859',
        direction: 1,
        stopName: '樹林後火車站',
        displayName: '859',
        lineClass: 'bus',
        directionText: '往 泰山',
        avoidText: '非往東昇福德宮／樹林',
        stopHint: '樹林後火車站 → 家樂福公司直達',
        walkKey: 'shulinTransferWalk',
        walkMin: 3,
        rideMin: 11,
        headwayMin: 20
      }
    ]
  },
  {
    id: 'h_tpe_tra_ubike',
    destId: 'home',
    origins: ['台北車站', '忠孝新生站'],
    title: '台鐵 → 樹林 → YouBike 文林國小',
    category: 'ubike',
    isBackup: false,
    usesUbike: 'shulinRear',
    ubikeFallback: 'shulinRearPark',
    ubikeReturn: 'wenlin',
    legs: [
      {
        type: 'tra',
        stationId: '1000',
        traDir: 'south',
        displayName: '台鐵區間車',
        lineClass: 'tra',
        directionText: '南下往 樹林／中壢／新竹',
        stopHint: '台北車站 第 3 月台（南下順行／奇數車次）',
        walkMin: 5,
        rideMin: 18,
        headwayMin: 14
      },
      {
        type: 'ubike',
        displayName: 'YouBike 2.0',
        lineClass: 'ubike',
        directionText: '樹林後站 → 文林國小(潭興街)',
        stopHint: '出後站借車，停文林國小再走回家',
        walkMin: 3,
        extraWalkKey: 'wenlinToHomeWalk',
        extraWalkMin: 4,
        rideMin: 7
      }
    ]
  },
  {
    id: 'h_tpe_tra_walk',
    destId: 'home',
    origins: ['台北車站', '忠孝新生站'],
    title: '台鐵 → 樹林 → 步行回家',
    category: 'tra_walk',
    isBackup: true,
    legs: [
      {
        type: 'tra',
        stationId: '1000',
        traDir: 'south',
        displayName: '台鐵區間車',
        lineClass: 'tra',
        directionText: '南下往 樹林／中壢／新竹',
        stopHint: '台北車站 第 3 月台（南下順行／奇數車次）',
        walkMin: 5,
        rideMin: 18,
        headwayMin: 14
      },
      {
        type: 'walk',
        displayName: '步行回家',
        lineClass: 'walk',
        directionText: '樹林後站 → 家樂福公司',
        stopHint: '公車要等太久或沒 YouBike 時直接走回家',
        walkMin: 18,
        rideMin: 0
      }
    ]
  },
  {
    id: 'h_tpe_tra_b38',
    destId: 'home',
    origins: ['台北車站', '忠孝新生站'],
    title: '台鐵 → 樹林 → 藍38 三東紡織',
    category: 'sandong_backup',
    isBackup: true,
    backupFor: ['858', '859'],
    legs: [
      {
        type: 'tra',
        stationId: '1000',
        traDir: 'south',
        displayName: '台鐵區間車',
        lineClass: 'tra',
        directionText: '南下往 樹林／中壢／新竹',
        stopHint: '台北車站 第 3 月台（南下順行／奇數車次）',
        walkMin: 5,
        rideMin: 18,
        headwayMin: 14
      },
      {
        type: 'bus',
        busKey: '藍38',
        direction: 1,
        stopName: '樹林後火車站',
        displayName: '藍38',
        lineClass: 'bus',
        directionText: '往 樹林／文化街二',
        avoidText: '非往萬坪公園／板橋',
        stopHint: '無 858/859 且下雨或無 YouBike 時改搭至三東紡織',
        walkKey: 'shulinTransferWalk',
        extraWalkKey: 'sandongToHomeWalk',
        walkMin: 3,
        extraWalkMin: 5,
        rideMin: 6,
        headwayMin: 10
      }
    ]
  },
  {
    id: 'h_tpe_tra_o26',
    destId: 'home',
    origins: ['台北車站', '忠孝新生站'],
    title: '台鐵 → 樹林 → 橘26 三東紡織',
    category: 'sandong_backup',
    isBackup: true,
    backupFor: ['858', '859'],
    legs: [
      {
        type: 'tra',
        stationId: '1000',
        traDir: 'south',
        displayName: '台鐵區間車',
        lineClass: 'tra',
        directionText: '南下往 樹林／中壢／新竹',
        stopHint: '台北車站 第 3 月台（南下順行／奇數車次）',
        walkMin: 5,
        rideMin: 18,
        headwayMin: 14
      },
      {
        type: 'bus',
        busKey: '橘26',
        direction: 0,
        stopName: '樹林後火車站',
        displayName: '橘26',
        lineClass: 'bus',
        directionText: '往 捷運迴龍站／丹鳳派出所',
        avoidText: '非往東昇公園',
        stopHint: '無 858/859 且下雨或無 YouBike 時改搭至三東紡織',
        walkKey: 'shulinTransferWalk',
        extraWalkKey: 'sandongToHomeWalk',
        walkMin: 3,
        extraWalkMin: 5,
        rideMin: 6,
        headwayMin: 12
      }
    ]
  },
  {
    id: 'h_tpe_bl_843',
    destId: 'home',
    origins: ['台北車站', '忠孝新生站'],
    title: '板南線 → 亞東醫院 → 843',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'mrt',
        displayName: '板南線 BL',
        lineClass: 'mrt-bl',
        directionText: '往 亞東醫院／頂埔',
        stopHint: '板南線月台往頂埔方向',
        walkMin: 4,
        rideMin: 16,
        headwayMin: 4
      },
      {
        type: 'bus',
        busKey: '843',
        direction: 1,
        stopName: '捷運亞東醫院站',
        displayName: '843',
        lineClass: 'bus',
        directionText: '往 樹林藝文綜合行政大樓',
        avoidText: '非往捷運府中站',
        stopHint: '亞東醫院站往樹林側 · 家樂福公司下車',
        walkKey: 'yadongTransferWalk',
        walkMin: 4,
        rideMin: 17,
        headwayMin: 24
      }
    ]
  },
  {
    id: 'h_tpe_bl_712',
    destId: 'home',
    origins: ['台北車站', '忠孝新生站'],
    title: '板南線 → 亞東醫院 → 712',
    category: 'backup_843',
    isBackup: true,
    backupFor: ['843'],
    legs: [
      {
        type: 'mrt',
        displayName: '板南線 BL',
        lineClass: 'mrt-bl',
        directionText: '往 亞東醫院／頂埔',
        stopHint: '板南線月台往頂埔方向',
        walkMin: 4,
        rideMin: 16,
        headwayMin: 4
      },
      {
        type: 'bus',
        busKey: '712',
        direction: 1,
        stopName: '捷運亞東醫院站',
        displayName: '712',
        lineClass: 'bus',
        directionText: '往 迴龍／俊興俊安街口',
        avoidText: '非往捷運亞東醫院站',
        stopHint: '843 趕不上備案 · 三東紡織／潭底／武林國小下車',
        walkKey: 'yadongTransferWalk',
        extraWalkKey: 'sandongToHomeWalk',
        walkMin: 4,
        extraWalkMin: 5,
        rideMin: 22,
        headwayMin: 15
      }
    ]
  },
  {
    id: 'h_tpe_bl_b37',
    destId: 'home',
    origins: ['台北車站', '忠孝新生站'],
    title: '板南線 → 亞東醫院 → 藍37',
    category: 'backup_843',
    isBackup: true,
    backupFor: ['843'],
    legs: [
      {
        type: 'mrt',
        displayName: '板南線 BL',
        lineClass: 'mrt-bl',
        directionText: '往 亞東醫院／頂埔',
        stopHint: '板南線月台往頂埔方向',
        walkMin: 4,
        rideMin: 16,
        headwayMin: 4
      },
      {
        type: 'bus',
        busKey: '藍37',
        direction: 1,
        stopName: '捷運亞東醫院站',
        displayName: '藍37',
        lineClass: 'bus',
        directionText: '往 龍壽里',
        avoidText: '非往萬坪公園／板橋',
        stopHint: '843 趕不上備案 · 十三公／許厝／大唐江山下車',
        walkKey: 'yadongTransferWalk',
        extraWalkMin: 6,
        walkMin: 4,
        rideMin: 24,
        headwayMin: 18
      }
    ]
  },

  // ============== 回家（從行天宮／民權西路／忠孝新生） ==============
  {
    id: 'h_o_985',
    destId: 'home',
    origins: ['行天宮站', '民權西路站', '忠孝新生站'],
    title: '中和新蘆線 → 迴龍 → 985',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'mrt',
        displayName: '中和新蘆線 O',
        lineClass: 'mrt-o',
        directionText: '往 迴龍',
        avoidText: '注意別搭到往蘆洲班次',
        stopHint: '確認月台顯示終點為「迴龍」',
        walkMin: 3,
        rideMin: 28,
        headwayMin: 6
      },
      {
        type: 'bus',
        busKey: '985',
        direction: 0,
        stopName: '捷運迴龍站',
        displayName: '985',
        lineClass: 'bus',
        directionText: '往 捷運龍山寺站',
        avoidText: '非往新莊／大安變電所',
        stopHint: '捷運迴龍站出口站牌 → 家樂福公司下車',
        walkKey: 'huilongTransferWalk',
        walkMin: 3,
        rideMin: 18,
        headwayMin: 20
      }
    ]
  },
  {
    id: 'h_o_tra_858',
    destId: 'home',
    origins: ['行天宮站', '民權西路站'],
    title: '捷運 → 台北車站 → 台鐵 → 樹林 → 858',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'mrt',
        displayName: '捷運轉乘',
        lineClass: 'mrt-r',
        directionText: '往 台北車站',
        stopHint: '民權西路搭紅線／行天宮搭橘線至忠孝新生轉板南線到台北車站',
        walkMin: 3,
        rideMin: 10,
        headwayMin: 4
      },
      {
        type: 'tra',
        stationId: '1000',
        traDir: 'south',
        displayName: '台鐵區間車',
        lineClass: 'tra',
        directionText: '南下往 樹林／中壢／新竹',
        stopHint: '台北車站 第 3 月台（南下順行／奇數車次）',
        walkMin: 5,
        rideMin: 18,
        headwayMin: 14
      },
      {
        type: 'bus',
        busKey: '858',
        direction: 0,
        stopName: '樹林後火車站',
        displayName: '858',
        lineClass: 'bus',
        directionText: '往 桃園酒廠／華亞園區',
        avoidText: '非往東昇公園',
        stopHint: '樹林後火車站 → 家樂福公司直達',
        walkKey: 'shulinTransferWalk',
        walkMin: 3,
        rideMin: 10,
        headwayMin: 15
      }
    ]
  },
  {
    id: 'h_o_tra_walk',
    destId: 'home',
    origins: ['行天宮站', '民權西路站'],
    title: '捷運 → 台北車站 → 台鐵 → 步行回家',
    category: 'tra_walk',
    isBackup: true,
    legs: [
      {
        type: 'mrt',
        displayName: '捷運轉乘',
        lineClass: 'mrt-r',
        directionText: '往 台北車站',
        stopHint: '搭捷運至台北車站轉台鐵南下',
        walkMin: 3,
        rideMin: 10,
        headwayMin: 4
      },
      {
        type: 'tra',
        stationId: '1000',
        traDir: 'south',
        displayName: '台鐵區間車',
        lineClass: 'tra',
        directionText: '南下往 樹林／中壢／新竹',
        stopHint: '台北車站 第 3 月台（南下順行／奇數車次）',
        walkMin: 5,
        rideMin: 18,
        headwayMin: 14
      },
      {
        type: 'walk',
        displayName: '步行回家',
        lineClass: 'walk',
        directionText: '樹林後站 → 家樂福公司',
        stopHint: '公車要等太久時直接走回家',
        walkMin: 18,
        rideMin: 0
      }
    ]
  },

  // ============== 回家（從迴龍站） ==============
  {
    id: 'h_hl_985',
    destId: 'home',
    origins: ['迴龍站'],
    title: '985 直達家樂福公司',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '985',
        direction: 0,
        stopName: '捷運迴龍站',
        displayName: '985',
        lineClass: 'bus',
        directionText: '往 捷運龍山寺站',
        avoidText: '非往新莊／大安變電所',
        stopHint: '捷運迴龍站出口站牌 → 家樂福公司下車',
        walkKey: 'huilongTransferWalk',
        walkMin: 3,
        rideMin: 18,
        headwayMin: 20
      }
    ]
  },
  {
    id: 'h_hl_712',
    destId: 'home',
    origins: ['迴龍站'],
    title: '712 → 三東紡織（985 備案）',
    category: 'backup_843',
    isBackup: true,
    legs: [
      {
        type: 'bus',
        busKey: '712',
        direction: 0,
        stopName: '捷運迴龍站',
        displayName: '712',
        lineClass: 'bus',
        directionText: '往 捷運亞東醫院站',
        avoidText: '非往迴龍／俊興俊安街口',
        stopHint: '捷運迴龍站上車 → 三東紡織下車走回家',
        walkKey: 'huilongTransferWalk',
        extraWalkKey: 'sandongToHomeWalk',
        walkMin: 3,
        extraWalkMin: 5,
        rideMin: 22,
        headwayMin: 15
      }
    ]
  },
  {
    id: 'h_hl_o26',
    destId: 'home',
    origins: ['迴龍站'],
    title: '橘26 → 三東紡織／樹林',
    category: 'sandong_backup',
    isBackup: true,
    legs: [
      {
        type: 'bus',
        busKey: '橘26',
        direction: 1,
        stopName: '捷運迴龍站',
        displayName: '橘26',
        lineClass: 'bus',
        directionText: '往 東昇公園',
        avoidText: '非往捷運迴龍站',
        stopHint: '捷運迴龍站上車 → 三東紡織下車走回家',
        walkKey: 'huilongTransferWalk',
        extraWalkKey: 'sandongToHomeWalk',
        walkMin: 3,
        extraWalkMin: 5,
        rideMin: 20,
        headwayMin: 15
      }
    ]
  },

  // ============== 回家（從亞東醫院站） ==============
  {
    id: 'h_yz_843',
    destId: 'home',
    origins: ['亞東醫院站'],
    title: '843 直達家樂福公司',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '843',
        direction: 1,
        stopName: '捷運亞東醫院站',
        displayName: '843',
        lineClass: 'bus',
        directionText: '往 樹林藝文綜合行政大樓',
        avoidText: '非往捷運府中站',
        stopHint: '捷運亞東醫院站往樹林側 · 家樂福公司直達',
        walkKey: 'yadongTransferWalk',
        walkMin: 3,
        rideMin: 17,
        headwayMin: 24
      }
    ]
  },
  {
    id: 'h_yz_712',
    destId: 'home',
    origins: ['亞東醫院站'],
    title: '712 備案（843 來不及）',
    category: 'backup_843',
    isBackup: true,
    backupFor: ['843'],
    legs: [
      {
        type: 'bus',
        busKey: '712',
        direction: 1,
        stopName: '捷運亞東醫院站',
        displayName: '712',
        lineClass: 'bus',
        directionText: '往 迴龍／俊興俊安街口',
        avoidText: '非往捷運亞東醫院站',
        stopHint: '三東紡織／潭底／武林國小下車走回家',
        walkKey: 'yadongTransferWalk',
        extraWalkKey: 'sandongToHomeWalk',
        walkMin: 3,
        extraWalkMin: 5,
        rideMin: 22,
        headwayMin: 15
      }
    ]
  },
  {
    id: 'h_yz_b37',
    destId: 'home',
    origins: ['亞東醫院站'],
    title: '藍37 備案（843 來不及）',
    category: 'backup_843',
    isBackup: true,
    backupFor: ['843'],
    legs: [
      {
        type: 'bus',
        busKey: '藍37',
        direction: 1,
        stopName: '捷運亞東醫院站',
        displayName: '藍37',
        lineClass: 'bus',
        directionText: '往 龍壽里',
        avoidText: '非往萬坪公園／板橋',
        stopHint: '十三公／許厝／大唐江山下車走回家',
        walkKey: 'yadongTransferWalk',
        extraWalkMin: 6,
        walkMin: 3,
        rideMin: 24,
        headwayMin: 18
      }
    ]
  },

  // ============== 回家（從府中站） ==============
  {
    id: 'h_fz_843',
    destId: 'home',
    origins: ['府中站'],
    title: '843 直達家樂福公司（館前西路口）',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '843',
        direction: 1,
        stopName: '館前西路口',
        displayName: '843',
        lineClass: 'bus',
        directionText: '往 樹林藝文綜合行政大樓',
        avoidText: '非往捷運府中站',
        stopHint: '府中站旁「館前西路口」起站上車 · 家樂福公司直達',
        walkMin: 3,
        rideMin: 21,
        headwayMin: 24
      }
    ]
  },
  {
    id: 'h_fz_bl_tra_858',
    destId: 'home',
    origins: ['府中站'],
    title: '板南線 → 板橋 → 台鐵 → 樹林 → 858',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'mrt',
        displayName: '板南線 BL',
        lineClass: 'mrt-bl',
        directionText: '往 南港展覽館（板橋站 1 站）',
        stopHint: '府中站搭 1 站到板橋轉台鐵南下',
        walkMin: 3,
        rideMin: 2,
        headwayMin: 4
      },
      {
        type: 'tra',
        stationId: '1020',
        traDir: 'south',
        displayName: '台鐵區間車',
        lineClass: 'tra',
        directionText: '南下往 樹林／中壢／新竹',
        stopHint: '板橋火車站南下月台（約 7 分到樹林）',
        walkMin: 4,
        rideMin: 7,
        headwayMin: 10
      },
      {
        type: 'bus',
        busKey: '858',
        direction: 0,
        stopName: '樹林後火車站',
        displayName: '858',
        lineClass: 'bus',
        directionText: '往 桃園酒廠／華亞園區',
        avoidText: '非往東昇公園',
        stopHint: '樹林後火車站 → 家樂福公司直達',
        walkKey: 'shulinTransferWalk',
        walkMin: 3,
        rideMin: 10,
        headwayMin: 15
      }
    ]
  },
  {
    id: 'h_fz_bl_712',
    destId: 'home',
    origins: ['府中站'],
    title: '板南線 → 亞東醫院 → 712 備案',
    category: 'backup_843',
    isBackup: true,
    backupFor: ['843'],
    legs: [
      {
        type: 'mrt',
        displayName: '板南線 BL',
        lineClass: 'mrt-bl',
        directionText: '往 亞東醫院／頂埔（1 站）',
        stopHint: '搭 1 站至亞東醫院站轉 712',
        walkMin: 3,
        rideMin: 2,
        headwayMin: 4
      },
      {
        type: 'bus',
        busKey: '712',
        direction: 1,
        stopName: '捷運亞東醫院站',
        displayName: '712',
        lineClass: 'bus',
        directionText: '往 迴龍／俊興俊安街口',
        avoidText: '非往捷運亞東醫院站',
        stopHint: '三東紡織／潭底／武林國小下車走回家',
        walkKey: 'yadongTransferWalk',
        extraWalkKey: 'sandongToHomeWalk',
        walkMin: 3,
        extraWalkMin: 5,
        rideMin: 22,
        headwayMin: 15
      }
    ]
  },

  // ============== 出門（從家樂福公司／文林國小潭興街） ==============
  {
    id: 'out_tpe_843_bl',
    destId: 'tpe',
    origins: ['家樂福公司', '文林國小潭興街'],
    title: '843 → 亞東醫院／府中 → 板南線',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '843',
        direction: 0,
        stopName: '家樂福公司',
        displayName: '843',
        lineClass: 'bus',
        directionText: '往 捷運府中站',
        avoidText: '非往樹林藝文綜合行政大樓',
        stopHint: '家樂福公司往板橋側站牌',
        walkKey: 'homeToBusStopWalk',
        walkMin: 2,
        rideMin: 16,
        headwayMin: 24
      },
      {
        type: 'mrt',
        displayName: '板南線 BL',
        lineClass: 'mrt-bl',
        directionText: '往 南港展覽館',
        stopHint: '亞東醫院／府中站往台北方向月台',
        walkMin: 3,
        rideMin: 16,
        headwayMin: 4
      }
    ]
  },
  {
    id: 'out_tpe_858_tra',
    destId: 'tpe',
    origins: ['家樂福公司', '文林國小潭興街'],
    title: '858 → 樹林後站 → 台鐵北上',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '858',
        direction: 1,
        stopName: '家樂福公司',
        displayName: '858',
        lineClass: 'bus',
        directionText: '往 東昇公園',
        avoidText: '非往桃園酒廠／華亞園區',
        stopHint: '家樂福公司往樹林側站牌（經樹林後站）',
        walkKey: 'homeToBusStopWalk',
        walkMin: 2,
        rideMin: 10,
        headwayMin: 15
      },
      {
        type: 'tra',
        stationId: '1040',
        traDir: 'north',
        displayName: '台鐵區間車',
        lineClass: 'tra',
        directionText: '北上往 台北／基隆／七堵',
        stopHint: '樹林火車站 第 1 月台（北上逆行／偶數車次）',
        walkKey: 'shulinTransferWalk',
        walkMin: 3,
        rideMin: 18,
        headwayMin: 14
      }
    ]
  },
  {
    id: 'out_tpe_wl_ubike_tra',
    destId: 'tpe',
    origins: ['家樂福公司', '文林國小潭興街'],
    title: 'YouBike → 樹林後站 → 台鐵北上',
    category: 'ubike',
    isBackup: false,
    usesUbike: 'wenlin',
    ubikeReturn: 'shulinRear',
    ubikeReturnFallback: 'shulinRearPark',
    legs: [
      {
        type: 'ubike',
        displayName: 'YouBike 2.0',
        lineClass: 'ubike',
        directionText: '文林國小(潭興街) → 樹林後站',
        stopHint: '先確認樹林後站（或停車場）有空位還車',
        walkKey: 'wenlinToHomeWalk',
        walkMin: 4,
        rideMin: 7
      },
      {
        type: 'tra',
        stationId: '1040',
        traDir: 'north',
        displayName: '台鐵區間車',
        lineClass: 'tra',
        directionText: '北上往 台北／基隆／七堵',
        stopHint: '樹林火車站 第 1 月台（北上逆行／偶數車次）',
        walkMin: 3,
        rideMin: 18,
        headwayMin: 14
      }
    ]
  },
  {
    id: 'out_sl_tpe_tra',
    destId: 'tpe',
    origins: ['樹林火車站'],
    title: '台鐵北上直達台北車站',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'tra',
        stationId: '1040',
        traDir: 'north',
        displayName: '台鐵區間車',
        lineClass: 'tra',
        directionText: '北上往 台北／基隆／七堵',
        stopHint: '樹林火車站 第 1 月台（北上逆行／偶數車次）',
        walkMin: 3,
        rideMin: 18,
        headwayMin: 14
      }
    ]
  },
  {
    id: 'out_sl_tpe_b38_bl',
    destId: 'tpe',
    origins: ['樹林火車站'],
    title: '藍38 → 亞東醫院／板橋 → 板南線',
    category: 'backup_843',
    isBackup: true,
    legs: [
      {
        type: 'bus',
        busKey: '藍38',
        direction: 0,
        stopName: '樹林後火車站',
        displayName: '藍38',
        lineClass: 'bus',
        directionText: '往 萬坪公園／板橋',
        avoidText: '非往樹林／文化街二',
        stopHint: '樹林後火車站上車 → 亞東醫院／板橋轉板南線',
        walkKey: 'shulinTransferWalk',
        walkMin: 3,
        rideMin: 18,
        headwayMin: 10
      },
      {
        type: 'mrt',
        displayName: '板南線 BL',
        lineClass: 'mrt-bl',
        directionText: '往 南港展覽館',
        stopHint: '板南線往台北車站月台',
        walkMin: 3,
        rideMin: 16,
        headwayMin: 4
      }
    ]
  },
  {
    id: 'out_yz_tpe_bl',
    destId: 'tpe',
    origins: ['亞東醫院站', '府中站'],
    title: '板南線直達台北車站',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'mrt',
        displayName: '板南線 BL',
        lineClass: 'mrt-bl',
        directionText: '往 南港展覽館（台北車站下）',
        stopHint: '板南線往台北方向月台',
        walkMin: 3,
        rideMin: 16,
        headwayMin: 4
      }
    ]
  },
  {
    id: 'out_yz_tpe_tra',
    destId: 'tpe',
    origins: ['亞東醫院站', '府中站'],
    title: '板南線 → 板橋 → 台鐵北上',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'mrt',
        displayName: '板南線 BL',
        lineClass: 'mrt-bl',
        directionText: '往 南港展覽館（板橋站下）',
        stopHint: '搭至板橋站轉台鐵北上',
        walkMin: 3,
        rideMin: 4,
        headwayMin: 4
      },
      {
        type: 'tra',
        stationId: '1020',
        traDir: 'north',
        displayName: '台鐵北上',
        lineClass: 'tra',
        directionText: '北上往 台北／基隆／七堵',
        stopHint: '板橋火車站北上月台',
        walkMin: 4,
        rideMin: 10,
        headwayMin: 10
      }
    ]
  },
  {
    id: 'out_o_985_line',
    destId: 'xingtian',
    origins: ['家樂福公司', '文林國小潭興街'],
    title: '985 → 迴龍 → 中和新蘆線',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '985',
        direction: 1,
        stopName: '家樂福公司',
        displayName: '985',
        lineClass: 'bus',
        directionText: '往 新莊／大安變電所',
        avoidText: '非往捷運龍山寺站',
        stopHint: '家樂福公司往迴龍側站牌',
        walkKey: 'homeToBusStopWalk',
        walkMin: 2,
        rideMin: 18,
        headwayMin: 20
      },
      {
        type: 'mrt',
        displayName: '中和新蘆線 O',
        lineClass: 'mrt-o',
        directionText: '往 南勢角（經民權西路／行天宮）',
        stopHint: '捷運迴龍站月台進站',
        walkKey: 'huilongTransferWalk',
        walkMin: 3,
        rideMin: 28,
        headwayMin: 6
      }
    ]
  },
  {
    id: 'out_xt_843_bl_o',
    destId: 'xingtian',
    origins: ['家樂福公司', '文林國小潭興街'],
    title: '843 → 亞東醫院 → 忠孝新生轉橘線',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '843',
        direction: 0,
        stopName: '家樂福公司',
        displayName: '843',
        lineClass: 'bus',
        directionText: '往 捷運府中站',
        avoidText: '非往樹林藝文綜合行政大樓',
        stopHint: '家樂福公司往板橋側站牌',
        walkKey: 'homeToBusStopWalk',
        walkMin: 2,
        rideMin: 16,
        headwayMin: 24
      },
      {
        type: 'mrt',
        displayName: '板南 BL → 橘線 O',
        lineClass: 'mrt-bl',
        directionText: '忠孝新生轉往蘆洲／迴龍',
        stopHint: '忠孝新生轉中和新蘆線北上',
        walkMin: 3,
        rideMin: 27,
        headwayMin: 5
      }
    ]
  },
  {
    id: 'out_xt_858_tra_o',
    destId: 'xingtian',
    origins: ['家樂福公司', '文林國小潭興街'],
    title: '858 → 樹林 → 台鐵 → 台北轉橘線',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '858',
        direction: 1,
        stopName: '家樂福公司',
        displayName: '858',
        lineClass: 'bus',
        directionText: '往 東昇公園',
        avoidText: '非往桃園酒廠／華亞園區',
        stopHint: '家樂福公司往樹林側站牌',
        walkKey: 'homeToBusStopWalk',
        walkMin: 2,
        rideMin: 10,
        headwayMin: 15
      },
      {
        type: 'tra',
        stationId: '1040',
        traDir: 'north',
        displayName: '台鐵區間車',
        lineClass: 'tra',
        directionText: '北上往 台北車站',
        stopHint: '樹林火車站 第 1 月台（北上偶數車次）',
        walkKey: 'shulinTransferWalk',
        walkMin: 3,
        rideMin: 18,
        headwayMin: 14
      },
      {
        type: 'mrt',
        displayName: '板南 BL → 橘線 O',
        lineClass: 'mrt-o',
        directionText: '台北車站 → 忠孝新生轉往行天宮',
        stopHint: '台北車站搭板南線至忠孝新生轉橘線',
        walkMin: 4,
        rideMin: 11,
        headwayMin: 4
      }
    ]
  },
  {
    id: 'out_hl_xt_mrt',
    destId: 'xingtian',
    origins: ['迴龍站'],
    title: '中和新蘆線直達行天宮',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'mrt',
        displayName: '中和新蘆線 O',
        lineClass: 'mrt-o',
        directionText: '往 南勢角（行天宮下）',
        stopHint: '捷運迴龍站月台進站',
        walkMin: 2,
        rideMin: 28,
        headwayMin: 6
      }
    ]
  },
  {
    id: 'out_hl_xt_r',
    destId: 'xingtian',
    origins: ['迴龍站'],
    title: '中和新蘆線 → 民權西路轉乘',
    category: 'backup_843',
    isBackup: true,
    legs: [
      {
        type: 'mrt',
        displayName: '中和新蘆線 O',
        lineClass: 'mrt-o',
        directionText: '往 南勢角（行天宮為民權西路後 2 站）',
        stopHint: '不需下車，直達行天宮站',
        walkMin: 3,
        rideMin: 29,
        headwayMin: 6
      }
    ]
  },
  {
    id: 'out_zx_843_bl',
    destId: 'zhongxiao',
    origins: ['家樂福公司', '文林國小潭興街'],
    title: '843 → 亞東醫院 → 板南線忠孝新生',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '843',
        direction: 0,
        stopName: '家樂福公司',
        displayName: '843',
        lineClass: 'bus',
        directionText: '往 捷運府中站',
        avoidText: '非往樹林藝文綜合行政大樓',
        stopHint: '家樂福公司往板橋側站牌',
        walkKey: 'homeToBusStopWalk',
        walkMin: 2,
        rideMin: 16,
        headwayMin: 30
      },
      {
        type: 'mrt',
        displayName: '板南線 BL',
        lineClass: 'mrt-bl',
        directionText: '往 南港展覽館（忠孝新生下）',
        stopHint: '亞東醫院站往台北方向月台',
        walkMin: 3,
        rideMin: 21,
        headwayMin: 4
      }
    ]
  },
  {
    id: 'out_zx_985_o',
    destId: 'zhongxiao',
    origins: ['家樂福公司', '文林國小潭興街'],
    title: '985 → 迴龍 → 橘線直達忠孝新生',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '985',
        direction: 1,
        stopName: '家樂福公司',
        displayName: '985',
        lineClass: 'bus',
        directionText: '往 新莊／大安變電所',
        avoidText: '非往捷運龍山寺站',
        stopHint: '家樂福公司往迴龍側站牌',
        walkKey: 'homeToBusStopWalk',
        walkMin: 2,
        rideMin: 18,
        headwayMin: 20
      },
      {
        type: 'mrt',
        displayName: '中和新蘆線 O',
        lineClass: 'mrt-o',
        directionText: '往 南勢角（忠孝新生下）',
        stopHint: '捷運迴龍站進站，一班直達忠孝新生',
        walkKey: 'huilongTransferWalk',
        walkMin: 3,
        rideMin: 33,
        headwayMin: 6
      }
    ]
  },
  {
    id: 'out_zx_858_tra_bl',
    destId: 'zhongxiao',
    origins: ['家樂福公司', '文林國小潭興街'],
    title: '858 → 樹林 → 台鐵 → 台北轉忠孝新生',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '858',
        direction: 1,
        stopName: '家樂福公司',
        displayName: '858',
        lineClass: 'bus',
        directionText: '往 東昇公園',
        avoidText: '非往桃園酒廠／華亞園區',
        stopHint: '家樂福公司往樹林側站牌',
        walkKey: 'homeToBusStopWalk',
        walkMin: 2,
        rideMin: 10,
        headwayMin: 15
      },
      {
        type: 'tra',
        stationId: '1040',
        traDir: 'north',
        displayName: '台鐵區間車',
        lineClass: 'tra',
        directionText: '北上往 台北車站',
        stopHint: '樹林火車站 第 1 月台（北上偶數車次）',
        walkKey: 'shulinTransferWalk',
        walkMin: 3,
        rideMin: 18,
        headwayMin: 14
      },
      {
        type: 'mrt',
        displayName: '板南線 BL',
        lineClass: 'mrt-bl',
        directionText: '往 南港展覽館（忠孝新生下）',
        stopHint: '台北車站轉板南線 2 站即達',
        walkMin: 4,
        rideMin: 5,
        headwayMin: 4
      }
    ]
  },
  {
    id: 'out_mq_985_o',
    destId: 'minquan',
    origins: ['家樂福公司', '文林國小潭興街'],
    title: '985 → 迴龍 → 民權西路',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '985',
        direction: 1,
        stopName: '家樂福公司',
        displayName: '985',
        lineClass: 'bus',
        directionText: '往 新莊／大安變電所',
        avoidText: '非往捷運龍山寺站',
        stopHint: '家樂福公司往迴龍側站牌',
        walkKey: 'homeToBusStopWalk',
        walkMin: 2,
        rideMin: 18,
        headwayMin: 20
      },
      {
        type: 'mrt',
        displayName: '中和新蘆線 O',
        lineClass: 'mrt-o',
        directionText: '往 南勢角（民權西路下）',
        stopHint: '捷運迴龍站月台進站',
        walkKey: 'huilongTransferWalk',
        walkMin: 3,
        rideMin: 25,
        headwayMin: 6
      }
    ]
  },
  {
    id: 'out_mq_858_tra_r',
    destId: 'minquan',
    origins: ['家樂福公司', '文林國小潭興街'],
    title: '858 → 樹林 → 台鐵 → 台北轉紅線',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '858',
        direction: 1,
        stopName: '家樂福公司',
        displayName: '858',
        lineClass: 'bus',
        directionText: '往 東昇公園',
        avoidText: '非往桃園酒廠／華亞園區',
        stopHint: '家樂福公司往樹林側站牌',
        walkKey: 'homeToBusStopWalk',
        walkMin: 2,
        rideMin: 10,
        headwayMin: 15
      },
      {
        type: 'tra',
        stationId: '1040',
        traDir: 'north',
        displayName: '台鐵區間車',
        lineClass: 'tra',
        directionText: '北上往 台北車站',
        stopHint: '樹林火車站 第 1 月台（北上偶數車次）',
        walkKey: 'shulinTransferWalk',
        walkMin: 3,
        rideMin: 18,
        headwayMin: 14
      },
      {
        type: 'mrt',
        displayName: '淡水信義線 R',
        lineClass: 'mrt-r',
        directionText: '往 淡水／北投（民權西路下）',
        stopHint: '台北車站轉紅線 3 站即達',
        walkMin: 4,
        rideMin: 6,
        headwayMin: 4
      }
    ]
  },
  {
    id: 'out_mq_843_bl_r',
    destId: 'minquan',
    origins: ['家樂福公司', '文林國小潭興街'],
    title: '843 → 亞東醫院 → 板南轉紅線',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '843',
        direction: 0,
        stopName: '家樂福公司',
        displayName: '843',
        lineClass: 'bus',
        directionText: '往 捷運府中站',
        avoidText: '非往樹林藝文綜合行政大樓',
        stopHint: '家樂福公司往板橋側站牌',
        walkKey: 'homeToBusStopWalk',
        walkMin: 2,
        rideMin: 16,
        headwayMin: 30
      },
      {
        type: 'mrt',
        displayName: '板南 BL → 紅線 R',
        lineClass: 'mrt-bl',
        directionText: '台北車站轉淡水信義線往民權西路',
        stopHint: '亞東醫院搭板南線至台北車站轉紅線',
        walkMin: 4,
        rideMin: 22,
        headwayMin: 4
      }
    ]
  },
  {
    id: 'out_hl_mq_mrt',
    destId: 'minquan',
    origins: ['迴龍站'],
    title: '中和新蘆線直達民權西路',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'mrt',
        displayName: '中和新蘆線 O',
        lineClass: 'mrt-o',
        directionText: '往 南勢角（民權西路下）',
        stopHint: '捷運迴龍站月台進站',
        walkMin: 2,
        rideMin: 25,
        headwayMin: 6
      }
    ]
  },
  {
    id: 'out_yd_843',
    destId: 'yadong',
    origins: ['家樂福公司', '文林國小潭興街'],
    title: '843 直達亞東醫院',
    category: 'primary',
    isBackup: false,
    legs: [
      {
        type: 'bus',
        busKey: '843',
        direction: 0,
        stopName: '家樂福公司',
        displayName: '843',
        lineClass: 'bus',
        directionText: '往 捷運府中站（經亞東醫院）',
        avoidText: '非往樹林藝文綜合行政大樓',
        stopHint: '家樂福公司往板橋側站牌',
        walkKey: 'homeToBusStopWalk',
        walkMin: 2,
        rideMin: 16,
        headwayMin: 30
      }
    ]
  },
  {
    id: 'out_yd_712',
    destId: 'yadong',
    origins: ['家樂福公司', '文林國小潭興街'],
    title: '712 備案往亞東醫院',
    category: 'backup_843',
    isBackup: true,
    backupFor: ['843'],
    legs: [
      {
        type: 'bus',
        busKey: '712',
        direction: 0,
        stopName: '三東紡織',
        displayName: '712',
        lineClass: 'bus',
        directionText: '往 捷運亞東醫院站',
        avoidText: '非往迴龍',
        stopHint: '步行至三東紡織站牌上車',
        walkKey: 'sandongToHomeWalk',
        walkMin: 5,
        rideMin: 22,
        headwayMin: 15
      }
    ]
  },
  {
    id: 'out_yd_b37',
    destId: 'yadong',
    origins: ['家樂福公司', '文林國小潭興街'],
    title: '藍37 備案往亞東醫院',
    category: 'backup_843',
    isBackup: true,
    backupFor: ['843'],
    legs: [
      {
        type: 'bus',
        busKey: '藍37',
        direction: 0,
        stopName: '大唐江山',
        displayName: '藍37',
        lineClass: 'bus',
        directionText: '往 萬坪公園／板橋（經亞東醫院）',
        avoidText: '非往龍壽里',
        stopHint: '步行至大唐江山／十三公上車',
        walkMin: 6,
        rideMin: 24,
        headwayMin: 18
      }
    ]
  }
];
