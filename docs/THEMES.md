# Contrato de temas (`ThemeDefinition`)

Un tema es una **carpeta** en `src/themes/<id>/`. El núcleo la descubre sola con `import.meta.glob('./*/theme.ts')` y la carga en diferido (code-split). Añadir un tema **no toca** ningún fichero fuera de su carpeta salvo las claves i18n de su nombre.

## Qué puede y qué no puede hacer un tema

- Puede: definir tokens, fuentes, y **5 componentes estructurales** que sustituyen la arquitectura visual.
- No puede: importar nada de `src/lib/engine`, `src/lib/preview` ni del store. Recibe todo por props. Un test (`themes.contract.test.ts`) falla si algún fichero de `src/themes/**` importa esos módulos.

## Interfaz

```ts
// src/themes/contract.ts
export type ThemeCategory = 'base' | 'factions' | 'leagues' | 'bosses';

export interface ThemeDefinition {
  id: string;                         // = nombre de carpeta, kebab-case
  category: ThemeCategory;            // pestaña del modal Apariencia
  nameKey: TranslationKey;            // p.ej. 'themes.vaal.name' (en.ts y es.ts)
  taglineKey: TranslationKey;
  status: 'ready' | 'soon';           // 'soon' → tarjeta visible pero no seleccionable
  tokens: ThemeTokens;                // roles de color, radios, sombras, motion (ver tokens.<id>.json)
  fonts: { display: FontFace[]; body: FontFace[] };   // ficheros en public/fonts/
  Preview: ComponentType<{ reduced: boolean }>;       // miniatura 240×135 para la tarjeta
  components: {
    PanelFrame:   ComponentType<PanelFrameProps>;     // marco de las 3 columnas y de la TopBar
    AltarStage:   ComponentType<AltarStageProps>;     // fondo + pedestal tras la tarjeta del ítem
    Heading:      ComponentType<HeadingProps>;        // encabezados de panel/sección
    DragTrail:    ComponentType<DragTrailProps>;      // estela del orbe arrastrado
    DangerBanner: ComponentType<DangerBannerProps>;   // alertas: favorito en riesgo, terminal, ilegal
  };
  budget: { particles: number; reducedParticles: number }; // Modo Rendimiento usa reducedParticles
}

export interface PanelFrameProps   { region: 'top' | 'left' | 'center' | 'right'; titleKey?: TranslationKey; children: ReactNode; }
export interface AltarStageProps   { state: 'idle' | 'valid-target' | 'illegal-target' | 'applying' | 'corrupted'; reduced: boolean; children: ReactNode; }
export interface HeadingProps      { level: 1 | 2 | 3; children: ReactNode; }
export interface DragTrailProps    { getPointer: () => { x: number; y: number }; active: boolean; tone: 'neutral' | 'valid' | 'danger'; reduced: boolean; }
export interface DangerBannerProps { tone: 'favorite-risk' | 'terminal' | 'illegal'; message: string; probability?: string; }
```

`ItemCard` **no** es tematizable: imita la tarjeta del juego y debe ser igual en todos los temas (legibilidad de reglas). El tema solo la enmarca vía `AltarStage`.

## Reglas obligatorias

1. **Arquitectura, no paleta**: cada tema aporta sus 5 componentes propios (`PanelFrame`, `AltarStage`, `Heading`, `DragTrail`, `DangerBanner`) + `Preview`. Reutilizar los de otro tema está prohibido (test: componentes distintos por identidad).
2. **Ilustración de escenario y ornamentos**: cada tema puede aportar oficialmente su propia ilustración de escenario arquitectónico en `public/themes/<id>/stage.{jpeg,jpg,png,webp}` (resuelta automáticamente con `getThemeStageUrl(id)` respetando `import.meta.env.BASE_URL` y precacheada por la PWA). Los marcos, esquinas ornamentales, encabezados, halos reactivos y partículas siguen implementándose como componentes propios en SVG/CSS/Canvas. Los únicos sprites extraídos de GGG son currencies y bases.
3. **Movimiento**: toda animación continua respeta `reduced` (= Modo Rendimiento **o** `prefers-reduced-motion`). En `reduced`: sin rotaciones continuas, partículas ≤ `budget.reducedParticles`, transiciones ≤ 150 ms. La arquitectura (marcos, pedestal) se mantiene.
4. **Contraste**: `tokens` pasa `python contrast.py replica/design/tokens.<id>.json` con 0 fallos AA.
5. **Rendimiento**: `DragTrail` anima con `requestAnimationFrame` y `transform`/Canvas, nunca con estado React por frame.
6. **i18n**: todo texto visible del tema vía claves en `src/i18n/locales/{en,es}.ts`.

## Pasos para registrar un tema nuevo

1. Copiar `src/themes/_template/` a `src/themes/<id>/` y colocar la ilustración de escenario en `public/themes/<id>/stage.jpeg` (o `.png`/`.webp`/`.jpg`).
2. Rellenar `tokens.<id>.json` en `replica/design/` y ejecutar el checker de contraste.
3. Implementar los 5 componentes + `Preview` en la carpeta.
4. Exportar `export default theme satisfies ThemeDefinition` en `theme.ts`.
5. Añadir `themes.<id>.name` y `themes.<id>.tagline` a `en.ts` y `es.ts`.
6. `npm test` (contrato + i18n) y revisar el tema en 1920×1080 con Modo Rendimiento on/off.

## Catálogo completo (18 temas `ready` en 4 pestañas)

| pestaña (`category`) | ready | posteriores (soon) |
| --- | --- | --- |
| Base (`base`, 3) | `vaal-doryani`, `trial-sekhemas`, `arbiter-of-ash` | — |
| Facciones y Mecánicas (`factions`, 5) | `caos-biologico`, `ezomyte-forge`, `delirium`, `ritual-freythorn`, `kalguur-expedition` | — |
| Ligas de PoE 2 (`leagues`, 3) | `rise-of-abyssal`, `conquerors-wraeclast`, `dawn-of-the-hunt` | — |
| Jefes y Campaña (`bosses`, 7) | `xesht`, `act1-geonor`, `act2-jamanra`, `act3-doryani`, `act4-tavakai`, `act5-lumerius`, `act6-the-beast` | — |

Las tarjetas "soon" solo se muestran si existe su carpeta con `status: 'soon'`; no se inventan nombres en el núcleo. Todas las miniaturas `Preview.tsx` utilizan `loading="lazy" decoding="async"`, y `stage-assets.ts` precarga los 20 fondos `stage.jpeg` en segundo plano con baja prioridad (`requestIdleCallback`) tras el arranque de la UI.
