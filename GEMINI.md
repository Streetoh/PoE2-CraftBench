# PoE2 Craft Bench — Project Guide (`GEMINI.md`)

Mesa de trabajo interactiva de crafteo para Path of Exile 2 (PWA estática solo escritorio ≥ 1280 px, desplegable en GitHub Pages, 100% offline).

## Folder Map

```text
Path of Exile 2 Crafting App/
├── GEMINI.md                     # Este mapa vivo, comandos e invariantes
├── docs/
│   ├── ARCHITECTURE.md           # Arquitectura, flujo de datos, tokens y pruebas
│   └── THEMES.md                 # Contrato modular ThemeDefinition (catálogo de 18 temas únicos en 4 pestañas + marcos 9-slice)
├── replica/                      # Recon, arquitectura, features, tokens WCAG, build-log, test-plan, bugs
├── scripts/
│   ├── sync-config.mjs           # Configuración de clases, sockets, currencies y exclusiones
│   ├── sync-repoe.mjs            # Descarga/procesa RePoE PoE 2 + sprites PNG oficiales
│   ├── sync-fonts.mjs            # Descarga fuentes OFL (.woff2) para uso 100% offline
│   └── check-locales.mjs         # Gate de paridad i18n (en.ts ↔ es.ts)
├── public/
│   ├── data/<patch>/             # JSON troceados por clase + manifest.json + corrupted.json
│   ├── fonts/                    # Fuentes OFL autoalojadas (Cinzel, Marcellus, Cormorant Garamond, Alegreya Sans)
│   └── icons/                    # Sprites PNG oficiales descargados (currencies y bases)
└── src/
    ├── i18n/                     # Diccionarios tipados (en.ts, es.ts), useT (3 modos), i18n.test.ts
    ├── lib/
    │   ├── data/                 # Tipos y repositorio fetch con caché en memoria
    │   ├── engine/               # Motor determinista: rng, rules, weights, pool, tiers, stats, currency
    │   ├── preview/              # Motor de previsualización de riesgos (determinista, sin RNG)
    │   └── i18n-data/            # Renderizado de stats con index_handlers y fallback seguro
    ├── features/                 # Módulos Fase 4 puros (sin tocar src/lib/**): montecarlo/ (Worker) y comparison/
    ├── store/                    # Estado persistido (useBench.ts) y efímero (useUI.ts)
    ├── themes/                   # contract.ts, registry.ts, stage-assets.ts, frame-assets.ts, shared/OrnamentalFrameOverlay.tsx, 18 temas activos en 4 pestañas
    ├── styles/                   # tokens.css (ItemCard + layout --col-side) y base.css
    └── ui/                       # TopBar, BasePicker, CurrencyTray, AltarWorkbench, ItemCard, ModPoolInspector, MonteCarloSimulator, CraftHistoryComparison, DragLayer, AppearanceModal, MirrorShelf
```

## Exact Commands

- `npm run dev` — Servidor de desarrollo Vite (`http://localhost:5173`).
- `npm run build` — `tsc --noEmit && vite build` (incluye Service Worker PWA).
- `npm run preview` — Sirve `dist/` en local para probar build y modo offline.
- `npm test` — Suite Vitest (motor, preview, store, i18n, contrato de temas).
- `npm run check:locales` — Valida paridad exacta y cero cadenas vacías en `src/i18n/locales/`.
- `npm run sync:repoe` — Sincroniza datos oficiales PoE 2 de RePoE y sprites PNG locales.
- `npm run sync:fonts` — Descarga fuentes OFL locales en `public/fonts/`.

## Architectural Invariants

1. **Solo escritorio (≥ 1280 px):** Diseño panorámico de 3 columnas optimizado para 1920×1080 / segundo monitor. Sin layout móvil.
2. **Iconos oficiales estrictos:** Cero emojis o iconos inventados para currencies o bases. Todos los sprites se descargan en `public/icons/` desde RePoE (`image.ggpk.exposed` fallback). Greater/Perfect reutilizan el sprite base oficial con insignia `G` / `P`.
3. **Separación estricta lógica / UI:** `src/lib/**` es TypeScript puro sin React/DOM. `src/themes/**` no importa nada de `src/lib/engine`, `src/lib/preview` ni `src/store` (verificado por `themes.contract.test.ts`).
4. **Preview determinista sin RNG:** `previewCurrency` nunca consume RNG. `applyCurrency` es inmutable y consume el RNG serializado (`rngState`).
5. **Reglas clave Fase 1:**
   - Vaal Orb: nunca inventar porcentajes — listar resultados con `"probabilidad no publicada"`.
   - Divine Orb: solo mods explícitos no fracturados con rango (`max > min`), ignorando implícitos.
   - Chaos Orb preview en 6 afijos llenos (3P/3S o 2P/2S Jewel): nunca devolver pool vacío si el lado tiene ≥ 1 mod no fracturado borrable.
   - Fracturing Orb: Rare, ≥ 4 mods explícitos, y 0 mods ya fracturados (máx. 1).
   - Alchemy: Normal o Magic (en Magic elimina los mods existentes y genera 4).
   - Sockets por clase: 0 (Ring, Amulet, Belt, Quiver, Jewel), 2 (Body Armour, armas 2M), 1 (resto de armaduras, escudos, foco, armas 1M).
6. **Puerto reservado:** Nunca usar el puerto `3847` (reservado para MediaVault Aux).
7. **Sincronización automática de `github/` (sin publicar):** Tras cada cambio verificado en el proyecto, sincronizar siempre `src/`, `public/`, `docs/`, `scripts/` y los archivos raíz (`GEMINI.md`, `index.html`, `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`) dentro de `github/`, preservando intactos `github/.git/`, `github/.github/`, `github/README.md`, `github/.gitignore` y `github/.gitattributes`. Nunca hacer `git push` ni publicar: el usuario hace el publish manualmente.
8. **Texto de commit/PR en inglés tras sincronizar `github/`:** Siempre que se realicen cambios que se sincronicen en `github/`, incluir al final de la respuesta un **Summary** y una **Description** en inglés listos para copiar y pegar al publicar en GitHub.
