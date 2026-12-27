# Architecture — PoE2 Craft Bench

Ver diseño completo en [replica/architecture.md](file:///C:/Users/rocke/Documents/Proyectos%20Antigravity/Path%20of%20Exile%202%20Crafting%20App/replica/architecture.md) y contrato de temas en [docs/THEMES.md](file:///C:/Users/rocke/Documents/Proyectos%20Antigravity/Path%20of%20Exile%202%20Crafting%20App/docs/THEMES.md).

## Capas

1. **Datos (`scripts/sync-repoe.mjs` → `public/data/<patch>/` + `public/icons/`)**:
   - Descarga RePoE PoE 2 (`1.0.1.2.2`), filtra equipables crafteables (`Jewel` con `domain: 'misc'`; resto con `domain: 'item'`), excluye variantes únicas/legacy.
   - Divide en ficheros ligeros por clase (`bases/`, `mods/`, `i18n/stats.*.en.json`, `i18n/stats.*.es.json`) + `corrupted.json` + `phase2.json` + `manifest.json`.
   - `phase2.json` (~765 KB): 27 Omens de Ritual, 84 Essences (excluido Glyphic Fossil), 30 monedas de Calidad/Catalizadores/Artificer, 278 Runas y Soul Cores (`augments.min.json` EN/ES), 28 ítems de Liga (11 huesos Abyssal 0.3.0 + 17 ítems Conquerors 1.0), 324 mods Profanados (`desecrated`) y 71 mods Conquerors.
   - Descarga 977 sprites PNG oficiales en `public/icons/{currency,bases,omens,essences,quality,augments,leagues}/` con validación de cabecera PNG y fallback `image.ggpk.exposed/poe2/`.
2. **Núcleo puro (`src/lib/`)**:
   - `data/`: `loadManifest()`, `loadClass(slug)`, `loadCorrupted()`, `loadPhase2()`, `buildAllModsLookup()` con caché en memoria y `import.meta.env.BASE_URL`, más `base-filter.ts` (filtrado puro de bases por texto EN/ES, categorías, subfiltros de defensa Armour/Evasion/ES/Híbridas/Runeforged y `iLvl <= actual`) y `base-stats.ts` (badges puros con nombres completos localizados y color semántico por estadística sin abreviaturas).
   - `i18n-data/`: `renderMod`, `renderModInlineTokens`, `renderModRange`, sanitización de markup PoE 2 y `index_handlers`.
   - `engine/`: `rng.ts` (Mulberry32 serializable), `rare-names.ts` (generador determinista de nombres raros estilo PoE 2), `currency-rules.ts`, `community-weights.ts`, `tiers.ts`, `pool.ts` (primer tag coincidente, `allowFullSideIfRemovable`, filtro `homogenising` y boost por catalizador), `stats.ts` (defensas, DPS, calidad, Runas/Soul Cores y resumen de resistencias), `omens.ts` (exclusiones mutuas, Whittling con empates/fracturados, Annul/Erasure/Crystallisation/Homogenising), `currency.ts`, `essences.ts`, `augments-quality.ts`, `leagues.ts` (Well of Souls + Forgemarks/Bloodvials).
   - `preview/`: `risk.ts` (`previewCurrency` y `previewTool` deterministas sin RNG: alertas de mod favorito, `SE ELIMINARÁ ESTE` en Whittling, línea fantasma de Esencias, targets de Forgemark/Bloodvial, Vaal sin % inventados).
   - `io/`: `item-parser.ts` (parser/exportador EN/ES para `Ctrl+C` y `Ctrl+Alt+C` conservando `item.name` en objetos Raros, importación parcial y lista de líneas sin resolver + export/import JSON de proyecto).
   - `feedback.ts`: integración pura con Web3Forms (`POST https://api.web3forms.com/submit`), lectura de `VITE_WEB3FORMS_KEY` con fallback embebido, validación de longitud (10–2000), honeypot `botcheck`, serialización transparente del contexto técnico y enfriamiento local de 30 s (`feedback.test.ts`).
   - `craft-advisor.ts`: asistente determinista local alimentado por RePoE (`diagnoseItem`, `planCraftFromScratch`, `analyzeNextSteps`, `evaluateStepBreakEven`, `collectRelevantPriceTools`, `resolveStepHighlightTargets`, `isStepAutoCompleted`, `detectRouteDeviation`, `adaptRouteFromCurrentItem`): `ilvl` óptimo y reducción de pool, anatomía de mods (`Fractured`, `Desecrated`, `CoW`, esencias compatibles, calidad/engarces y paso `Vaal Orb` terminal), 2–3 rutas diferenciadas (Recomendada / Económica / Endgame) con objetivos accionables `highlightTargets` dinámicos por paso (Esencia exacta/tier, Orbe + Omen con apagado automático del Omen activo, hueso compatible, filtro dinámico de Calidad/Engarces/Runas), puntos de corte temprano (*bail-out*), coste medio por paso (`E = 1/p`), detección no bloqueante de desvíos (`on_track` / `harmless_out_of_order` / `deviated` / `corrupted_terminal`), adaptación dinámica de ruta con pasos de recuperación (*Erasure*, *Whittling + Chaos*, *Bail-out*), y recomendaciones de siguiente paso (`craft-advisor.test.ts`).
3. **Estado (`src/store/`)**:
   - `useBench.ts` (persistido en `localStorage` bajo `poe2bench:v1`, versión 3): settings (`langMode` independiente `'en' | 'es'` con `'en'` por defecto y migración automática de `'es-ui_en-data' -> 'es'`), item (con `name` editable en Raros), history/historyEntries (≤200), cursor, spent, rngState, mirrors (≤20), activeOmens, pinnedOmens, checkpoints (≤30), más `captureTutorialSnapshot` / `restoreTutorialSnapshot`.
   - `useUI.ts` (efímero): `trayTab`, heldTool, draggingTool, hoveredTool, isOverAltar, modales (`WellOfSoulsModal`, `ImportExportModal`, `FeedbackModal`, `CraftAdvisorModal`, `TargetModPickerModal`), `practicePlan` (checklist plegable con paso activo, salto a `CurrencyTray` vía `trayJumpRequest`, detección de desvíos y adaptación dinámica), `historyDrawerTab`, `modHighlights` acumulativos (`new` / `changed`), estado del tutorial principal (`tutorial`, `pendingRestoreSnapshot`), estado del mini-tutorial independiente de Craft Advisor (`advisorTutorial`) y swUpdateReady.
4. **Temas (`src/themes/`)**:
   - Auto-descubiertos vía `import.meta.glob('./*/theme.ts')`, excluyendo `_template`.
   - Cada tema aporta tokens + fuentes + `Preview` (con `loading="lazy" decoding="async"`) + 5 componentes arquitectónicos propios (`PanelFrame`, `AltarStage`, `Heading`, `DragTrail`, `DangerBanner`) + escenario comprimido `public/themes/<id>/stage.jpeg` (1920×1080 progresivo, ~200–350 KB) precargado en segundo plano por `preloadThemeStages` (`requestIdleCallback`).
   - Fase 4 completa el catálogo final de **18 temas activos en 4 pestañas**: **Base** (3: `vaal-doryani`, `trial-sekhemas`, `arbiter-of-ash`), **Facciones y Mecánicas** (5: `caos-biologico`, `ezomyte-forge`, `delirium`, `ritual-freythorn`, `kalguur-expedition`), **Ligas de PoE 2** (3: `rise-of-abyssal`, `conquerors-wraeclast`, `dawn-of-the-hunt`), **Jefes y Campaña** (7: `xesht`, `act1-geonor`, `act2-jamanra`, `act3-doryani`, `act4-tavakai`, `act5-lumerius`, `act6-the-beast`).
5. **Módulos de Fase 4 (`src/features/`)**:
   - `montecarlo/`: motor puro `simulator.ts` (reutiliza `computeModPool` y `buildTierLookup` en solo lectura sin alterar `src/lib/**`), `monteCarlo.worker.ts` (Web Worker por lotes con fallback `rAF`), `runAsync.ts` y `simulator.test.ts`.
   - `comparison/`: comparador puro `diffItems.ts` (clasificación `added`/`removed`/`rerolled`/`unchanged`, deltas de DPS/defensas/resistencias y veredicto de poder) y `diffItems.test.ts`.
   - `tutorial/`: máquina de estados del tutorial principal `tutorialMachine.ts` (14 pasos interactivos con paso breve único señalando el botón de `Craft Advisor`, sin entrar en el modal, persistencia `poe2_bench_tutorial_seen` y snapshot de pieza) + mini-tutorial independiente `advisorTutorialMachine.ts` (4 pasos dentro de `CraftAdvisorModal`, clave propia `poe2_bench_advisor_tutorial_seen`, exclusión mutua estricta si el tutorial principal está activo, aviso apuntando al botón dorado `?` del modal al pulsar `Skip`, reapertura desde `?` y cierre limpio al cerrar el modal) + tests `tutorialMachine.test.ts` y `advisorTutorialMachine.test.ts`.
6. **Interfaz (`src/ui/`)**:
   - Mesa fija simétrica en 3 columnas (≥ 1280 px, centrado exacto al 50% vía `--col-side`): `TopBar` (selector independiente `EN`/`ES` + botón dorado `?`) | `CurrencyTray` (5 pestañas AA) | `AltarWorkbench` (`ItemCard` con cabecera Rare de 2 líneas, barra de log + botón `Ver Comparativa`, `MirrorShelf`) | `ModPoolInspector` (con panel colapsable `MonteCarloSimulator` en la base).
   - `TutorialWelcomeModal` (primera entrada en inglés por defecto con selector rápido `English`/`Español`) y `TutorialOverlay` (recorte spotlight 100 % clicable, anillo dorado `#f0c05a` y flecha SVG rebotando GPU-only).
   - Modales pesados (`AppearanceModal`, `ImportExportModal`, `FeedbackModal`, `CraftAdvisorModal`, `CraftHistoryComparison`) cargados vía `React.lazy` + `Suspense` y vendor chunks divididos en `vite.config.ts`.
   - `HistoryDrawer` deslizable con pestañas `Historial` y `Checkpoints` + acceso directo a `CraftHistoryComparison`.
   - `DragLayer` gestiona pointer drag & drop a 60 FPS sin re-renders por frame.

## Verificación

- `npm run check:locales` + `src/i18n/i18n.test.ts`
- `src/lib/**/*.test.ts` (render, pool, stats, currency, preview)
- `src/store/useBench.test.ts`
- `src/themes/themes.contract.test.ts` (cero imports prohibidos, 5 componentes distintos por tema)
- `npm run build` (TypeScript strict + Vite + Workbox PWA)
