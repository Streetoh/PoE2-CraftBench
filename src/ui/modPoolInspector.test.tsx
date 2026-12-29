// @vitest-environment happy-dom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import fs from 'node:fs';
import path from 'node:path';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeEach, describe, expect, it } from 'vitest';
import type {
  ClassData,
  CorruptedData,
  Item,
  Manifest,
  ModDef,
  Phase2Data,
} from '../lib/data/types';
import { createItemFromBase, type CraftContext } from '../lib/engine/currency';
import { buildTierLookup } from '../lib/engine/tiers';
import { previewTool } from '../lib/preview/risk';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import { ModPoolInspector } from './ModPoolInspector';

const DATA_DIR = path.resolve(process.cwd(), 'public/data/1.0.1.2.2');

function loadJson<T>(rel: string): T {
  return JSON.parse(fs.readFileSync(path.join(DATA_DIR, rel), 'utf8')) as T;
}

const manifest = loadJson<Manifest>('manifest.json');
const corruptedData = loadJson<CorruptedData>('corrupted.json');
const phase2 = loadJson<Phase2Data>('phase2.json');
const helmMeta = manifest.classes.find((c) => c.slug === 'helmet')!;
const helmBases = loadJson<{ bases: ClassData['bases']; implicitMods: ClassData['implicitMods'] }>(
  'bases/helmet.json',
);
const helmMods = loadJson<{ mods: ClassData['mods'] }>('mods/helmet.json');
const helmClass: ClassData = {
  classMeta: helmMeta,
  bases: helmBases.bases,
  implicitMods: helmBases.implicitMods,
  mods: helmMods.mods,
  statsEn: loadJson<ClassData['statsEn']>('i18n/stats.helmet.en.json'),
  statsEs: loadJson<ClassData['statsEs']>('i18n/stats.helmet.es.json'),
};

const warmongerBase =
  helmClass.bases.find((b) => b.name.en === 'Warmonger Greathelm') ?? helmClass.bases[0];
const tierLookup = buildTierLookup(helmClass.mods);

function buildSixModGreathelm(): Item {
  const prefixes = Object.values(helmClass.mods).filter((m) => m.side === 'prefix');
  const suffixes = Object.values(helmClass.mods).filter((m) => m.side === 'suffix');
  const lifeT2 = prefixes.find(
    (m) => m.groups.includes('IncreasedLife') && m.stats.length === 1 && tierLookup.get(m.id)?.tier === 2,
  )!;
  const rarityT1 = prefixes.find(
    (m) => m.family.toLowerCase().includes('rarity') && tierLookup.get(m.id)?.tier === 1,
  )!;
  const manaLow = prefixes.find((m) => m.groups.includes('IncreasedMana') && m.reqLevel <= 30)!;
  const fireT2 = suffixes.find(
    (m) => m.groups.includes('FireResistance') && tierLookup.get(m.id)?.tier === 2,
  )!;
  const lightRes = suffixes.find(
    (m) => m.groups.includes('LightningResistance') && tierLookup.get(m.id)?.tier === 2,
  )!;
  const strMod = suffixes.find(
    (m) => m.groups.includes('Strength') && tierLookup.get(m.id)?.tier === 3,
  )!;

  const toRoll = (uid: string, mod: ModDef) => ({
    uid,
    modId: mod.id,
    values: mod.stats.map((s) => s.min),
    fractured: false,
    favorite: false,
  });

  const item = createItemFromBase(warmongerBase, 78, manifest.patch, { prefix: 3, suffix: 3 });
  item.rarity = 'rare';
  item.name = 'Onslaught Guardian';
  item.prefixes = [toRoll('p1', lifeT2), toRoll('p2', rarityT1), toRoll('p3', manaLow)];
  item.suffixes = [toRoll('s1', fireT2), toRoll('s2', lightRes), toRoll('s3', strMod)];
  return item;
}

const StubFrame = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
const StubHeading = ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>;

