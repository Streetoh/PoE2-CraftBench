import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import vaal from './vaal-doryani/theme';
import sekhemas from './trial-sekhemas/theme';
import arbiter from './arbiter-of-ash/theme';
import caosBiologico from './caos-biologico/theme';
import ezomyteForge from './ezomyte-forge/theme';
import delirium from './delirium/theme';
import ritualFreythorn from './ritual-freythorn/theme';
import kalguurExpedition from './kalguur-expedition/theme';
import riseOfAbyssal from './rise-of-abyssal/theme';
import conquerorsWraeclast from './conquerors-wraeclast/theme';
import dawnOfTheHunt from './dawn-of-the-hunt/theme';
import xesht from './xesht/theme';
import act1Geonor from './act1-geonor/theme';
import act2Jamanra from './act2-jamanra/theme';
import act3Doryani from './act3-doryani/theme';
import act4Tavakai from './act4-tavakai/theme';
import act5Lumerius from './act5-lumerius/theme';
import act6TheBeast from './act6-the-beast/theme';

const THEMES = [
  // Base (3)
  vaal,
  sekhemas,
  arbiter,
  // Factions & Mechanics (5)
  caosBiologico,
  ezomyteForge,
  delirium,
  ritualFreythorn,
  kalguurExpedition,
  // PoE 2 Leagues (3)
  riseOfAbyssal,
  conquerorsWraeclast,
  dawnOfTheHunt,
  // Bosses & Campaign (7)
  xesht,
  act1Geonor,
  act2Jamanra,
  act3Doryani,
  act4Tavakai,
  act5Lumerius,
  act6TheBeast,
];

const FORBIDDEN_IMPORTS = [/lib\/engine/, /lib\/preview/, /store\/useBench/, /store\/useUI/];
const FORBIDDEN_TERM = new RegExp('eld' + 'ritch', 'i');

function walkFiles(dir: string, exts = /\.(ts|tsx|css|json)$/): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, exts));
    else if (exts.test(entry.name) && !entry.name.endsWith('.test.ts')) out.push(full);
  }
  return out;
}

describe('theme engine contract (Phase 4 — 18 unique themes across 4 tabs + 9-slice frames)', () => {
  it('registers the complete catalog of 18 architectural themes as ready (3 base + 5 factions + 3 leagues + 7 bosses/campaign, no duplicates)', () => {
    expect(THEMES).toHaveLength(18);
    expect(THEMES.map((t) => t.id)).toEqual([
      'vaal-doryani',
      'trial-sekhemas',
      'arbiter-of-ash',
      'caos-biologico',
      'ezomyte-forge',
      'delirium',
      'ritual-freythorn',
      'kalguur-expedition',
      'rise-of-abyssal',
      'conquerors-wraeclast',
      'dawn-of-the-hunt',
      'xesht',
      'act1-geonor',
      'act2-jamanra',
      'act3-doryani',
      'act4-tavakai',
      'act5-lumerius',
      'act6-the-beast',
    ]);
    expect(THEMES.filter((t) => t.category === 'base')).toHaveLength(3);
    expect(THEMES.filter((t) => t.category === 'factions')).toHaveLength(5);
    expect(THEMES.filter((t) => t.category === 'leagues')).toHaveLength(3);
    expect(THEMES.filter((t) => t.category === 'bosses')).toHaveLength(7);
    expect(THEMES.some((t) => /^(count-geonor|jamanra)$/i.test(t.id))).toBe(false);
    expect(THEMES.some((t) => /zarokh/i.test(t.id))).toBe(false);

    for (const t of THEMES) {
      expect(t.status).toBe('ready');
      expect(t.budget.particles).toBeGreaterThan(t.budget.reducedParticles);
      expect(t.tokens.color.bg).toBeTruthy();
      expect(t.tokens.color.text).toBeTruthy();
      expect(t.tokens.color.accent).toBeTruthy();
      expect(t.tokens.color['on-accent']).toBeTruthy();
      expect(t.tokens.color['border-input']).toBeTruthy();
    }
  });

  it('enforces zero component reuse across all 18 themes (5 unique components + Preview per theme)', () => {
    const slots = ['PanelFrame', 'AltarStage', 'Heading', 'DragTrail', 'DangerBanner'] as const;
    for (const slot of slots) {
      const refs = THEMES.map((t) => t.components[slot]);
      expect(new Set(refs).size, `Themes must not share ${slot}`).toBe(THEMES.length);
    }
    const previews = THEMES.map((t) => t.Preview);
    expect(new Set(previews).size).toBe(THEMES.length);
  });

  it('verifies each ready theme provides compressed stage.*, 9-slice frame.png, and lazy Preview thumbnails', () => {
    const publicThemesDir = path.resolve(process.cwd(), 'public/themes');
    const srcThemesDir = path.resolve(process.cwd(), 'src/themes');
    for (const t of THEMES) {
      const dir = path.join(publicThemesDir, t.id);
      expect(fs.existsSync(dir), `Missing public/themes/${t.id}`).toBe(true);
      const files = fs.readdirSync(dir);
      const stage = files.find((f) => /^stage\.(jpeg|jpg|png|webp)$/i.test(f));
      expect(stage, `Missing stage.* in public/themes/${t.id}`).toBeTruthy();
      if (stage) {
        const bytes = fs.statSync(path.join(dir, stage)).size;
        expect(bytes, `Stage asset ${t.id}/${stage} should be compressed (< 700 KB)`).toBeLessThan(700 * 1024);
      }
      const frame = files.find((f) => /^frame\.(png|webp)$/i.test(f));
      expect(frame, `Missing frame.png in public/themes/${t.id}`).toBeTruthy();
      if (frame) {
        const bytes = fs.statSync(path.join(dir, frame)).size;
        expect(bytes, `Frame asset ${t.id}/${frame} should be optimized (< 1.2 MB)`).toBeLessThan(1200 * 1024);
      }
      const previewSrc = fs.readFileSync(path.join(srcThemesDir, t.id, 'Preview.tsx'), 'utf8');
      if (previewSrc.includes('<img')) {
        expect(previewSrc.includes('loading="lazy"'), `${t.id}/Preview.tsx must lazy-load thumbnails`).toBe(true);
      }
    }
  });

  it('forbids importing engine, preview, or store inside src/themes/**', () => {
    const themesDir = path.resolve(process.cwd(), 'src/themes');
    const files = walkFiles(themesDir, /\.(ts|tsx)$/);
    for (const file of files) {
      const src = fs.readFileSync(file, 'utf8');
      for (const re of FORBIDDEN_IMPORTS) {
        expect(re.test(src), `Forbidden import ${re} in ${file}`).toBe(false);
      }
    }
  });

  it('never uses the forbidden term inside caos-biologico theme, locales, or tokens', () => {
    const replicaTokenFile = path.resolve(process.cwd(), 'replica/design/tokens.caos-biologico.json');
    const targets = [
      ...walkFiles(path.resolve(process.cwd(), 'src/themes/caos-biologico')),
      ...walkFiles(path.resolve(process.cwd(), 'src/i18n/locales'), /\.ts$/),
      ...(fs.existsSync(replicaTokenFile) ? [replicaTokenFile] : []),
    ];
    for (const file of targets) {
      const src = fs.readFileSync(file, 'utf8');
      expect(FORBIDDEN_TERM.test(src), `Forbidden terminology found in ${file}`).toBe(false);
    }
  });
});
