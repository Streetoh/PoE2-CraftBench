import { assetUrl } from '../lib/data/repository';

const KNOWN_STAGE_FALLBACKS: Record<string, string> = {
  'vaal-doryani': 'themes/vaal-doryani/stage.jpeg',
  'trial-sekhemas': 'themes/trial-sekhemas/stage.jpeg',
  'arbiter-of-ash': 'themes/arbiter-of-ash/stage.jpeg',
  'caos-biologico': 'themes/caos-biologico/stage.jpeg',
  'ezomyte-forge': 'themes/ezomyte-forge/stage.jpeg',
  delirium: 'themes/delirium/stage.jpeg',
  'ritual-freythorn': 'themes/ritual-freythorn/stage.jpeg',
  'kalguur-expedition': 'themes/kalguur-expedition/stage.jpeg',
  'rise-of-abyssal': 'themes/rise-of-abyssal/stage.jpeg',
  'conquerors-wraeclast': 'themes/conquerors-wraeclast/stage.jpeg',
  'dawn-of-the-hunt': 'themes/dawn-of-the-hunt/stage.jpeg',
  xesht: 'themes/xesht/stage.jpeg',
  'act1-geonor': 'themes/act1-geonor/stage.jpeg',
  'act2-jamanra': 'themes/act2-jamanra/stage.jpeg',
  'act3-doryani': 'themes/act3-doryani/stage.jpeg',
  'act4-tavakai': 'themes/act4-tavakai/stage.jpeg',
  'act5-lumerius': 'themes/act5-lumerius/stage.jpeg',
  'act6-the-beast': 'themes/act6-the-beast/stage.jpeg',
};

const STAGES: Record<string, string> =
  typeof __THEME_STAGES__ !== 'undefined' ? __THEME_STAGES__ : KNOWN_STAGE_FALLBACKS;

const preloadedUrls = new Set<string>();

/**
 * Resolves `public/themes/<themeId>/stage.<ext>` (auto-detected at build/dev time)
 * respecting `import.meta.env.BASE_URL` for GitHub Pages and PWA precache.
 */
export function getThemeStageUrl(themeId: string): string | null {
  const rel = STAGES[themeId] ?? KNOWN_STAGE_FALLBACKS[themeId];
  return rel ? assetUrl(rel) : null;
}

/**
 * Returns every known theme stage URL (20-theme catalog) in deterministic order.
 */
export function getAllThemeStageUrls(): Array<{ id: string; url: string }> {
  const ids = Object.keys(KNOWN_STAGE_FALLBACKS);
  const out: Array<{ id: string; url: string }> = [];
  for (const id of ids) {
    const url = getThemeStageUrl(id);
    if (url) out.push({ id, url });
  }
  return out;
}

type IdleHandle = number;
type RequestIdleFn = (cb: () => void, opts?: { timeout: number }) => IdleHandle;
type CancelIdleFn = (id: IdleHandle) => void;

/**
 * Intelligently preloads all remaining theme stage backgrounds at low priority
 * after initial UI mount using requestIdleCallback, one image at a time,
 * respecting `navigator.connection?.saveData` so it never competes with 60 FPS UI.
 */
export function preloadThemeStages(activeThemeId: string): () => void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return () => {};
  }

  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) {
    return () => {};
  }

  const queue = getAllThemeStageUrls().filter(
    ({ id, url }) => id !== activeThemeId && !preloadedUrls.has(url),
  );
  if (queue.length === 0) return () => {};

  const reqIdle: RequestIdleFn =
    typeof (window as unknown as { requestIdleCallback?: RequestIdleFn }).requestIdleCallback ===
    'function'
      ? (window as unknown as { requestIdleCallback: RequestIdleFn }).requestIdleCallback.bind(window)
      : (cb) => window.setTimeout(cb, 350);

  const cancelIdle: CancelIdleFn =
    typeof (window as unknown as { cancelIdleCallback?: CancelIdleFn }).cancelIdleCallback ===
    'function'
      ? (window as unknown as { cancelIdleCallback: CancelIdleFn }).cancelIdleCallback.bind(window)
      : (id) => window.clearTimeout(id);

  let cancelled = false;
  let idleId: IdleHandle | null = null;
  let timerId: number | null = null;
  let idx = 0;

  const scheduleNext = () => {
    if (cancelled || idx >= queue.length) return;
    idleId = reqIdle(
      () => {
        if (cancelled || idx >= queue.length) return;
        const { url } = queue[idx++];
        if (preloadedUrls.has(url)) {
          scheduleNext();
          return;
        }
        preloadedUrls.add(url);
        const img = new Image();
        img.decoding = 'async';
        (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = 'low';
        const done = () => {
          if (cancelled) return;
          timerId = window.setTimeout(scheduleNext, 120);
        };
        img.onload = done;
        img.onerror = done;
        img.src = url;
      },
      { timeout: 3000 },
    );
  };

  // Defer initial preload start until after initial UI paint & data boot settle
  timerId = window.setTimeout(scheduleNext, 1800);

  return () => {
    cancelled = true;
    if (idleId !== null) cancelIdle(idleId);
    if (timerId !== null) window.clearTimeout(timerId);
  };
}