describe('ModPoolInspector dynamic active pools UI (Forgemark, Bloodvial, Well of Souls, Sanguar Thread & Release)', () => {
  beforeEach(() => {
    useBench.getState().setLangMode('en');
    useBench.getState().setWeightMode('estimated');
    useUI.getState().setHeldTool(null);
    useUI.getState().setDraggingTool(null);
    useUI.getState().setHoveredTool(null);
    useUI.getState().setHoveredModUid(null);
  });

  it('switches live between Incurable Hide (with Prefix/Suffix hover sync), Bloodvial, Preserved Rib, Sanguar Thread, and back to standard pool on release', async () => {
    const item = buildSixModGreathelm();
    const ctx: CraftContext = {
      base: warmongerBase,
      mods: helmClass.mods,
      implicitMods: helmClass.implicitMods,
      corruptedMods: corruptedData.mods,
      phase2,
      allMods: {
        ...helmClass.mods,
        ...phase2.desecratedMods,
        ...phase2.conquerorsMods,
        ...phase2.essenceSpecialMods,
      },
      activeOmens: [],
      weightMode: 'estimated',
    };

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const renderWithTool = async (tool: Parameters<typeof previewTool>[1] | null) => {
      const preview = tool ? previewTool(item, tool, ctx) : null;
      await act(async () => {
        useUI.getState().setHeldTool(tool);
        root.render(
          <ModPoolInspector
            manifest={manifest}
            phase2={phase2}
            item={item}
            base={warmongerBase}
            classData={helmClass}
            corruptedData={corruptedData}
            ctx={ctx}
            activeTool={tool}
            preview={preview}
            PanelFrame={StubFrame}
            Heading={StubHeading}
          />,
        );
      });
    };

    try {
      // 1. Incurable Hide (Forgemark 35+) on 6-mod Greathelm
      await renderWithTool({ kind: 'league', key: 'incurable_hide' });
      const fgBanner = container.querySelector('[data-active-pool-banner="true"]');
      expect(fgBanner?.getAttribute('data-active-pool-mode')).toBe('forgemark');
      expect(fgBanner?.textContent).toContain('Incurable Hide');
      expect(fgBanner?.textContent).toContain('35+');

      const countsGeneral = Array.from(
        container.querySelectorAll('[data-pool-eligible-count]'),
      ).map((el) => Number(el.getAttribute('data-pool-eligible-count')));
      expect(countsGeneral[0]).toBeGreaterThan(0); // Prefixes eligible
      expect(countsGeneral[1]).toBeGreaterThan(0); // Suffixes eligible

      // Hover Prefix P1 -> only Prefixes eligible, banner shows Replacing P1
      await act(async () => {
        useUI.getState().setHoveredModUid('p1');
      });
      const hoveredSlotP1 = container.querySelector('[data-hovered-mod-slot="P1"]');
      expect(hoveredSlotP1?.textContent).toContain('P1');
      const countsP1 = Array.from(
        container.querySelectorAll('[data-pool-eligible-count]'),
      ).map((el) => Number(el.getAttribute('data-pool-eligible-count')));
      expect(countsP1[0]).toBeGreaterThan(0);
      expect(countsP1[1]).toBe(0);

      // Hover Suffix S1 -> only Suffixes eligible
      await act(async () => {
        useUI.getState().setHoveredModUid('s1');
      });
      const countsS1 = Array.from(
        container.querySelectorAll('[data-pool-eligible-count]'),
      ).map((el) => Number(el.getAttribute('data-pool-eligible-count')));
      expect(countsS1[0]).toBe(0);
      expect(countsS1[1]).toBeGreaterThan(0);

      // 2. Bloodvial of Eldra
      await renderWithTool({ kind: 'league', key: 'bloodvial_eldra' });
      const bvPool = container.querySelector('[data-bloodvial-pool="true"]');
      expect(bvPool).not.toBeNull();
      expect(container.querySelectorAll('[data-bloodvial-mod-id]').length).toBeGreaterThan(0);

      // 3. Preserved Rib (Well of Souls 35+)
      await renderWithTool({ kind: 'league', key: 'preserved_rib' });
      const desecBanner = container.querySelector('[data-active-pool-mode="desecrate"]');
      expect(desecBanner?.textContent).toContain('Preserved Rib');
      expect(desecBanner?.textContent).toContain('35+');
      expect(container.querySelectorAll('[data-well-eligible="true"]').length).toBeGreaterThan(0);

      // 4. Sanguar Thread (Tier Upgrade)
      await renderWithTool({ kind: 'league', key: 'sanguar_thread' });
      const upgPool = container.querySelector('[data-upgrade-tier-pool="true"]');
      expect(upgPool).not.toBeNull();
      expect(container.querySelectorAll('[data-upgrade-row-uid]').length).toBe(6);
      expect(container.querySelectorAll('[data-upgrade-status="upgradeable"]').length).toBeGreaterThan(0);
      expect(container.querySelectorAll('[data-upgrade-status="max_tier"]').length).toBeGreaterThan(0);

      // 5. Release (Esc) -> returns immediately to standard pool without special banner
      await renderWithTool(null);
      expect(container.querySelector('[data-active-pool-banner="true"]')).toBeNull();
      const countsStandard = Array.from(
        container.querySelectorAll('[data-pool-eligible-count]'),
      ).map((el) => Number(el.getAttribute('data-pool-eligible-count')));
      expect(countsStandard).toEqual([0, 0]);
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });
});
