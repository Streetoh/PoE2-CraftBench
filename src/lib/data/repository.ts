import type {
  BaseItem,
  ClassData,
  CorruptedData,
  Manifest,
  ModDef,
  Phase2Data,
  StatIndex,
} from './types';

function resolveAssetUrl(relPath: string): string {
  const base = import.meta.env?.BASE_URL ?? './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relPath.replace(/^\/+/, '')}`;
}

export function assetUrl(relPath: string): string {
  return resolveAssetUrl(relPath);
}

let manifestCache: Manifest | null = null;
let corruptedCache: CorruptedData | null = null;
let phase2Cache: Phase2Data | null = null;
const classCache = new Map<string, ClassData>();

export function clearRepositoryCache(): void {
  manifestCache = null;
  corruptedCache = null;
  phase2Cache = null;
  classCache.clear();
}

export async function loadManifest(): Promise<Manifest> {
  if (manifestCache) return manifestCache;
  const latestRes = await fetch(resolveAssetUrl('data/latest.json'));
  if (!latestRes.ok) {
    throw new Error(`Failed to load latest.json (${latestRes.status})`);
  }
  const { patch } = (await latestRes.json()) as { patch: string };
  const manifestRes = await fetch(resolveAssetUrl(`data/${patch}/manifest.json`));
  if (!manifestRes.ok) {
    throw new Error(`Failed to load manifest for patch ${patch} (${manifestRes.status})`);
  }
  const manifest = (await manifestRes.json()) as Manifest;
  manifestCache = manifest;
  return manifest;
}

export async function loadClass(classSlug: string): Promise<ClassData> {
  const cached = classCache.get(classSlug);
  if (cached) return cached;

  const manifest = await loadManifest();
  const classMeta = manifest.classes.find((c) => c.slug === classSlug);
  if (!classMeta) {
    throw new Error(`Unknown class slug: ${classSlug}`);
  }
  const prefix = `data/${manifest.patch}`;

  const [basesRes, modsRes, statsEnRes, statsEsRes] = await Promise.all([
    fetch(resolveAssetUrl(`${prefix}/bases/${classSlug}.json`)),
    fetch(resolveAssetUrl(`${prefix}/mods/${classSlug}.json`)),
    fetch(resolveAssetUrl(`${prefix}/i18n/stats.${classSlug}.en.json`)),
    fetch(resolveAssetUrl(`${prefix}/i18n/stats.${classSlug}.es.json`)),
  ]);

  if (!basesRes.ok || !modsRes.ok || !statsEnRes.ok || !statsEsRes.ok) {
    throw new Error(`Failed loading class data for ${classSlug}`);
  }

  const basesPayload = (await basesRes.json()) as {
    bases: BaseItem[];
    implicitMods: Record<string, ModDef>;
  };
  const modsPayload = (await modsRes.json()) as { mods: Record<string, ModDef> };
  const statsEn = (await statsEnRes.json()) as StatIndex;
  const statsEs = (await statsEsRes.json()) as StatIndex;

  const data: ClassData = {
    classMeta,
    bases: basesPayload.bases,
    implicitMods: basesPayload.implicitMods,
    mods: modsPayload.mods,
    statsEn,
    statsEs,
  };
  classCache.set(classSlug, data);
  return data;
}

export async function loadCorrupted(): Promise<CorruptedData> {
  if (corruptedCache) return corruptedCache;
  const manifest = await loadManifest();
  const res = await fetch(resolveAssetUrl(`data/${manifest.patch}/corrupted.json`));
  if (!res.ok) {
    throw new Error(`Failed loading corrupted.json (${res.status})`);
  }
  const data = (await res.json()) as CorruptedData;
  corruptedCache = data;
  return data;
}

export async function loadPhase2(): Promise<Phase2Data> {
  if (phase2Cache) return phase2Cache;
  const manifest = await loadManifest();
  const res = await fetch(resolveAssetUrl(`data/${manifest.patch}/phase2.json`));
  if (!res.ok) {
    throw new Error(`Failed loading phase2.json (${res.status})`);
  }
  const data = (await res.json()) as Phase2Data;
  phase2Cache = data;
  return data;
}

export function buildAllModsLookup(
  classData: ClassData | null,
  corruptedData: CorruptedData | null,
  phase2Data: Phase2Data | null,
): { mods: Record<string, ModDef>; statsEn: StatIndex; statsEs: StatIndex } {
  return {
    mods: {
      ...(classData?.implicitMods ?? {}),
      ...(classData?.mods ?? {}),
      ...(corruptedData?.mods ?? {}),
      ...(phase2Data?.desecratedMods ?? {}),
      ...(phase2Data?.conquerorsMods ?? {}),
      ...(phase2Data?.essenceSpecialMods ?? {}),
    },
    statsEn: {
      ...(phase2Data?.statsEn ?? {}),
      ...(corruptedData?.statsEn ?? {}),
      ...(classData?.statsEn ?? {}),
    },
    statsEs: {
      ...(phase2Data?.statsEs ?? {}),
      ...(corruptedData?.statsEs ?? {}),
      ...(classData?.statsEs ?? {}),
    },
  };
}

export async function loadAllBaseSummaries(): Promise<
  Array<{ base: BaseItem; implicitTextEn: string; implicitTextEs: string }>
> {
  const manifest = await loadManifest();
  const results = await Promise.all(manifest.classes.map((c) => loadClass(c.slug)));
  const all: Array<{ base: BaseItem; implicitTextEn: string; implicitTextEs: string }> = [];
  for (const cls of results) {
    for (const base of cls.bases) {
      const impEn = base.implicits
        .map((id) => cls.implicitMods[id]?.text.en || '')
        .filter(Boolean)
        .join(' · ');
      const impEs = base.implicits
        .map((id) => cls.implicitMods[id]?.text.es || '')
        .filter(Boolean)
        .join(' · ');
      all.push({ base, implicitTextEn: impEn, implicitTextEs: impEs });
    }
  }
  return all;
}
