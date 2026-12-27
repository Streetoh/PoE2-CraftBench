import fs from 'node:fs';
import path from 'node:path';
import {
  CLASS_CONFIG,
  EXCLUDE_BASE_REGEX,
  GGPK_FALLBACK_URL,
  PHASE1_CURRENCIES,
  PHASE2_ABYSSAL_BONES,
  PHASE2_CONQUERORS_ITEMS,
  PHASE2_OMENS,
  PHASE2_QUALITY_CURRENCIES,
  REPOE_BASE_URL,
} from './sync-config.mjs';

const args = process.argv.slice(2);
const cacheIdx = args.indexOf('--cache');
const localCacheDir = cacheIdx !== -1 ? args[cacheIdx + 1] : null;
const skipIcons = args.includes('--skip-icons');

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');
const ICONS_DIR = path.join(PUBLIC_DIR, 'icons');
const DATA_DIR = path.join(PUBLIC_DIR, 'data');
const FIXTURE_DIR = path.join(ROOT, 'src/lib/__fixtures__');

function sanitizePoE2Text(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let s = raw;
  // Spanish gender markup: <if:MS>{word}<elif:FS>{...}<else>{...}
  s = s.replace(/<if:[^>]+>\{([^}]*)\}(?:<elif:[^>]+>\{[^}]*\})*(?:<else>\{[^}]*\})?/g, '$1');
  // Fallback remaining angle tags
  s = s.replace(/<\/?(?:if|elif|else|size|default|uniqueitem|rareitem|magicitem|normalitem|currencyitem|gemitem|corrupted|augmented|enchanted|whiteitem)[^>]*>/gi, '');
  // Bracket keyword links: [Key|Display] -> Display, [Display] -> Display
  s = s.replace(/\[([^|\]]+)\|([^\]]+)\]/g, '$2');
  s = s.replace(/\[([^\]]+)\]/g, '$1');
  // Clean whitespace
  return s.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();
}

async function fetchJson(relPath, localFallbackName) {
  if (localCacheDir && localFallbackName) {
    const p = path.join(localCacheDir, localFallbackName);
    if (fs.existsSync(p)) {
      console.log(`  [cache] ${localFallbackName}`);
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    }
  }
  const url = `${REPOE_BASE_URL}${relPath}`;
  console.log(`  [fetch] ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return res.json();
}

async function detectPatch() {
  const res = await fetch(REPOE_BASE_URL);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching RePoE index`);
  const html = await res.text();
  const m = html.match(/PoE2\s+version\s+([0-9.]+)/i);
  if (!m) throw new Error('Could not detect RePoE PoE2 patch version.');
  return m[1];
}

function ddsToPngPath(ddsFile) {
  return ddsFile.replace(/\.dds$/i, '.png');
}

function safeFileName(ddsFile, usedNames) {
  const rawBase = path.posix.basename(ddsFile || 'unknown.dds', '.dds').replace(/[^a-zA-Z0-9_-]/g, '_');
  let name = `${rawBase}.png`;
  if (usedNames) {
    let suffix = 2;
    while (usedNames.has(name.toLowerCase()) && usedNames.get(name.toLowerCase()) !== ddsFile) {
      name = `${rawBase}_${suffix++}.png`;
    }
    usedNames.set(name.toLowerCase(), ddsFile);
  }
  return name;
}

function isValidPngBuffer(buf) {
  if (!buf || buf.length < 24) return false;
  if (buf[0] !== 0x89 || buf[1] !== 0x50 || buf[2] !== 0x4e || buf[3] !== 0x47) return false;
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  return w > 0 && h > 0;
}

function buildRemotePngUrl(ddsFile) {
  const pngRel = ddsToPngPath(ddsFile);
  return `${REPOE_BASE_URL}Art/${pngRel.replace(/^Art\//i, '')}`;
}

