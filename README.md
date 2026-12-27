# PoE2 Craft Bench

Interactive offline-first desktop crafting workbench PWA for **Path of Exile 2** (RePoE `1.0.1.2.2`).

## Highlights

- **Full PoE 2 Crafting Engine:** Standard, Greater & Perfect Orbs, Ritual Omens, Essences, Quality/Catalysts, Runes & Soul Cores, Rise of the Abyssal (Well of Souls with full pool inspector), and Conquerors of Wraeclast (Forgemarks / Bloodvials).
- **Simple vs. Advanced Item View (`Alt`):** Clean no-`Alt` stat aggregation by `stat_id` and instant `Alt`-hold breakdown.
- **Ctrl+C / Ctrl+Alt+C Item Importer & Exporter:** Order-independent structural matcher (EN & ES) with post-import stat verification and diagnostic reporting.
- **Monte Carlo Simulator & Before/After Comparator:** Asynchronous Web Worker simulations (1,000–10,000 runs) and side-by-side / curtain craft diffing.
- **18 Custom Themes:** 4 categories with 9-slice HD ornamental frames, GPU-only animated border overlays, and Performance Mode.
- **3 Language Modes:** `Interfaz ES + Datos EN`, `Todo EN`, and `Todo ES`.

## Local Development

```bash
npm install
npm run dev
```

## Verification & Production Build

```bash
npm run check:locales
npm test
npm run build
```

## Deploy to GitHub Pages

This repository includes `.github/workflows/deploy.yml`, which automatically verifies locales, runs the full Vitest suite, builds the PWA with the repository's base path, and deploys `dist/` to GitHub Pages on every push to `main`.

1. Create a new GitHub repository and push the contents of this folder to `main`.
2. Open **Settings → Pages → Build and deployment** and set **Source** to **GitHub Actions**.
3. Push to `main` (or trigger **Actions → Deploy PoE2 Craft Bench to GitHub Pages → Run workflow**).
