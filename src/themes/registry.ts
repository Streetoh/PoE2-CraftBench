import type { ThemeDefinition } from './contract';

type ThemeModule = { default: ThemeDefinition };

const modules = import.meta.glob<ThemeModule>('./*/theme.ts');

export interface ThemeRegistryEntry {
  id: string;
  load: () => Promise<ThemeDefinition>;
}

const ORDERED_IDS = [
  // Base (3)
  'vaal-doryani',
  'trial-sekhemas',
  'arbiter-of-ash',
  // Factions & Mechanics (5)
  'caos-biologico',
  'ezomyte-forge',
  'delirium',
  'ritual-freythorn',
  'kalguur-expedition',
  // PoE 2 Leagues (3)
  'rise-of-abyssal',
  'conquerors-wraeclast',
  'dawn-of-the-hunt',
  // Bosses & Campaign (7: 1 boss + 6 act splasharts)
  'xesht',
  'act1-geonor',
  'act2-jamanra',
  'act3-doryani',
  'act4-tavakai',
  'act5-lumerius',
  'act6-the-beast',
];

export const THEME_REGISTRY: ThemeRegistryEntry[] = Object.entries(modules)
  .map(([filePath, loader]) => {
    const m = filePath.match(/^\.\/([^/]+)\/theme\.ts$/);
    const id = m ? m[1] : filePath;
    return {
      id,
      load: async () => (await loader()).default,
    };
  })
  .filter((entry) => !entry.id.startsWith('_'))
  .sort((a, b) => {
    const ia = ORDERED_IDS.indexOf(a.id);
    const ib = ORDERED_IDS.indexOf(b.id);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.id.localeCompare(b.id);
  });

const cache = new Map<string, ThemeDefinition>();

export async function loadTheme(id: string): Promise<ThemeDefinition> {
  const cached = cache.get(id);
  if (cached) return cached;
  const entry = THEME_REGISTRY.find((t) => t.id === id) ?? THEME_REGISTRY[0];
  if (!entry) {
    throw new Error('No themes registered in src/themes/.');
  }
  const def = await entry.load();
  cache.set(def.id, def);
  return def;
}

export async function loadAllThemes(): Promise<ThemeDefinition[]> {
  return Promise.all(THEME_REGISTRY.map((entry) => loadTheme(entry.id)));
}

export function applyThemeTokens(theme: ThemeDefinition): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.theme = theme.id;
  for (const [k, v] of Object.entries(theme.tokens.color)) {
    root.style.setProperty(`--theme-${k}`, v);
  }
  root.style.setProperty('--theme-font-display', theme.tokens.font.display);
  root.style.setProperty('--theme-font-body', theme.tokens.font.body);
  for (const [k, v] of Object.entries(theme.tokens.radius)) {
    root.style.setProperty(`--theme-radius-${k}`, `${v}px`);
  }
  for (const [k, v] of Object.entries(theme.tokens.shadow)) {
    root.style.setProperty(`--theme-shadow-${k}`, v);
  }
  for (const [k, v] of Object.entries(theme.tokens.motion)) {
    root.style.setProperty(`--theme-motion-${k}`, v);
  }
}
