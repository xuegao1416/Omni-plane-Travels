/**
 * 宽容解析：游戏内 AI（尤其是小模型）写地图指令、补地点时经常把字段写歪——
 *   分钟写成「约15分钟」「一刻钟」「半个时辰」「1h30m」；
 *   方位写成 45 / "NE" / "左上" / "北偏东30度" / {dx,dy} / "↗"；
 *   kind 写成「客栈」「Inn」；parentId 写成父地点的名字；scope 写成「局部」；
 *   name 写成数字或 { name } 对象……
 * 这里统一把它们拉回规范值，绝不抛错；认不出来就返回 undefined / 安全兜底。
 */
import { guessLocationKind } from './config';
import { normalizePlaceText } from './resolve';
import {
  LOCATION_KIND_LABELS, MAP_LOCATION_KINDS, MAP_ROUTE_KINDS, ROUTE_KIND_LABELS,
  type MapLocation, type MapLocationKind, type MapRoute, type MapRouteKind,
} from './types';

type Rec = Record<string, unknown>;

function isRec(value: unknown): value is Rec {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** 全角数字 / 字母 / 符号转半角。 */
function halfWidth(text: string): string {
  return text.replace(/[\uff01-\uff5e]/g, char => String.fromCharCode(char.charCodeAt(0) - 0xfee0)).replace(/\u3000/g, ' ');
}

/** 任意值 → 文本：字符串去空白，数字转字符串，{name}/{text}/{value} 取内层，数组取第一个能用的。 */
export function coerceText(value: unknown, max = 60): string {
  if (typeof value === 'string') return value.trim().slice(0, max);
  if (typeof value === 'number' && Number.isFinite(value)) return String(value).slice(0, max);
  if (Array.isArray(value)) {
    for (const item of value) {
      const text = coerceText(item, max);
      if (text) return text;
    }
    return '';
  }
  if (isRec(value)) {
    for (const key of ['name', 'text', 'value', 'label', 'title', 'id']) {
      const text = coerceText(value[key], max);
      if (text) return text;
    }
  }
  return '';
}

// ── 数字（含中文数字） ─────────────────────────────────────────────────

const CN_DIGITS: Record<string, number> = { 零: 0, 〇: 0, 一: 1, 壹: 1, 二: 2, 贰: 2, 两: 2, 俩: 2, 三: 3, 叁: 3, 四: 4, 肆: 4, 五: 5, 伍: 5, 六: 6, 陆: 6, 七: 7, 柒: 7, 八: 8, 捌: 8, 九: 9, 玖: 9 };
const CN_UNITS: Record<string, number> = { 十: 10, 拾: 10, 百: 100, 佰: 100, 千: 1000, 仟: 1000 };
const CN_NUMBER = '[零〇一壹二贰两俩三叁四肆五伍六陆七柒八捌九玖十拾百佰千仟半]+';

/** 「十五」「二十」「一百二十」「两」「半」→ 数字；认不出返回 undefined。 */
export function parseChineseNumber(text: string): number | undefined {
  if (!text) return undefined;
  if (text === '半') return 0.5;
  let total = 0;
  let digit = -1;
  let seen = false;
  for (const char of text) {
    if (char in CN_DIGITS) { digit = CN_DIGITS[char]!; seen = true; continue; }
    if (char in CN_UNITS) {
      total += (digit < 0 ? 1 : digit) * CN_UNITS[char]!;
      digit = -1;
      seen = true;
      continue;
    }
    if (char === '半') { total += (digit < 0 ? 0 : digit) + 0.5; digit = -1; seen = true; continue; }
    return undefined;
  }
  if (!seen) return undefined;
  if (digit >= 0) total += digit;
  return total;
}

/** 文本里的一个数：阿拉伯数字优先，其次中文数字。 */
function numberIn(token: string): number | undefined {
  const arabic = token.match(/\d+(?:\.\d+)?/);
  if (arabic) return Number(arabic[0]);
  return parseChineseNumber(token);
}

// ── 时长 ──────────────────────────────────────────────────────────────

const NUM = `(?:\\d+(?:\\.\\d+)?|${CN_NUMBER})`;
const TIME_UNITS: Array<[RegExp, (n: number) => number]> = [
  [new RegExp(`(${NUM})\\s*(?:个)?(?:半)?\\s*(?:天|日|昼夜|days?|d)(?![a-z])`, 'gi'), n => n * 1440],
  [new RegExp(`(${NUM})\\s*(?:个)?\\s*时辰`, 'g'), n => n * 120],
  [new RegExp(`(${NUM})\\s*(?:个)?\\s*(?:小时|钟头|鐘頭|hours?|hrs?|h)(?![a-z])`, 'gi'), n => n * 60],
  [new RegExp(`(${NUM})\\s*(?:刻钟|刻)`, 'g'), n => n * 15],
  [new RegExp(`(${NUM})\\s*(?:分钟|分鐘|分|minutes?|mins?|m)(?![a-z])`, 'gi'), n => n],
  [new RegExp(`(${NUM})\\s*(?:炷香|柱香)`, 'g'), n => n * 30],
  [new RegExp(`(${NUM})\\s*(?:盏茶|杯茶)(?:的?功夫|工夫)?`, 'g'), n => n * 12],
  [new RegExp(`(${NUM})\\s*(?:顿饭|餐饭)(?:的?功夫|工夫)?`, 'g'), n => n * 30],
  // 距离 → 步行时长：一里≈500 米≈7 分钟；一公里≈12 分钟；百米≈1.3 分钟；一百步≈1 分钟。
  [new RegExp(`(${NUM})\\s*(?:公里|千米|km)(?![a-z])`, 'gi'), n => n * 12],
  [new RegExp(`(${NUM})\\s*(?:里)(?!面|头|边|外|内)`, 'g'), n => n * 7],
  [new RegExp(`(${NUM})\\s*(?:米|公尺)(?![a-z])`, 'gi'), n => n / 80],
  [new RegExp(`(${NUM})\\s*(?:步)`, 'g'), n => Math.max(1, n / 100)],
];
const VAGUE_TIMES: Array<[RegExp, number]> = [
  [/半(?:个)?时辰/, 60], [/半(?:个)?(?:小时|钟头)|half\s*an?\s*hour/i, 30], [/一个半(?:小时|钟头)/, 90],
  [/隔壁|紧邻|旁边|对面|门口|楼下|楼上|next\s*door|adjacent/i, 3],
  [/附近|不远|很近|片刻|须臾|一会|转角|拐角|nearby|close|near/i, 8],
  [/稍远|有段路|一段路/, 20],
  [/很远|远处|郊外|遥远|far/i, 40],
];

/**
 * 任意值 → 分钟（1~1440）。认得：15、"15"、"约15分钟"、"一刻钟"、"半个时辰"、"1h30m"、"1小时30分"、
 * "三里路"、"2km"、{ minutes: 15 }。vague=false 时不认「附近」「很远」这类模糊词（只认带数字或单位的）。
 */
export function coerceMinutes(value: unknown, options: { vague?: boolean } = {}): number | undefined {
  const vague = options.vague ?? true;
  const finish = (n: number | undefined) => (n !== undefined && Number.isFinite(n) && n > 0 ? Math.round(Math.min(1440, Math.max(1, n))) : undefined);
  if (typeof value === 'number') return finish(value);
  if (isRec(value)) {
    for (const key of ['minutes', 'minute', 'mins', 'value', 'time', 'duration', 'distance']) {
      if (key in value) {
        const result = coerceMinutes(value[key], options);
        if (result !== undefined) return result;
      }
    }
    return undefined;
  }
  if (Array.isArray(value)) return coerceMinutes(value[0], options);
  if (typeof value !== 'string') return undefined;
  const text = halfWidth(value).trim().toLowerCase();
  if (!text) return undefined;
  if (/^\d+(?:\.\d+)?$/.test(text)) return finish(Number(text));
  // 「一个半小时」「两个半时辰」：先把「N个半」换成 N.5。
  const normalized = text.replace(new RegExp(`(${NUM})\\s*个半`, 'g'), (_, n: string) => `${(numberIn(n) ?? 0) + 0.5}个`);
  let total = 0;
  let matched = false;
  for (const [pattern, toMinutes] of TIME_UNITS) {
    pattern.lastIndex = 0;
    for (const match of normalized.matchAll(pattern)) {
      const n = numberIn(match[1] ?? '');
      if (n === undefined) continue;
      total += toMinutes(n);
      matched = true;
    }
  }
  if (matched) return finish(total);
  if (/^(?:一)?刻钟?$/.test(text)) return 15;
  if (/^(?:一)?(?:炷|柱)香/.test(text)) return 30;
  if (/^(?:一)?(?:盏|杯)茶/.test(text)) return 12;
  if (!vague) {
    // 只有「半个时辰」「半小时」这类本身是确数的写法仍然认。
    const exact = VAGUE_TIMES.slice(0, 3).find(([pattern]) => pattern.test(text));
    return exact ? exact[1] : undefined;
  }
  const word = VAGUE_TIMES.find(([pattern]) => pattern.test(text));
  if (word) return word[1];
  const loose = text.match(/\d+(?:\.\d+)?/);
  return loose ? finish(Number(loose[0])) : undefined;
}

// ── 方位 ──────────────────────────────────────────────────────────────

type Vec = [number, number];
const BEARING: Record<string, number> = { 北: 0, 东: 90, 南: 180, 西: 270 };
const UNIT: Record<string, Vec> = { 北: [0, -1], 东: [1, 0], 南: [0, 1], 西: [-1, 0] };

function bearingToAngle(bearing: number): number {
  return ((bearing - 90) * Math.PI) / 180;
}

function angleOfVec([x, y]: Vec): number | undefined {
  if (Math.hypot(x, y) < 1e-6) return undefined;
  return Math.atan2(y, x);
}

const ARROWS: Record<string, number> = { '↑': 0, '⬆': 0, '↗': 45, '⬈': 45, '→': 90, '➡': 90, '↘': 135, '⬊': 135, '↓': 180, '⬇': 180, '↙': 225, '⬋': 225, '←': 270, '⬅': 270, '↖': 315, '⬉': 315 };
/** 不表示方位的「上 / 下 / 前 / 后」组合，先剔除再判断。 */
const NOT_DIRECTION = /上游|下游|楼上|楼下|山上|山下|路上|路边|以上|以下|上面的|地下|天上|水下|上下|左右|前后|东西南北|四面|八方|到处/g;
const CENTER_WORDS = /^(?:正?中(?:心|央|间)?|居中|center|centre|middle|central|核心|城中心|市中心)$/i;

/** 方位文本是否表示「正中 / 中心」。 */
export function isCentralDirection(value: unknown): boolean {
  const text = typeof value === 'string' ? halfWidth(value).trim() : '';
  return Boolean(text) && CENTER_WORDS.test(text.replace(/[的边侧处方面部位置]/g, ''));
}

function englishVector(text: string): Vec | undefined {
  const cleaned = text.replace(/[-_]/g, ' ').replace(/(north|south)\s*(east|west)/g, '$1$2');
  const compact = cleaned.replace(/\s+/g, '');
  if (/^[nsew]{1,3}$/.test(compact)) {
    const vec: Vec = [0, 0];
    for (const char of compact) {
      const unit = UNIT[{ n: '北', s: '南', e: '东', w: '西' }[char as 'n' | 's' | 'e' | 'w']]!;
      vec[0] += unit[0]; vec[1] += unit[1];
    }
    return vec;
  }
  const vec: Vec = [0, 0];
  let hit = false;
  const add = (unit: Vec, weight = 1) => { vec[0] += unit[0] * weight; vec[1] += unit[1] * weight; hit = true; };
  const words: Array<[RegExp, string]> = [
    [/\bnorth(?:ern|ward|wards)?\b|\bnorth(?=east|west)/g, '北'], [/\bsouth(?:ern|ward|wards)?\b|\bsouth(?=east|west)/g, '南'],
    [/(?:\b|north|south)east(?:ern|ward|wards)?\b/g, '东'], [/(?:\b|north|south)west(?:ern|ward|wards)?\b/g, '西'],
    [/\b(?:up|upper|top|above)\b/g, '北'], [/\b(?:down|lower|bottom|below)\b/g, '南'],
    [/\b(?:right)\b/g, '东'], [/\b(?:left)\b/g, '西'],
  ];
  for (const [pattern, dir] of words) {
    const count = [...cleaned.matchAll(pattern)].length;
    if (count) add(UNIT[dir]!, count);
  }
  for (const [token, dir] of [['ne', ['北', '东']], ['nw', ['北', '西']], ['se', ['南', '东']], ['sw', ['南', '西']], ['n', ['北']], ['s', ['南']], ['e', ['东']], ['w', ['西']]] as const) {
    if (new RegExp(`(?:^|[^a-z])${token}(?:$|[^a-z])`).test(cleaned)) for (const d of dir) add(UNIT[d]!);
  }
  return hit ? vec : undefined;
}

function chineseVector(text: string): Vec | undefined {
  // 「北偏东30度」「东偏南 15°」：以第一个方位为基准，向第二个方位偏转若干度。
  const offset = text.match(/(?<![东南西北])([东南西北])\s*偏\s*([东南西北])\s*(\d+(?:\.\d+)?|[一二三四五六七八九十]+)?\s*(?:°|度)?/);
  if (offset) {
    const base = BEARING[offset[1]!]!;
    const toward = BEARING[offset[2]!]!;
    let diff = ((toward - base + 540) % 360) - 180;
    if (Math.abs(diff) === 180) diff = 0;
    const degrees = offset[3] ? numberIn(offset[3]) ?? 22.5 : 22.5;
    const bearing = base + Math.sign(diff) * Math.min(90, degrees);
    const angle = bearingToAngle(bearing);
    return [Math.cos(angle), Math.sin(angle)];
  }
  const mapped = text
    .replace(NOT_DIRECTION, ' ')
    .replace(/村头/g, '西').replace(/村尾/g, '东')
    .replace(/左/g, '西').replace(/右/g, '东')
    .replace(/上(?=方|边|面|侧|首|部|角)|^上$|(?<=[东西])上|上(?=[东西])/g, '北')
    .replace(/下(?=方|边|面|侧|首|部|角)|^下$|(?<=[东西])下|下(?=[东西])/g, '南');
  const chars = [...mapped].filter(char => char in UNIT);
  if (!chars.length) return undefined;
  const vec: Vec = [0, 0];
  // 「东北偏东」：前两个字是主方位，「偏X」只算半个权重。
  const bias = mapped.match(/偏\s*([东南西北])/);
  for (const char of chars) { vec[0] += UNIT[char]![0]; vec[1] += UNIT[char]![1]; }
  if (bias) {
    const unit = UNIT[bias[1]!]!;
    vec[0] -= unit[0] * 0.5; vec[1] -= unit[1] * 0.5; // 上面已按整字算过一次，这里扣回一半
  }
  return vec;
}

/**
 * 把方位解析为弧度（0 = 东，-π/2 = 北，π/2 = 南，π = 西；与地图坐标一致：y 向南）。
 * 认得：中文八方位 / 「北偏东30度」/「左上」「右下」/ 村头村尾 / 英文 n、ne、north-east、upper left /
 * 箭头 ↗ / 钟点「3点钟方向」/ 度数「45°」「45度」（按罗盘方位角：0 = 北，顺时针）/
 * 纯数字（同罗盘方位角）/ { dx, dy } 或 [dx, dy]（地图坐标，y 向南）/ { angle | bearing | direction }。
 */
export function parseDirectionAngle(value: unknown): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value === 'number') return Number.isFinite(value) ? bearingToAngle(value) : undefined;
  if (Array.isArray(value)) {
    if (value.length >= 2 && typeof value[0] === 'number' && typeof value[1] === 'number') return angleOfVec([value[0], value[1]]);
    for (const item of value) {
      const angle = parseDirectionAngle(item);
      if (angle !== undefined) return angle;
    }
    return undefined;
  }
  if (isRec(value)) {
    const dx = Number(value.dx ?? value.x);
    const dy = Number(value.dy ?? value.y);
    if (Number.isFinite(dx) && Number.isFinite(dy) && ('dx' in value || 'x' in value)) return angleOfVec([dx, dy]);
    for (const key of ['bearing', 'angle', 'direction', 'dir', 'value', 'text']) {
      if (key in value) {
        const angle = parseDirectionAngle(value[key]);
        if (angle !== undefined) return angle;
      }
    }
    return undefined;
  }
  if (typeof value !== 'string') return undefined;
  const text = halfWidth(value).trim().toLowerCase();
  if (!text) return undefined;
  for (const [arrow, bearing] of Object.entries(ARROWS)) if (text.includes(arrow)) return bearingToAngle(bearing);
  const clock = text.match(/(\d{1,2}|[一二三四五六七八九十]{1,3})\s*(?:点钟?|o'?\s*clock)/);
  if (clock) {
    const hour = numberIn(clock[1]!);
    if (hour !== undefined && hour >= 0 && hour <= 12) return bearingToAngle((hour % 12) * 30);
  }
  const hasCompass = /[东南西北]/.test(text) || /\b(?:north|south|east|west)/.test(text);
  if (!hasCompass) {
    const degrees = text.match(/^(-?\d+(?:\.\d+)?)\s*(?:°|度|deg(?:rees?)?)?$/);
    if (degrees) return bearingToAngle(Number(degrees[1]));
  }
  const vec = chineseVector(text) ?? englishVector(text);
  return vec ? angleOfVec(vec) : undefined;
}

const EIGHT_WINDS = ['东', '东南', '南', '西南', '西', '西北', '北', '东北'];

/** 弧度 → 最近的八方位中文名。 */
export function directionLabel(angle: number): string {
  const index = Math.round(((angle % (Math.PI * 2)) + Math.PI * 2) / (Math.PI / 4)) % 8;
  return EIGHT_WINDS[index]!;
}

/** 任意方位值 → 可存进 relativeDirection 的短文本（认不出返回 ''）。 */
export function coerceDirectionText(value: unknown): string {
  if (typeof value === 'string') {
    const trimmed = halfWidth(value).trim();
    if (!trimmed) return '';
    if (/[东南西北]|村头|村尾/.test(trimmed)) return trimmed.slice(0, 24);
    const angle = parseDirectionAngle(trimmed);
    if (angle !== undefined) return directionLabel(angle);
    if (isCentralDirection(trimmed)) return '中心';
    return trimmed.slice(0, 24);
  }
  if (value === undefined || value === null) return '';
  const angle = parseDirectionAngle(value);
  return angle === undefined ? '' : directionLabel(angle);
}

// ── 类型 / 范围 / 路线 ────────────────────────────────────────────────

const KIND_LABEL_LOOKUP = new Map<string, MapLocationKind>(
  (Object.entries(LOCATION_KIND_LABELS) as Array<[MapLocationKind, string]>).flatMap(([kind, label]) => [[label, kind], ...label.split(/[·\s]/).filter(Boolean).map(part => [part, kind] as [string, MapLocationKind])]),
);
const KIND_SYNONYMS: Array<[RegExp, MapLocationKind]> = [
  [/^(?:capital|royal ?city|metropolis)$/, 'capital'],
  [/^(?:city|urban|downtown)$/, 'city'],
  [/^(?:town|district|street|quarter|block|neighbou?rhood|ward|alley|lane|avenue|plaza district)$/, 'town'],
  [/^(?:village|hamlet|settlement|farm)$/, 'village'],
  [/^(?:fort|fortress|castle|keep|citadel|barracks?|garrison|gate|tower|base|police)$/, 'fortress'],
  [/^(?:port|harbou?r|dock|docks|pier|wharf|ferry|marina|airport|spaceport|shipyard|boat|ship|vessel)$/, 'port'],
  [/^(?:temple|shrine|church|monastery|cathedral|chapel|abbey|mosque|altar)$/, 'temple'],
  [/^(?:academy|school|college|university|library|lab|laboratory|institute|campus)$/, 'academy'],
  [/^(?:market|shop|store|inn|tavern|bar|pub|bazaar|mall|restaurant|cafe|teahouse|guild|bank|hotel|hospital|clinic|pharmacy|infirmary|medbay|medical(?: bay)?)$/, 'market'],
  [/^(?:station|outpost|checkpoint|stop|relay|depot|post)$/, 'station'],
  [/^(?:ruin|ruins|tomb|crypt|wreck|wreckage)$/, 'ruin'],
  [/^(?:cave|cavern|dungeon|mine|tunnel|grotto|sewer)$/, 'cave'],
  [/^(?:landmark|monument|statue|square|plaza|park|bridge|tower landmark|viewpoint|garden|lake|mountain|peak)$/, 'landmark'],
  [/^(?:camp|campsite|tent|bivouac|hideout)$/, 'camp'],
  [/^(?:wild|wilderness|forest|woods|field|swamp|jungle|desert|secret realm)$/, 'wild'],
  [/^(?:home|house|residence|apartment|manor|mansion|dorm|dormitory|room|cottage|estate)$/, 'home'],
];
/** 局部小地点常见名：AI 不写 kind 时比通用规则更贴切（客栈不该被当成城镇）。 */
const LOCAL_NAME_KINDS: Array<[RegExp, MapLocationKind]> = [
  [/(客栈|酒楼|酒肆|酒馆|酒家|茶馆|茶楼|茶肆|茶摊|饭馆|食肆|面馆|铺|店|商行|当铺|钱庄|牙行|摊|食堂|便利店|超市|咖啡|餐厅|酒吧|商场)/, 'market'],
  [/(镖局|衙门|府衙|县衙|官署|军营|兵营|校场|岗哨|城门|关卡|警局|派出所|哨所)/, 'fortress'],
  [/(医馆|药铺|药房|医院|诊所|医疗|医务)/, 'market'],
  [/(书院|学堂|私塾|武馆|道场|图书馆|教室|实验室)/, 'academy'],
  [/(渡口|码头|渡|港|船坞|船厂|船|舟|舫|泊)/, 'port'],
  [/(广场|牌坊|钟楼|鼓楼|古井|老槐|石桥|桥|亭|碑|塔|公园|花园|园)/, 'landmark'],
  [/(宅|府邸|家|院子|小院|公寓|宿舍|住处|居所|卧房)/, 'home'],
  [/(后山|林子|树林|竹林|密林|荒地|野地|乱葬岗)/, 'wild'],
];

/** 局部小地点的类型猜测：先看局部常见名，再落到通用规则。 */
export function guessLocalKind(name: string, description = ''): MapLocationKind {
  for (const [pattern, kind] of LOCAL_NAME_KINDS) if (pattern.test(name)) return kind;
  return guessLocationKind(name, description);
}

/** 任意值 → 合法地点类型：标准 id（大小写不敏感）/ 中文类型名 / 英文同义词 / 按地名猜。 */
export function coerceLocationKind(value: unknown, name = '', description = '', options: { local?: boolean } = {}): MapLocationKind {
  const raw = coerceText(value, 24);
  if (raw) {
    const lower = halfWidth(raw).toLowerCase().trim();
    if ((MAP_LOCATION_KINDS as readonly string[]).includes(lower)) return lower as MapLocationKind;
    const label = KIND_LABEL_LOOKUP.get(raw);
    if (label) return label;
    const normalized = lower.replace(/[_-]+/g, ' ').replace(/s$/, '').trim();
    for (const [pattern, kind] of KIND_SYNONYMS) if (pattern.test(normalized) || pattern.test(lower)) return kind;
    // 「客栈」「城门」之类写在 kind 里：当作地名猜一次。
    const fromKindText = [...LOCAL_NAME_KINDS].find(([pattern]) => pattern.test(raw));
    if (fromKindText) return fromKindText[1];
  }
  return options.local ? guessLocalKind(name, description) : guessLocationKind(name, description);
}

/** 任意值 → 'local' | 'world' | undefined。 */
export function coerceScope(value: unknown): 'local' | 'world' | undefined {
  if (value === true) return 'local';
  const text = coerceText(value, 24).toLowerCase();
  if (!text) return undefined;
  if (/world|macro|global|outer|region|大地图|大舆图|世界|天下|全图|远方|外地/.test(text)) return 'world';
  if (/local|inner|inside|sub|micro|child|nested|内|局部|小地图|子地点|周边|附近|城中|镇上|村里/.test(text)) return 'local';
  return undefined;
}

const ROUTE_LABEL_LOOKUP = new Map<string, MapRouteKind>((Object.entries(ROUTE_KIND_LABELS) as Array<[MapRouteKind, string]>).map(([kind, label]) => [label, kind]));
const ROUTE_SYNONYMS: Array<[RegExp, MapRouteKind]> = [
  [/密道|暗道|地道|秘道|暗门|密门|隧道|secret|hidden|tunnel/i, 'secret'],
  [/铁路|地铁|轨道|轻轨|电车|rail|train|metro|subway|tram/i, 'rail'],
  [/高速|公路|快速路|highway|freeway|motorway/i, 'highway'],
  [/航空|飞行|空中|air|flight|fly/i, 'air'],
  [/跃迁|传送|虫洞|warp|teleport|portal|jump/i, 'warp'],
  [/航线|海路|海上|sea|ocean|voyage/i, 'sea'],
  [/水路|河|江|船|渡|运河|river|boat|ferry|canal|water/i, 'river'],
  [/山道|山路|栈道|mountain|pass|cliff/i, 'mountain'],
  [/小径|小路|小道|步道|巷|田埂|山径|trail|path|footpath|alley|lane/i, 'trail'],
  [/官道|大路|大道|道路|马路|街|road|street|avenue|way/i, 'road'],
];

/** 任意值 → 合法路线类型；认不出返回 undefined。 */
export function coerceRouteKind(value: unknown): MapRouteKind | undefined {
  const raw = coerceText(value, 24);
  if (!raw) return undefined;
  const lower = raw.toLowerCase();
  if ((MAP_ROUTE_KINDS as readonly string[]).includes(lower)) return lower as MapRouteKind;
  const label = ROUTE_LABEL_LOOKUP.get(raw);
  if (label) return label;
  return ROUTE_SYNONYMS.find(([pattern]) => pattern.test(raw))?.[1];
}

// ── 地点 / 路线整体清洗 ───────────────────────────────────────────────

function finite(value: unknown): number | undefined {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
}

/**
 * 读地点列表时统一清洗（存档里 AI 写进来的 extraLocations、旧版本数据、手改配置都会经过这里）：
 * - kind 不合法时按类型名 / 同义词 / 地名纠正；name、id 写成数字时转文本；坐标不是数时补上；
 * - relativeMinutes 写成「约15分钟」、relativeDirection 写成数字或对象时纠正；
 * - parentId 写成父地点名字 / 别名时对到 id；指向自己、找不到、成环时去掉（地点回到大舆图，绝不凭空消失）；
 * - 多级嵌套（渡口 → 渡口乌篷船）压平到最顶层的大地点，保证局部小图是两级结构。
 * 未改动的地点原样返回（保持引用），只有需要修的才复制。
 */
export function sanitizeLocations(input: readonly MapLocation[]): MapLocation[] {
  const out: MapLocation[] = [];
  const seen = new Set<string>();
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const loose = raw as unknown as Rec;
    const id = coerceText(loose.id, 64);
    const name = coerceText(loose.name, 40);
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    let fixed: Rec | null = null;
    const patch = (key: string, value: unknown) => {
      if (!fixed) fixed = { ...loose };
      if (value === undefined) delete fixed[key]; else fixed[key] = value;
    };
    if (loose.id !== id) patch('id', id);
    if (loose.name !== name) patch('name', name);
    if (!(MAP_LOCATION_KINDS as readonly string[]).includes(loose.kind as string)) {
      patch('kind', coerceLocationKind(loose.kind, name, coerceText(loose.description, 240), { local: Boolean(loose.parentId) }));
    }
    const x = finite(loose.x);
    const y = finite(loose.y);
    if (x === undefined || x !== loose.x) patch('x', x ?? Number.NaN);
    if (y === undefined || y !== loose.y) patch('y', y ?? Number.NaN);
    if (loose.parentId !== undefined) {
      const parentId = coerceText(loose.parentId, 64);
      if (parentId !== loose.parentId) patch('parentId', parentId || undefined);
    }
    if (loose.relativeMinutes !== undefined && typeof loose.relativeMinutes !== 'number') patch('relativeMinutes', coerceMinutes(loose.relativeMinutes));
    else if (typeof loose.relativeMinutes === 'number' && !(loose.relativeMinutes > 0 && Number.isFinite(loose.relativeMinutes))) patch('relativeMinutes', undefined);
    if (loose.relativeDirection !== undefined) {
      const dir = coerceDirectionText(loose.relativeDirection);
      if (dir !== loose.relativeDirection) patch('relativeDirection', dir || undefined);
    }
    if (loose.description !== undefined && typeof loose.description !== 'string') patch('description', coerceText(loose.description, 800) || undefined);
    if (loose.aliases !== undefined && !(Array.isArray(loose.aliases) && loose.aliases.every(item => typeof item === 'string'))) {
      const aliases = (Array.isArray(loose.aliases) ? loose.aliases : [loose.aliases]).map(item => coerceText(item, 40)).filter(Boolean);
      patch('aliases', aliases.length ? aliases : undefined);
    }
    out.push((fixed ?? raw) as MapLocation);
  }

  // parentId：id → 名字 / 别名；找不到或指向自己就去掉。
  const byId = new Map(out.map(location => [location.id, location] as const));
  const byName = new Map<string, MapLocation>();
  for (const location of out) {
    for (const label of [location.name, ...(location.aliases ?? [])]) {
      const key = normalizePlaceText(label);
      const prior = key ? byName.get(key) : undefined;
      // 同名时优先大地点（没有 parentId 的）。
      if (key && (!prior || (prior.parentId && !location.parentId))) byName.set(key, location);
    }
  }
  const replace = (index: number, next: MapLocation) => { out[index] = next; byId.set(next.id, next); };
  out.forEach((location, index) => {
    if (!location.parentId) return;
    const parent = byId.get(location.parentId) ?? byName.get(normalizePlaceText(location.parentId));
    if (!parent || parent.id === location.id) {
      const { parentId: _drop, ...rest } = location;
      replace(index, rest);
    } else if (parent.id !== location.parentId) {
      replace(index, { ...location, parentId: parent.id });
    }
  });

  // 压平到顶层大地点；成环的去掉 parentId。
  out.forEach((location, index) => {
    if (!location.parentId) return;
    const chain = new Set<string>([location.id]);
    let cursor: MapLocation | undefined = byId.get(location.parentId);
    let root: MapLocation | undefined;
    while (cursor) {
      if (chain.has(cursor.id)) { root = undefined; break; }
      chain.add(cursor.id);
      if (!cursor.parentId) { root = cursor; break; }
      cursor = byId.get(cursor.parentId);
    }
    if (!root) {
      const { parentId: _drop, ...rest } = location;
      replace(index, rest);
      return;
    }
    if (root.id !== location.parentId) replace(index, { ...location, parentId: root.id });
  });

  // 坐标兜底：局部地点跟随父地点；大地点放到 0,0 以免 NaN 让画布崩掉。
  out.forEach((location, index) => {
    if (Number.isFinite(location.x) && Number.isFinite(location.y)) return;
    const parent = location.parentId ? byId.get(location.parentId) : undefined;
    const px = parent && Number.isFinite(parent.x) ? parent.x : 0;
    const py = parent && Number.isFinite(parent.y) ? parent.y : 0;
    replace(index, { ...location, x: Number.isFinite(location.x) ? location.x : px, y: Number.isFinite(location.y) ? location.y : py });
  });
  return out;
}

