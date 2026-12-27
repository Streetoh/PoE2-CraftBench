import fs from 'node:fs';
import path from 'node:path';

const OUT_DIR = path.resolve(process.cwd(), 'public/fonts');
fs.mkdirSync(OUT_DIR, { recursive: true });

// Google Fonts CSS2 endpoints requested with modern UA so woff2 is returned (latin + latin-ext).
const FAMILIES = [
  { name: 'Cinzel', query: 'Cinzel:wght@400;600;700' },
  { name: 'Marcellus', query: 'Marcellus' },
  { name: 'Cormorant Garamond', query: 'Cormorant+Garamond:wght@400;600;700' },
  { name: 'Alegreya Sans', query: 'Alegreya+Sans:wght@400;500;700' },
];

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

async function run() {
  const cssParts = ['/* Self-hosted OFL fonts for offline PWA */'];
  let fileIndex = 0;

  for (const fam of FAMILIES) {
    const url = `https://fonts.googleapis.com/css2?family=${fam.query}&display=swap`;
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!res.ok) {
      throw new Error(`Failed fetching CSS for ${fam.name}: ${res.status}`);
    }
    const css = await res.text();
    const blockRe = /\/\*\s*([^*]+?)\s*\*\/\s*@font-face\s*\{([^}]+)\}/g;
    let m;
    let count = 0;
    while ((m = blockRe.exec(css)) !== null) {
      const subset = m[1].trim();
      if (subset !== 'latin' && subset !== 'latin-ext') continue;
      const body = m[2];
      const urlMatch = body.match(/url\((https:\/\/[^)]+\.woff2)\)/);
      if (!urlMatch) continue;
      const remoteUrl = urlMatch[1];
      const weightMatch = body.match(/font-weight:\s*(\d+)/);
      const weight = weightMatch ? weightMatch[1] : '400';
      const safeName = fam.name.toLowerCase().replace(/\s+/g, '-');
      const localName = `${safeName}-${weight}-${subset}-${fileIndex++}.woff2`;
      const localPath = path.join(OUT_DIR, localName);

      const fontRes = await fetch(remoteUrl);
      if (!fontRes.ok) {
        throw new Error(`Failed downloading ${remoteUrl}: ${fontRes.status}`);
      }
      const buf = Buffer.from(await fontRes.arrayBuffer());
      fs.writeFileSync(localPath, buf);

      const rewritten = body.replace(remoteUrl, `./${localName}`);
      cssParts.push(`/* ${fam.name} ${weight} (${subset}) */\n@font-face {${rewritten}}`);
      count++;
    }
    console.log(`  ${fam.name}: ${count} woff2 files saved`);
  }

  fs.writeFileSync(path.join(OUT_DIR, 'fonts.css'), cssParts.join('\n\n') + '\n', 'utf8');
  console.log(`Done. Wrote ${path.join(OUT_DIR, 'fonts.css')}`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
