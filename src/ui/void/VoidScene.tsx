import { memo,useEffect,useRef,useState } from 'react';
import Starfield from '../../components/start/orrery/Starfield';
import { dawnSceneBus as entrySceneBus } from '../dawn/scene/sceneBus';
import { DawnEngine,type ScenePhase } from '../dawn/scene/engine';
import { NIGHT_PRESET } from './preset';

/**
 * 星海夜航 entry backdrop, drawn entirely in code: a gothic sanctum aboard a
 * void ship, its great window over a hive world at sunrise (see ./scene and
 * ./preset). It runs on the same engine as the dawn rotunda. The engine
 * survives short unmounts (hall ↔ settings / events). Without WebGL 2, or
 * after the GPU drops the context twice, the 2D canvas star field stays.
 */

const GRACE_MS = 6000;
const MAX_RESTARTS = 1;
const RESTART_DELAY_MS = 1500;
let cached: { engine: DawnEngine; timer: number | null } | null = null;
let restarts = 0;

function acquire(host: HTMLElement, phase: ScenePhase) {
  if (cached) {
    if (cached.timer !== null) window.clearTimeout(cached.timer);
    cached.timer = null;
    cached.engine.attach(host);
    cached.engine.setPhase(phase);
    return cached.engine;
  }
  const engine = DawnEngine.create(host, phase, NIGHT_PRESET);
  if (engine) cached = { engine, timer: null };
  return engine;
}

function release(engine: DawnEngine) {
  if (!cached || cached.engine !== engine) { engine.dispose(); return; }
  engine.suspend();
  cached.timer = window.setTimeout(() => {
    if (cached?.engine !== engine) return;
    cached = null;
    engine.dispose();
  }, GRACE_MS);
}

function discard(engine: DawnEngine) {
  if (cached?.engine === engine) {
    if (cached.timer !== null) window.clearTimeout(cached.timer);
    cached = null;
  }
  engine.dispose();
}

export default memo(function VoidScene({ phase, paused = false }: { phase: ScenePhase; paused?: boolean }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<DawnEngine | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const [status, setStatus] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;
    const engine = acquire(host, phaseRef.current);
    if (!engine) { setStatus('fallback'); return undefined; }
    engine.setPaused(pausedRef.current);
    engineRef.current = engine;
    let alive = true;
    let retry: number | null = null;
    setStatus('loading');
    engine.onReady(() => { if (alive) setStatus('ready'); });
    const sync = () => {
      engine.setLayout(entrySceneBus.getLayout());
      engine.setFocus(entrySceneBus.getFocus());
      for (const pulse of entrySceneBus.takePulses()) engine.pulse(pulse);
    };
    sync();
    const unsubscribe = entrySceneBus.subscribe(sync);
    const offLost = engine.onLost(() => {
      if (!alive) return;
      unsubscribe();
      engineRef.current = null;
      discard(engine);
      setStatus('fallback');
      if (restarts < MAX_RESTARTS) {
        restarts += 1;
        retry = window.setTimeout(() => setGeneration(g => g + 1), RESTART_DELAY_MS);
      }
    });
    return () => {
      alive = false;
      if (retry !== null) window.clearTimeout(retry);
      offLost();
      unsubscribe();
      if (engineRef.current === engine) {
        engineRef.current = null;
        release(engine);
      }
    };
  }, [generation]);

  useEffect(() => { engineRef.current?.setPhase(phase); }, [phase]);
  useEffect(() => { engineRef.current?.setPaused(paused); }, [paused]);

  return (
    <div ref={hostRef} className={`vd-scene is-${status} is-${phase}`} aria-hidden="true">
      {status === 'fallback' && <Starfield warp={phase === 'warp' ? 1 : 0} spin={phase === 'hall' ? 0.5 : 0.9} paused={paused} />}
      <div className="vd-scene__veil" />
    </div>
  );
});
