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
import { previewTool } from '../lib/preview/risk';
import { useBench } from '../store/useBench';
import { useUI } from '../store/useUI';
import { AltarWorkbench } from './AltarWorkbench';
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

const warmongerBase = helmClass.bases.find((b) => b.name.en === 'Warmonger Greathelm')!;

function buildHelmWithTwoLocked(): Item {
  const prefixes = Object.values(helmClass.mods).filter((m) => m.side === 'prefix').slice(0, 3);
  const suffixes = Object.values(helmClass.mods).filter((m) => m.side === 'suffix').slice(0, 3);
  const item = createItemFromBase(warmongerBase, 78, manifest.patch, { prefix: 3, suffix: 3 });
  item.rarity = 'rare';
  item.name = 'Onslaught Guardian';
  item.sockets = 1;
  item.prefixes = [
    { uid: 'p1', modId: prefixes[0].id, values: [prefixes[0].stats[0].min], fractured: false, conqueror: true, forgemark: true, favorite: false },
    { uid: 'p2', modId: prefixes[1].id, values: [prefixes[1].stats[0].min], fractured: false, favorite: false },
    { uid: 'p3', modId: prefixes[2].id, values: [prefixes[2].stats[0].min], fractured: false, favorite: false },
  ];
  item.suffixes = [
    { uid: 's1', modId: suffixes[0].id, values: [suffixes[0].stats[0].min], fractured: false, conqueror: true, forgemark: true, favorite: false },
    { uid: 's2', modId: suffixes[1].id, values: [suffixes[1].stats[0].min], fractured: false, favorite: false },
    { uid: 's3', modId: suffixes[2].id, values: [suffixes[2].stats[0].min], fractured: false, favorite: false },
  ];
  return item;
}

const StubAltar = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
const StubDanger = ({ message }: { message: string }) => <div>{message}</div>;
const StubFrame = ({ children }: { children: React.ReactNode }) => <div>{children}</div>;
const StubHeading = ({ children }: { children: React.ReactNode }) => <h2>{children}</h2>;

describe('Minimal Vaal Split-View UI, 4 Cards, Omen of Corruption & Hover Sync', () => {
  beforeEach(() => {
    useBench.getState().setLangMode('en');
    useBench.setState({ activeOmens: [] });
    useUI.getState().setHeldTool(null);
    useUI.getState().setDraggingTool(null);
    useUI.getState().setHoveredVaalOutcome(null);
    useUI.getState().clearVaalResultPulse();
    useUI.getState().clearPracticePlan();
  });

  it('activates Minimal split-view without top banner or SVG arrows, syncs hover on all 4 cards with ItemCard & ModPoolInspector, disables Card 1 with Omen of Corruption, and restores on release', async () => {
    const item = buildHelmWithTwoLocked();
    const vaalTool = { kind: 'orb' as const, key: 'vaal' as const };
    const buildCtx = (activeOmens: ('corruption')[] = []): CraftContext => ({
      base: warmongerBase,
      mods: helmClass.mods,
      implicitMods: helmClass.implicitMods,
      corruptedMods: corruptedData.mods,
      phase2,
      activeOmens,
      weightMode: 'estimated',
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    const renderBoth = async (tool: typeof vaalTool | null, omens: ('corruption')[] = []) => {
      const ctx = buildCtx(omens);
      const preview = tool ? previewTool(item, tool, ctx) : null;
      await act(async () => {
        useUI.getState().setHeldTool(tool);
        root.render(
          <div>
            <AltarWorkbench
              manifest={manifest}
              phase2={phase2}
              item={item}
              base={warmongerBase}
              classData={helmClass}
              corruptedData={corruptedData}
              ctx={ctx}
              preview={preview}
              reduced={true}
              AltarStage={StubAltar}
              DangerBanner={StubDanger}
              onApplyToItem={() => {}}
            />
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
            />
          </div>,
        );
      });
    };

    try {
      // 1. Holding Vaal Orb activates split-view, removes old top banner, has 0 connector lines
      await renderBoth(vaalTool);
      expect(container.querySelector('[data-vaal-split-active="true"]')).not.toBeNull();
      expect(container.querySelector('[data-vaal-terminal-banner="true"]')).toBeNull();

      const panel = container.querySelector('[data-vaal-split-panel="true"]')!;
      expect(panel).not.toBeNull();
      expect(panel.querySelector('[data-vaal-unpublished-badge="true"]')?.textContent).toContain(
        'Probabilities unpublished',
      );
      expect(panel.querySelectorAll('[data-vaal-card]').length).toBe(4);
      // Zero SVG connector lines between ItemCard and panel
      expect(container.querySelector('[data-vaal-connector]')).toBeNull();

      // Dynamic card metrics
      expect(panel.querySelector('[data-vaal-card="nothing"]')?.getAttribute('data-vaal-card-disabled')).toBe('false');
      expect(panel.querySelector('[data-vaal-card="implicit"]')?.textContent).toContain('eligible');
      expect(panel.querySelector('[data-vaal-card="reroll"]')?.textContent).toContain('4 at risk');
      expect(panel.querySelector('[data-vaal-card="reroll"]')?.textContent).toContain('2 safe');
      expect(panel.querySelector('[data-vaal-card="exceed"]')?.textContent).toContain('1 → 2 sockets');

      // 2. Hovering each of the 4 cards syncs ItemCard & ModPoolInspector
      await act(async () => {
        useUI.getState().setHoveredVaalOutcome('nothing');
      });
      expect(container.querySelector('[data-item-card="true"]')?.getAttribute('data-vaal-hover-focus')).toBe('nothing');

      await act(async () => {
        useUI.getState().setHoveredVaalOutcome('implicit');
      });
      expect(container.querySelector('[data-vaal-ghost-enchant="true"]')).not.toBeNull();
      expect(container.querySelector('[data-vaal-corrupted-pool="true"]')?.getAttribute('data-vaal-section-focused')).toBe('true');

      await act(async () => {
        useUI.getState().setHoveredVaalOutcome('reroll');
      });
      expect(container.querySelector('[data-item-card="true"]')?.getAttribute('data-vaal-hover-focus')).toBe('reroll');
      expect(container.querySelector('[data-vaal-reroll-focus="true"]')).not.toBeNull();

      await act(async () => {
        useUI.getState().setHoveredVaalOutcome('exceed');
      });
      expect(container.querySelector('[data-vaal-ghost-socket="true"]')?.textContent).toContain('+1');

      // 3. Omen of Corruption disables Card 1 ('nothing') with 'Removed by Omen'
      await renderBoth(vaalTool, ['corruption']);
      const nothingCard = container.querySelector('[data-vaal-card="nothing"]');
      expect(nothingCard?.getAttribute('data-vaal-card-disabled')).toBe('true');
      expect(nothingCard?.textContent).toContain('Removed by Omen');

      // 4. Releasing Vaal Orb closes split-view cleanly
      await renderBoth(null);
      expect(container.querySelector('[data-vaal-split-active="false"]')).not.toBeNull();
      expect(container.querySelector('[data-vaal-split-panel="true"]')).toBeNull();
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  });
});
