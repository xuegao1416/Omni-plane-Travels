import { useRef,type CSSProperties,type KeyboardEvent } from 'react';
import { CalendarClock,CloudSun,Flag,GitBranch,MapPin,Sparkles } from 'lucide-react';
import type { WorldDef,WorldTimelineDef } from '../../data/worlds-schema';
import { mapConfigOf } from '../../domains/map/config';
import { allRealmLocations,findRealmById } from '../../domains/map/realms';
import { formatWorldClock,getTimeSystemFromWorld } from '../../time/worldClock';
import { applyTimelineToWorldClockConfig,splitEraLabel } from '../../time/timelines';
import '../../ui/screens/timeline-select.css';

interface StepTimelineSelectProps {
  world: WorldDef;
  timelines: WorldTimelineDef[];
  selectedTimelineId: string;
  onSelect: (timeline: WorldTimelineDef) => void;
}

/**
 * Opening year on one absolute scale when the era is a millennium code
 * ("M41", year 999 → 40999). Other calendars return null and the rail
 * simply spaces their eras evenly without gap labels.
 */
function absoluteYear(timeline: WorldTimelineDef): number | null {
  const match = /^M(\d{1,3})$/i.exec((timeline.clockOverride?.eraName ?? '').trim());
  const year = timeline.clockOverride?.start?.year;
  if (!match || typeof year !== 'number') return null;
  return (Number(match[1]) - 1) * 1000 + year;
}

function gapLabel(years: number): string {
  if (years >= 10000) return `约 ${Math.round(years / 10000)} 万年`;
  if (years >= 1000) return `约 ${Math.round(years / 1000)} 千年`;
  return `${years} 年`;
}

/** The world state axes as one line each: a single 当前阶段 shows its value alone. */
function stateAxes(timeline: WorldTimelineDef): Array<[string, string]> {
  return Object.entries(timeline.worldState ?? {}).map(([axis, fields]) => {
    const entries = Object.entries(fields);
    const value = entries.length === 1 ? entries[0][1] : entries.map(([key, text]) => `${key}：${text}`).join('，');
    return [axis, value];
  });
}

/**
 * 时间线抉择: the world's eras on a chronometer rail (gaps between them
 * labelled when the calendar allows), over a dossier of the selected era:
 * what the era is, and everything choosing it sets up — the opening date,
 * landing site, weather, world state, story line and flags.
 */