/**
 * 路线清洗：kind 不合法时纠正（默认 road），minutes 写成文本时解析，端点写成地名时对到 id。
 * 端点对不上的路线原样保留（画布与寻路会自然忽略），不在这里删数据。
 */
export function sanitizeRoutes(input: readonly MapRoute[], locations: readonly MapLocation[]): MapRoute[] {
  const ids = new Set(locations.map(location => location.id));
  let byName: Map<string, string> | null = null;
  const lookup = (value: unknown): string => {
    const text = coerceText(value, 64);
    if (!text || ids.has(text)) return text;
    if (!byName) {
      byName = new Map();
      for (const location of locations) {
        for (const label of [location.name, ...(location.aliases ?? [])]) {
          const key = normalizePlaceText(label);
          if (key && !byName.has(key)) byName.set(key, location.id);
        }
      }
    }
    return byName.get(normalizePlaceText(text)) ?? text;
  };
  const out: MapRoute[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') continue;
    const loose = raw as unknown as Rec;
    let fixed: Rec | null = null;
    const patch = (key: string, value: unknown) => {
      if (!fixed) fixed = { ...loose };
      if (value === undefined) delete fixed[key]; else fixed[key] = value;
    };
    const id = coerceText(loose.id, 64);
    if (!id) continue;
    if (id !== loose.id) patch('id', id);
    const from = lookup(loose.from);
    const to = lookup(loose.to);
    if (!from || !to) continue;
    if (from !== loose.from) patch('from', from);
    if (to !== loose.to) patch('to', to);
    if (!(MAP_ROUTE_KINDS as readonly string[]).includes(loose.kind as string)) patch('kind', coerceRouteKind(loose.kind) ?? 'road');
    if (loose.minutes !== undefined && !(typeof loose.minutes === 'number' && loose.minutes > 0 && Number.isFinite(loose.minutes))) patch('minutes', coerceMinutes(loose.minutes, { vague: false }));
    out.push((fixed ?? raw) as MapRoute);
  }
  return out;
}