async function downloadSprite(ddsFile, destAbsPath) {
  if (fs.existsSync(destAbsPath)) {
    const existing = fs.readFileSync(destAbsPath);
    if (isValidPngBuffer(existing)) {
      return { ok: true, source: 'cached' };
    }
  }
  const pngRel = ddsToPngPath(ddsFile);
  const candidates = [
    `${REPOE_BASE_URL}Art/${pngRel.replace(/^Art\//i, '')}`,
    `${GGPK_FALLBACK_URL}${pngRel}`,
    `${GGPK_FALLBACK_URL}${pngRel.replace(/\.png$/i, '.webp')}`,
  ];
  fs.mkdirSync(path.dirname(destAbsPath), { recursive: true });
  for (const url of candidates) {
    try {
      const res = await fetch(url);
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 0 && (url.endsWith('.webp') || isValidPngBuffer(buf))) {
          fs.writeFileSync(destAbsPath, buf);
          return { ok: true, source: url.includes('ggpk') ? 'ggpk' : 'repoe' };
        }
      }
    } catch {
      // try fallback
    }
  }
  return { ok: false, ddsFile };
}

async function runPool(items, concurrency, fn) {
  let idx = 0;
  const results = [];
  async function worker() {
    while (idx < items.length) {
      const cur = idx++;
      results[cur] = await fn(items[cur], cur);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

function trimStatEntry(entry, langKey) {
  const variants = entry[langKey];
  if (!Array.isArray(variants) || variants.length === 0) return null;
  return variants.map((v) => ({
    condition: v.condition || [],
    format: v.format || [],
    index_handlers: v.index_handlers || [],
    string: sanitizePoE2Text(v.string || ''),
  }));
}

function buildStatIndexForIds(statIdsSet, statDescs, langKey) {
  const out = {};
  for (const entry of statDescs) {
    const ids = entry.ids;
    if (!Array.isArray(ids) || ids.length === 0) continue;
    if (!ids.some((id) => statIdsSet.has(id))) continue;
    const trimmed = trimStatEntry(entry, langKey);
    if (!trimmed) continue;
    const key = ids.join('|');
    out[key] = { ids, variants: trimmed };
  }
  return out;
}

function compactMod(modId, modEn, modEs, prunedWeights) {
  return {
    id: modId,
    side: modEn.generation_type,
    family: modEn.type || modEn.groups?.[0] || modId,
    groups: modEn.groups || [],
    reqLevel: modEn.required_level || 0,
    stats: (modEn.stats || []).map((s) => ({ id: s.id, min: s.min, max: s.max })),
    weights: prunedWeights,
    genWeights: (modEn.generation_weights || []).filter((g) => g.weight !== 100),
    addsTags: modEn.adds_tags || [],
    modTags: modEn.implicit_tags || [],
    name: {
      en: sanitizePoE2Text(modEn.name || ''),
      es: sanitizePoE2Text(modEs?.name || modEn.name || ''),
    },
    text: {
      en: sanitizePoE2Text(modEn.text || ''),
      es: sanitizePoE2Text(modEs?.text || modEn.text || ''),
    },
  };
}

function pruneWeightsForTags(spawnWeights, classTags) {
  const pruned = [];
  for (const sw of spawnWeights || []) {
    if (sw.tag === 'default') {
      pruned.push({ tag: 'default', w: sw.weight });
      break;
    }
    if (classTags.has(sw.tag)) {
      pruned.push({ tag: sw.tag, w: sw.weight });
    }
  }
  return pruned;
}

function hasPositiveWeightForAnyBase(prunedWeights, bases) {
  for (const base of bases) {
    const tagSet = new Set(base.tags);
    for (const sw of prunedWeights) {
      if (sw.tag === 'default' || tagSet.has(sw.tag)) {
        if (sw.w > 0) return true;
        break;
      }
    }
  }
  return false;
}

async function main() {
  console.log('1) Detecting RePoE PoE 2 patch version…');
  const patch = await detectPatch();
  console.log(`   Patch: ${patch}`);

  console.log('2) Loading RePoE JSON datasets…');
  const [baseEn, baseEs, modsEn, modsEs, statsEnRaw, statsEsRaw, augmentsEn, augmentsEs] = await Promise.all([
    fetchJson('base_items.min.json', 'base_items.min.json'),
    fetchJson('Spanish/base_items.min.json', 'base_items.es.min.json'),
    fetchJson('mods.min.json', 'mods.min.json'),
    fetchJson('Spanish/mods.min.json', 'mods.es.min.json'),
    fetchJson('stat_translations/stat_descriptions.min.json', 'st_en.min.json'),
    fetchJson('Spanish/stat_translations/stat_descriptions.min.json', 'st_es.min.json'),
    fetchJson('augments.min.json', 'augments.min.json'),
    fetchJson('Spanish/augments.min.json', 'augments.es.min.json'),
  ]);

  const patchDir = path.join(DATA_DIR, patch);
  fs.mkdirSync(path.join(patchDir, 'bases'), { recursive: true });
  fs.mkdirSync(path.join(patchDir, 'mods'), { recursive: true });
  fs.mkdirSync(path.join(patchDir, 'i18n'), { recursive: true });
  fs.mkdirSync(path.join(ICONS_DIR, 'currency'), { recursive: true });
  fs.mkdirSync(FIXTURE_DIR, { recursive: true });

  console.log('3) Extracting Phase 1 currencies…');
  const spriteTasks = [];
  const seenCurrencyDds = new Map();
  const currenciesOut = [];

  for (const cfg of PHASE1_CURRENCIES) {
    const bEn = baseEn[cfg.id];
    const bEs = baseEs[cfg.id];
    if (!bEn) {
      console.warn(`   [warn] Currency not found in base_items: ${cfg.id}`);
      continue;
    }
    const dds = bEn.visual_identity?.dds_file || '';
    const iconFile = safeFileName(dds);
    const iconRel = `icons/currency/${iconFile}`;
    if (dds && !seenCurrencyDds.has(dds)) {
      seenCurrencyDds.set(dds, iconRel);
      spriteTasks.push({ dds, dest: path.join(ICONS_DIR, 'currency', iconFile), kind: 'currency' });
    }
    currenciesOut.push({
      id: cfg.id,
      key: cfg.key,
      family: cfg.family,
      tier: cfg.tier,
      group: cfg.group,
      minModLevel: cfg.minModLevel,
      name: {
        en: sanitizePoE2Text(bEn.name),
        es: sanitizePoE2Text(bEs?.name || bEn.name),
      },
      description: {
        en: sanitizePoE2Text(bEn.properties?.description || ''),
        es: sanitizePoE2Text(bEs?.properties?.description || bEn.properties?.description || ''),
      },
      icon: seenCurrencyDds.get(dds) || iconRel,
      remoteIcon: dds ? buildRemotePngUrl(dds) : undefined,
    });
  }

  console.log(`   Found ${currenciesOut.length} Phase 1 currencies (${seenCurrencyDds.size} unique official sprites).`);

  console.log('4) Filtering craftable bases & chunking by class…');
  const allBasesById = Object.entries(baseEn);
  const classManifest = [];
  const globalTags = new Set();
  const globalStatIds = new Set();
  const seenBaseDds = new Map();
  let totalBases = 0;

  for (const cls of CLASS_CONFIG) {
    const bases = [];
    const classTags = new Set();
    const classStatIds = new Set();
    const implicitMods = {};

    const classUsedFileNames = new Map();
    for (const [id, bEn] of allBasesById) {
      if (bEn.release_state !== 'released') continue;
      if (bEn.item_class !== cls.itemClass) continue;
      if (bEn.domain !== cls.domain) continue;
      if (EXCLUDE_BASE_REGEX.test(id)) continue;
      if (!bEn.name) continue;

      const bEs = baseEs[id];
      const dds = bEn.visual_identity?.dds_file || '';
      const iconFile = safeFileName(dds, classUsedFileNames);
      const iconRel = `icons/bases/${cls.slug}/${iconFile}`;
      if (dds && !seenBaseDds.has(dds)) {
        seenBaseDds.set(dds, iconRel);
        spriteTasks.push({ dds, dest: path.join(ICONS_DIR, 'bases', cls.slug, iconFile), kind: 'base' });
      }

      const tags = (bEn.tags || []).filter((t) => t !== 'default');
      for (const t of tags) classTags.add(t);

      const imps = (bEn.implicits || []).filter((mid) => modsEn[mid] && modsEn[mid].text);
      for (const mid of imps) {
        const mEn = modsEn[mid];
        const mEs = modsEs[mid];
        implicitMods[mid] = compactMod(mid, mEn, mEs, []);
        for (const st of mEn.stats || []) classStatIds.add(st.id);
      }

      bases.push({
        id,
        classSlug: cls.slug,
        itemClass: cls.itemClass,
        name: {
          en: sanitizePoE2Text(bEn.name),
          es: sanitizePoE2Text(bEs?.name || bEn.name),
        },
        tags,
        props: bEn.properties || {},
        implicits: imps,
        reqs: {
          level: bEn.requirements?.level || 0,
          str: bEn.requirements?.strength || 0,
          dex: bEn.requirements?.dexterity || 0,
          int: bEn.requirements?.intelligence || 0,
        },
        dropLevel: bEn.drop_level || 1,
        maxSockets: cls.sockets,
        icon: seenBaseDds.get(dds) || iconRel,
        remoteIcon: dds ? buildRemotePngUrl(dds) : undefined,
      });
    }

    bases.sort((a, b) => a.dropLevel - b.dropLevel || a.name.en.localeCompare(b.name.en));
    totalBases += bases.length;

    // Collect eligible prefix/suffix mods for this class
    const modsOut = {};
    const targetDomain = cls.domain; // 'misc' for Jewel, 'item' for everything else
    for (const [modId, mEn] of Object.entries(modsEn)) {
      if (mEn.domain !== targetDomain) continue;
      if (mEn.generation_type !== 'prefix' && mEn.generation_type !== 'suffix') continue;
      const pruned = pruneWeightsForTags(mEn.spawn_weights, classTags);
      if (!hasPositiveWeightForAnyBase(pruned, bases)) continue;
      // Also include any tags added by the mod itself so future cross-tag checks stay complete
      const cm = compactMod(modId, mEn, modsEs[modId], pruned);
      modsOut[modId] = cm;
      for (const st of cm.stats) classStatIds.add(st.id);
      for (const t of cm.modTags) globalTags.add(t);
    }

    for (const sid of classStatIds) globalStatIds.add(sid);

    const statsEn = buildStatIndexForIds(classStatIds, statsEnRaw, 'English');
    const statsEs = buildStatIndexForIds(classStatIds, statsEsRaw, 'Spanish');

    fs.writeFileSync(path.join(patchDir, 'bases', `${cls.slug}.json`), JSON.stringify({ bases, implicitMods }));
    fs.writeFileSync(path.join(patchDir, 'mods', `${cls.slug}.json`), JSON.stringify({ mods: modsOut }));
    fs.writeFileSync(path.join(patchDir, 'i18n', `stats.${cls.slug}.en.json`), JSON.stringify(statsEn));
    fs.writeFileSync(path.join(patchDir, 'i18n', `stats.${cls.slug}.es.json`), JSON.stringify(statsEs));

    classManifest.push({
      slug: cls.slug,
      itemClass: cls.itemClass,
      category: cls.category,
      label: { en: cls.labelEn, es: cls.labelEs },
      sockets: cls.sockets,
      affixLimits: cls.affixLimits,
      baseCount: bases.length,
      modCount: Object.keys(modsOut).length,
    });
    console.log(`   - ${cls.slug}: ${bases.length} bases, ${Object.keys(modsOut).length} mods`);
  }

  console.log('5) Extracting corrupted implicit pool…');
  const corruptedOut = {};
  const corrStatIds = new Set();
  for (const [modId, mEn] of Object.entries(modsEn)) {
    if (mEn.generation_type !== 'corrupted') continue;
    if (mEn.domain !== 'item' && mEn.domain !== 'misc') continue;
    if (!mEn.text && (!mEn.stats || mEn.stats.length === 0)) continue;
    const cm = compactMod(modId, mEn, modsEs[modId], (mEn.spawn_weights || []).map((sw) => ({ tag: sw.tag, w: sw.weight })));
    corruptedOut[modId] = cm;
    for (const st of cm.stats) corrStatIds.add(st.id);
  }
  const corrStatsEn = buildStatIndexForIds(corrStatIds, statsEnRaw, 'English');
  const corrStatsEs = buildStatIndexForIds(corrStatIds, statsEsRaw, 'Spanish');
  fs.writeFileSync(
    path.join(patchDir, 'corrupted.json'),
    JSON.stringify({ mods: corruptedOut, statsEn: corrStatsEn, statsEs: corrStatsEs }),
  );
  console.log(`   Corrupted mods: ${Object.keys(corruptedOut).length}`);

  const manifest = {
    patch,
    generatedAt: new Date().toISOString(),
    source: REPOE_BASE_URL,
    totalBases,
    classes: classManifest,
    currencies: currenciesOut,
    tags: [...globalTags].sort(),
  };

  fs.writeFileSync(path.join(patchDir, 'manifest.json'), JSON.stringify(manifest));
  fs.writeFileSync(path.join(DATA_DIR, 'latest.json'), JSON.stringify({ patch }));

  // ── Phase 2 datasets ──
  console.log('5b) Extracting Phase 2 data (Omens, Essences, Quality, Augments, Abyssal, Conquerors)…');
  for (const sub of ['omens', 'essences', 'quality', 'augments', 'leagues']) {
    fs.mkdirSync(path.join(ICONS_DIR, sub), { recursive: true });
  }

  const registerSprite = (folder, dds, seenMap, usedNames) => {
    if (!dds) return { icon: '', remoteIcon: undefined };
    if (seenMap.has(dds)) return { icon: seenMap.get(dds), remoteIcon: buildRemotePngUrl(dds) };
    const file = safeFileName(dds, usedNames);
    const rel = `icons/${folder}/${file}`;
    seenMap.set(dds, rel);
    spriteTasks.push({ dds, dest: path.join(ICONS_DIR, folder, file), kind: folder });
    return { icon: rel, remoteIcon: buildRemotePngUrl(dds) };
  };

  // Omens
  const seenOmenDds = new Map();
  const usedOmenNames = new Map();
  const omensOut = [];
  for (const cfg of PHASE2_OMENS) {
    const bEn = baseEn[cfg.id];
    const bEs = baseEs[cfg.id];
    if (!bEn) continue;
    const { icon, remoteIcon } = registerSprite('omens', bEn.visual_identity?.dds_file || '', seenOmenDds, usedOmenNames);
    omensOut.push({
      id: cfg.id,
      key: cfg.key,
      group: cfg.group,
      name: { en: sanitizePoE2Text(bEn.name), es: sanitizePoE2Text(bEs?.name || bEn.name) },
      description: {
        en: sanitizePoE2Text(bEn.properties?.description || ''),
        es: sanitizePoE2Text(bEs?.properties?.description || bEn.properties?.description || ''),
      },
      icon,
      remoteIcon,
    });
  }

  // Essences (exact 84 PoE 2 Essences, excluding Glyphic Fossil)
  const seenEssDds = new Map();
  const usedEssNames = new Map();
  const essencesOut = [];
  const essIdList = Object.keys(baseEn).filter((id) => {
    const b = baseEn[id];
    if (b.item_class !== 'StackableCurrency' || b.release_state !== 'released') return false;
    if (/DelveCrafting/i.test(id)) return false;
    return /^Metadata\/Items\/Currency\/(CurrencyLesserEssence|CurrencyEssence|CurrencyGreaterEssence|CurrencyPerfectEssence|CurrencyCorruptedEssence|CurrencyConquerors.*Essence)/.test(id);
  });
  for (const id of essIdList) {
    const bEn = baseEn[id];
    const bEs = baseEs[id];
    let tier = 'regular';
    let familyKey = id.replace(/^Metadata\/Items\/Currency\//, '');
    if (familyKey.startsWith('CurrencyLesserEssence')) {
      tier = 'lesser';
      familyKey = familyKey.slice('CurrencyLesserEssence'.length);
    } else if (familyKey.startsWith('CurrencyGreaterEssence')) {
      tier = 'greater';
      familyKey = familyKey.slice('CurrencyGreaterEssence'.length);
    } else if (familyKey.startsWith('CurrencyPerfectEssence')) {
      tier = 'perfect';
      familyKey = familyKey.slice('CurrencyPerfectEssence'.length);
    } else if (familyKey.startsWith('CurrencyCorruptedEssence')) {
      tier = 'corrupted';
      familyKey = familyKey.slice('CurrencyCorruptedEssence'.length);
    } else if (familyKey.startsWith('CurrencyConquerors')) {
      tier = 'corrupted';
      familyKey = familyKey.slice('CurrencyConquerors'.length);
    } else if (familyKey.startsWith('CurrencyEssence')) {
      tier = 'regular';
      familyKey = familyKey.slice('CurrencyEssence'.length);
    }
    const mode = tier === 'perfect' || tier === 'corrupted' ? 'reroll_rare' : 'upgrade_magic';
    const { icon, remoteIcon } = registerSprite('essences', bEn.visual_identity?.dds_file || '', seenEssDds, usedEssNames);
    essencesOut.push({
      id,
      key: `ess_${tier}_${familyKey.toLowerCase()}`,
      familyKey: familyKey.toLowerCase(),
      tier,
      mode,
      name: { en: sanitizePoE2Text(bEn.name), es: sanitizePoE2Text(bEs?.name || bEn.name) },
      description: {
        en: sanitizePoE2Text(bEn.properties?.description || ''),
        es: sanitizePoE2Text(bEs?.properties?.description || bEn.properties?.description || ''),
      },
      icon,
      remoteIcon,
    });
  }

  // Quality & Catalysts & Artificer
  const seenQualDds = new Map();
  const usedQualNames = new Map();
  const qualityOut = [];
  for (const cfg of PHASE2_QUALITY_CURRENCIES) {
    const bEn = baseEn[cfg.id];
    const bEs = baseEs[cfg.id];
    if (!bEn) continue;
    const { icon, remoteIcon } = registerSprite('quality', bEn.visual_identity?.dds_file || '', seenQualDds, usedQualNames);
    qualityOut.push({
      id: cfg.id,
      key: cfg.key,
      kind: cfg.kind,
      catalystType: cfg.catalystType,
      name: { en: sanitizePoE2Text(bEn.name), es: sanitizePoE2Text(bEs?.name || bEn.name) },
      description: {
        en: sanitizePoE2Text(bEn.properties?.description || ''),
        es: sanitizePoE2Text(bEs?.properties?.description || bEn.properties?.description || ''),
      },
      icon,
      remoteIcon,
    });
  }

  // Augments (Runes & Soul Cores)
  const extractNumbers = (lines) => {
    const nums = [];
    for (const ln of lines || []) {
      const clean = sanitizePoE2Text(ln);
      const matches = clean.match(/-?\d+(?:\.\d+)?/g);
      if (matches) {
        for (const m of matches) nums.push(Number(m));
      }
    }
    return nums;
  };

  const seenAugDds = new Map();
  const usedAugNames = new Map();
  const augmentsOut = [];
  for (const [id, aEn] of Object.entries(augmentsEn)) {
    if (aEn.type_id !== 'Rune' && aEn.type_id !== 'SoulCore') continue;
    const bEn = baseEn[id];
    if (!bEn || bEn.release_state !== 'released') continue;
    const bEs = baseEs[id];
    const aEs = augmentsEs[id];
    const { icon, remoteIcon } = registerSprite('augments', bEn.visual_identity?.dds_file || '', seenAugDds, usedAugNames);
    const effects = [];
    for (const [catKey, catEn] of Object.entries(aEn.categories || {})) {
      const catEs = aEs?.categories?.[catKey];
      const textEn = (catEn.stat_text || []).map(sanitizePoE2Text).filter(Boolean);
      const textEs = ((catEs?.stat_text) || catEn.stat_text || []).map(sanitizePoE2Text).filter(Boolean);
      const nums = extractNumbers(textEn);
      const stats = (catEn.stats || []).map((s, idx) => ({
        id: s.id,
        value: nums[idx] ?? 0,
        local: Boolean(s.local || s.id.startsWith('local_')),
      }));
      const targets = Array.isArray(catEn.target)
        ? catEn.target.map(sanitizePoE2Text)
        : catEn.target
        ? [sanitizePoE2Text(catEn.target)]
        : [catKey];
      effects.push({
        categoryKey: catKey,
        targets,
        text: { en: textEn, es: textEs },
        stats,
      });
    }
    if (effects.length === 0) continue;
    augmentsOut.push({
      id,
      kind: aEn.type_id === 'Rune' ? 'rune' : 'soulcore',
      reqLevel: aEn.required_level || 0,
      name: { en: sanitizePoE2Text(bEn.name), es: sanitizePoE2Text(bEs?.name || bEn.name) },
      icon,
      remoteIcon,
      effects,
    });
  }
  augmentsOut.sort((a, b) => a.kind.localeCompare(b.kind) || a.reqLevel - b.reqLevel || a.name.en.localeCompare(b.name.en));

  // League Items (Abyssal 0.3.0 + Conquerors 1.0)
  const seenLeagueDds = new Map();
  const usedLeagueNames = new Map();
  const leagueItemsOut = [];
  for (const cfg of PHASE2_ABYSSAL_BONES) {
    const bEn = baseEn[cfg.id];
    const bEs = baseEs[cfg.id];
    if (!bEn) continue;
    const { icon, remoteIcon } = registerSprite('leagues', bEn.visual_identity?.dds_file || '', seenLeagueDds, usedLeagueNames);
    leagueItemsOut.push({
      id: cfg.id,
      key: cfg.key,
      league: 'abyssal',
      action: 'desecrate',
      targetSlot: cfg.targetSlot,
      minModLevel: cfg.minModLevel,
      name: { en: sanitizePoE2Text(bEn.name), es: sanitizePoE2Text(bEs?.name || bEn.name) },
      description: {
        en: sanitizePoE2Text(bEn.properties?.description || ''),
        es: sanitizePoE2Text(bEs?.properties?.description || bEn.properties?.description || ''),
      },
      icon,
      remoteIcon,
    });
  }
  for (const cfg of PHASE2_CONQUERORS_ITEMS) {
    const bEn = baseEn[cfg.id];
    const bEs = baseEs[cfg.id];
    if (!bEn) continue;
    const { icon, remoteIcon } = registerSprite('leagues', bEn.visual_identity?.dds_file || '', seenLeagueDds, usedLeagueNames);
    leagueItemsOut.push({
      id: cfg.id,
      key: cfg.key,
      league: 'conquerors',
      action: cfg.action,
      targetSlot: cfg.targetSlot,
      minModLevel: cfg.minModLevel,
      bossTag: cfg.bossTag,
      name: { en: sanitizePoE2Text(bEn.name), es: sanitizePoE2Text(bEs?.name || bEn.name) },
      description: {
        en: sanitizePoE2Text(bEn.properties?.description || ''),
        es: sanitizePoE2Text(bEs?.properties?.description || bEn.properties?.description || ''),
      },
      icon,
      remoteIcon,
    });
  }

  // Phase 2 Special Mod Pools (Desecrated, Conquerors, Essence Specials)
  const p2StatIds = new Set();
  const desecratedModsOut = {};
  for (const [modId, mEn] of Object.entries(modsEn)) {
    if (mEn.domain !== 'desecrated') continue;
    if (mEn.generation_type !== 'prefix' && mEn.generation_type !== 'suffix') continue;
    if (!mEn.text) continue;
    const sw = (mEn.spawn_weights || []).filter((s) => s.weight > 0);
    if (sw.length === 0) continue;
    if (sw.every((s) => s.tag === 'map' || s.tag.includes('radius_jewel'))) continue;
    const cm = compactMod(modId, mEn, modsEs[modId], (mEn.spawn_weights || []).map((s) => ({ tag: s.tag, w: s.weight })));
    desecratedModsOut[modId] = cm;
    for (const st of cm.stats) p2StatIds.add(st.id);
  }

  const conquerorsModsOut = {};
  for (const [modId, mEn] of Object.entries(modsEn)) {
    if (mEn.domain !== 'conquerors') continue;
    if (!mEn.text) continue;
    const sw = (mEn.spawn_weights || []).filter((s) => s.weight > 0);
    if (sw.length === 0) continue;
    const cm = compactMod(modId, mEn, modsEs[modId], (mEn.spawn_weights || []).map((s) => ({ tag: s.tag, w: s.weight })));
    conquerorsModsOut[modId] = cm;
    for (const st of cm.stats) p2StatIds.add(st.id);
  }

  const essenceSpecialModsOut = {};
  const specialEssModIds = [
    'EssenceLocalRuneAndSoulCoreEffect1',
    'EssenceCorruptForTwoEnchantments1',
    'EssenceAbyssPrefix',
    'EssenceAbyssSuffix',
    'EssenceBreach',
    'EssenceVampireCorruptedBloodWithEmpoweredSpells1',
    'EssenceVampireCorruptedBloodWithCriticalHits1',
    'HandWrapsEssenceLocalRuneAndSoulCoreEffect1',
  ];
  for (const modId of specialEssModIds) {
    const mEn = modsEn[modId];
    if (!mEn) continue;
    const cm = compactMod(modId, mEn, modsEs[modId], [{ tag: 'default', w: 1 }]);
    essenceSpecialModsOut[modId] = cm;
    for (const st of cm.stats) p2StatIds.add(st.id);
  }

  const p2StatsEn = buildStatIndexForIds(p2StatIds, statsEnRaw, 'English');
  const p2StatsEs = buildStatIndexForIds(p2StatIds, statsEsRaw, 'Spanish');

  fs.writeFileSync(
    path.join(patchDir, 'phase2.json'),
    JSON.stringify({
      omens: omensOut,
      essences: essencesOut,
      qualityCurrencies: qualityOut,
      augments: augmentsOut,
      leagueItems: leagueItemsOut,
      desecratedMods: desecratedModsOut,
      conquerorsMods: conquerorsModsOut,
      essenceSpecialMods: essenceSpecialModsOut,
      statsEn: p2StatsEn,
      statsEs: p2StatsEs,
    }),
  );
  console.log(
    `   Phase 2: ${omensOut.length} omens, ${essencesOut.length} essences, ${qualityOut.length} quality/catalysts, ${augmentsOut.length} augments, ${leagueItemsOut.length} league items, ${Object.keys(desecratedModsOut).length} desecrated mods, ${Object.keys(conquerorsModsOut).length} conqueror mods.`,
  );

  // Build compact real fixture for fast unit tests (Body Armour subset)
  const baBasesRaw = JSON.parse(fs.readFileSync(path.join(patchDir, 'bases/body-armour.json'), 'utf8'));
  const baModsRaw = JSON.parse(fs.readFileSync(path.join(patchDir, 'mods/body-armour.json'), 'utf8'));
  const baStatsEnRaw = JSON.parse(fs.readFileSync(path.join(patchDir, 'i18n/stats.body-armour.en.json'), 'utf8'));
  const baStatsEsRaw = JSON.parse(fs.readFileSync(path.join(patchDir, 'i18n/stats.body-armour.es.json'), 'utf8'));

  const pickFamilies = new Set([
    'IncreasedLife',
    'LocalIncreasedPhysicalDamageReductionRating',
    'LocalIncreasedPhysicalDamageReductionRatingPercent',
    'FireResistance',
    'ColdResistance',
    'LightningResistance',
    'ChaosResistance',
    'Strength',
    'IncreasedSpirit',
    'LifeRegeneration',
    'StunThreshold',
  ]);
  const fixtureMods = {};
  const fixStatIds = new Set();
  for (const [id, m] of Object.entries(baModsRaw.mods)) {
    if (pickFamilies.has(m.family) || m.groups.some((g) => pickFamilies.has(g))) {
      fixtureMods[id] = m;
      for (const s of m.stats) fixStatIds.add(s.id);
    }
  }
  const fixStatsEn = {};
  const fixStatsEs = {};
  for (const [k, v] of Object.entries(baStatsEnRaw)) {
    if (v.ids.some((id) => fixStatIds.has(id))) fixStatsEn[k] = v;
  }
  for (const [k, v] of Object.entries(baStatsEsRaw)) {
    if (v.ids.some((id) => fixStatIds.has(id))) fixStatsEs[k] = v;
  }
  const strBase = baBasesRaw.bases.find((b) => b.tags.includes('str_armour') && b.dropLevel >= 30) || baBasesRaw.bases[0];
  fs.writeFileSync(
    path.join(FIXTURE_DIR, 'body-armour-fixture.json'),
    JSON.stringify({
      patch,
      base: strBase,
      mods: fixtureMods,
      statsEn: fixStatsEn,
      statsEs: fixStatsEs,
      corruptedMods: Object.fromEntries(Object.entries(corruptedOut).slice(0, 12)),
    }),
  );

  if (!skipIcons) {
    console.log(`6) Downloading ${spriteTasks.length} official PNG sprites (concurrency 16)…`);
    const results = await runPool(spriteTasks, 16, (t) => downloadSprite(t.dds, t.dest));
    const ok = results.filter((r) => r.ok).length;
    const ggpk = results.filter((r) => r.source === 'ggpk').length;
    const failed = results.filter((r) => !r.ok);
    const currFailed = spriteTasks.filter((t, i) => t.kind === 'currency' && !results[i].ok);
    console.log(`   Sprites OK: ${ok}/${spriteTasks.length} (ggpk fallback: ${ggpk}, failed: ${failed.length})`);
    if (currFailed.length > 0) {
      console.error('   FAILED currency sprites:', currFailed.map((f) => f.dds));
    }
    if (failed.length > 0) {
      console.log('   Sample failed base sprites:', failed.slice(0, 10).map((f) => f.ddsFile));
    }
  } else {
    console.log('6) Skipping icon downloads (--skip-icons).');
  }

  console.log(`\nSync complete for PoE2 patch ${patch}: ${classManifest.length} classes, ${totalBases} bases, ${currenciesOut.length} currencies.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
