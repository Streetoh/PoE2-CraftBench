import { assetUrl } from '../lib/data/repository';

const KNOWN_FRAME_FALLBACKS: Record<string, string> = {
  'vaal-doryani': 'themes/vaal-doryani/frame.png',
  'trial-sekhemas': 'themes/trial-sekhemas/frame.png',
  'arbiter-of-ash': 'themes/arbiter-of-ash/frame.png',
  'caos-biologico': 'themes/caos-biologico/frame.png',
  'ezomyte-forge': 'themes/ezomyte-forge/frame.png',
  delirium: 'themes/delirium/frame.png',
  'ritual-freythorn': 'themes/ritual-freythorn/frame.png',
  'kalguur-expedition': 'themes/kalguur-expedition/frame.png',
  'rise-of-abyssal': 'themes/rise-of-abyssal/frame.png',
  'conquerors-wraeclast': 'themes/conquerors-wraeclast/frame.png',
  'dawn-of-the-hunt': 'themes/dawn-of-the-hunt/frame.png',
  xesht: 'themes/xesht/frame.png',
  'act1-geonor': 'themes/act1-geonor/frame.png',
  'act2-jamanra': 'themes/act2-jamanra/frame.png',
  'act3-doryani': 'themes/act3-doryani/frame.png',
  'act4-tavakai': 'themes/act4-tavakai/frame.png',
  'act5-lumerius': 'themes/act5-lumerius/frame.png',
  'act6-the-beast': 'themes/act6-the-beast/frame.png',
};

const FRAMES: Record<string, string> =
  typeof __THEME_FRAMES__ !== 'undefined' ? __THEME_FRAMES__ : KNOWN_FRAME_FALLBACKS;

const preloadedFrameUrls = new Set<string>();

/**
 * Resolves `public/themes/<themeId>/frame.png` (auto-detected at build/dev time)
 * respecting `import.meta.env.BASE_URL` for GitHub Pages and PWA cache.
 */
export function getThemeFrameUrl(themeId: string): string | null {
  const rel = FRAMES[themeId] ?? KNOWN_FRAME_FALLBACKS[themeId];
  return rel ? assetUrl(rel) : null;
}

/**
 * Returns every known theme 9-slice frame URL (18-theme catalog) in deterministic order.
 */
export function getAllThemeFrameUrls(): Array<{ id: string; url: string }> {
  const out: Array<{ id: string; url: string }> = [];
  for (const id of Object.keys(KNOWN_FRAME_FALLBACKS)) {
    const url = getThemeFrameUrl(id);
    if (url) out.push({ id, url });
  }
  return out;
}

type IdleHandle = number;
type RequestIdleFn = (cb: () => void, opts?: { timeout: number }) => IdleHandle;
type CancelIdleFn = (id: IdleHandle) => void;

/**
 * Intelligently preloads remaining 9-slice frame PNGs at low priority
 * after initial UI mount using requestIdleCallback, respecting `saveData`.
 */
export function preloadThemeFrames(activeThemeId: string): () => void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return () => {};
  }
  const nav = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (nav.connection?.saveData) {
    return () => {};
  }

  const queue = getAllThemeFrameUrls().filter(
    ({ id, url }) => id !== activeThemeId && !preloadedFrameUrls.has(url),
  );
  if (queue.length === 0) return () => {};

  const reqIdle: RequestIdleFn =
    typeof (window as unknown as { requestIdleCallback?: RequestIdleFn }).requestIdleCallback ===
    'function'
      ? (window as unknown as { requestIdleCallback: RequestIdleFn }).requestIdleCallback.bind(window)
      : (cb) => window.setTimeout(cb, 400);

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
        if (preloadedFrameUrls.has(url)) {
          scheduleNext();
          return;
        }
        preloadedFrameUrls.add(url);
        const img = new Image();
        img.decoding = 'async';
        (img as HTMLImageElement & { fetchPriority?: string }).fetchPriority = 'low';
        const done = () => {
          if (cancelled) return;
          timerId = window.setTimeout(scheduleNext, 160);
        };
        img.onload = done;
        img.onerror = done;
        img.src = url;
      },
      { timeout: 3500 },
    );
  };

  timerId = window.setTimeout(scheduleNext, 2600);

  return () => {
    cancelled = true;
    if (idleId !== null) cancelIdle(idleId);
    if (timerId !== null) window.clearTimeout(timerId);
  };
}