export default function StepTimelineSelect({
  world,
  timelines,
  selectedTimelineId,
  onSelect,
}: StepTimelineSelectProps) {
  const nodeRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const mapCfg = mapConfigOf(world);
  const baseClock = getTimeSystemFromWorld(world);
  const activeIndex = Math.max(0, timelines.findIndex(item => item.id === selectedTimelineId));
  const active = timelines[activeIndex];
  if (!active) return null;

  const years = timelines.map(absoluteYear);
  const count = timelines.length;
  const accentOf = (timeline: WorldTimelineDef) => timeline.accentColor ?? '#d4a84f';

  const landing = (() => {
    if (!mapCfg) return undefined;
    const realm = active.mapRealmId ? findRealmById(mapCfg, active.mapRealmId) : undefined;
    const location = active.startLocationId
      ? allRealmLocations(mapCfg).find(item => item.id === active.startLocationId)
      : realm?.startLocationId ? realm.locations.find(item => item.id === realm.startLocationId) : undefined;
    if (!realm && !location) return undefined;
    return { realm: realm?.name, name: location?.name ?? realm?.name ?? '', description: location?.description };
  })();
  const clock = formatWorldClock({ schemaVersion: 2, elapsedMinutes: 0 }, applyTimelineToWorldClockConfig(baseClock, active));
  const axes = stateAxes(active);
  const flags = Object.entries(active.initialFlags ?? {}).filter(([, value]) => value !== false).map(([key]) => key);
  const [activeCode] = splitEraLabel(active.eraLabel);

  const onRailKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0;
    let next = -1;
    if (step) next = (activeIndex + step + count) % count;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = count - 1;
    if (next < 0) return;
    event.preventDefault();
    onSelect(timelines[next]);
    nodeRefs.current[next]?.focus();
  };

  return (
    <div className="era-select" style={{ '--tl-accent': accentOf(active) } as CSSProperties}>
      <header className="era-select__head">
        <div>
          <span className="ritual-section-kicker">TIMELINE · ERA ANCHOR</span>
          <h3 id="era-select-title">选择降临时间线</h3>
          <p>纪元决定开局历法、星图界域与初始落点、世界局势、导演主线的起点，以及 AI 遵循的时代设定。</p>
        </div>
        <span className="era-select__count">{count} ERAS · {count} 个纪元</span>
      </header>

      <div
        className="era-rail"
        role="radiogroup"
        aria-labelledby="era-select-title"
        style={{ '--n': count } as CSSProperties}
        onKeyDown={onRailKey}
      >
        {timelines.slice(1).map((timeline, index) => {
          const from = years[index];
          const to = years[index + 1];
          const gap = from !== null && to !== null && to > from ? to - from : null;
          return (
            <span
              key={`gap-${timeline.id}`}
              className={`era-rail__gap${gap !== null && gap >= 1000 ? ' is-long' : ''}${index < activeIndex ? ' is-past' : ''}`}
              style={{ left: `${((index + 0.5) / count) * 100}%`, width: `${100 / count}%` } as CSSProperties}
              aria-hidden="true"
            >
              {gap !== null && <small>{gapLabel(gap)}</small>}
            </span>
          );
        })}
        {timelines.map((timeline, index) => {
          const isActive = index === activeIndex;
          const [code, rest] = splitEraLabel(timeline.eraLabel);
          return (
            <button
              key={timeline.id}
              ref={node => { nodeRefs.current[index] = node; }}
              type="button"
              role="radio"
              aria-checked={isActive}
              tabIndex={isActive ? 0 : -1}
              className={`era-node${isActive ? ' is-active' : ''}${index < activeIndex ? ' is-past' : ''}`}
              style={{ '--tl-accent': accentOf(timeline) } as CSSProperties}
              onClick={() => onSelect(timeline)}
            >
              {timeline.recommended && <span className="era-node__badge">推荐</span>}
              <span className="era-node__medal" aria-hidden="true"><b>{code}</b></span>
              {rest && <span className="era-node__year">{rest}</span>}
              <strong className="era-node__name">{timeline.name}</strong>
            </button>
          );
        })}
      </div>

      <section key={active.id} className="era-dossier" aria-label={`${active.eraLabel} ${active.name}`} aria-live="polite">
        <span className="era-dossier__mark" aria-hidden="true">{activeCode}</span>
        <div className="era-dossier__story">
          <div className="era-dossier__eyebrow">
            <span>{active.eraLabel}</span>
            {active.recommended && <em>推荐起点</em>}
          </div>
          <h4>{active.name}</h4>
          <p className="era-dossier__subtitle">{active.subtitle}</p>
          <p className="era-dossier__desc">{active.description}</p>
          {active.highlights && active.highlights.length > 0 && (
            <ul className="era-dossier__tags" aria-label="纪元看点">
              {active.highlights.map(tag => <li key={tag}><Sparkles aria-hidden="true" />{tag}</li>)}
            </ul>
          )}
        </div>

        <aside className="era-ledger" aria-label="选择此纪元将联动">
          <h5>降临坐标</h5>
          <dl>
            <div><dt><CalendarClock aria-hidden="true" />开局历法</dt><dd>{clock}</dd></div>
            {landing && (
              <div>
                <dt><MapPin aria-hidden="true" />初始落点</dt>
                <dd>{landing.realm && landing.realm !== landing.name ? `${landing.realm} · ${landing.name}` : landing.name}{landing.description && <small>{landing.description}</small>}</dd>
              </div>
            )}
            {active.initialWeather && <div><dt><CloudSun aria-hidden="true" />开局天象</dt><dd>{active.initialWeather}</dd></div>}
            {active.directorStageId && <div><dt><GitBranch aria-hidden="true" />导演主线</dt><dd>从本纪元的主线阶段开篇</dd></div>}
            {flags.length > 0 && <div><dt><Flag aria-hidden="true" />世界标记</dt><dd>{flags.join('、')}</dd></div>}
          </dl>
          {axes.length > 0 && (
            <>
              <h5>世界局势</h5>
              <dl className="era-ledger__axes">
                {axes.map(([axis, value]) => <div key={axis}><dt>{axis}</dt><dd>{value}</dd></div>)}
              </dl>
            </>
          )}
        </aside>
      </section>
    </div>
  );
}
