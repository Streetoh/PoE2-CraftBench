import type { ThemeDefinition } from '../contract';
import { XeshtPanelFrame } from './PanelFrame';
import { XeshtAltarStage } from './AltarStage';
import { XeshtHeading } from './Heading';
import { XeshtDragTrail } from './DragTrail';
import { XeshtDangerBanner } from './DangerBanner';
import { XeshtPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'xesht',
  category: 'bosses',
  nameKey: 'themes.xesht.name',
  taglineKey: 'themes.xesht.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#0a060f',
      surface: '#150d20',
      'surface-raised': '#211530',
      border: '#4a2d6b',
      'border-input': '#9166c4',
      text: '#eee4f7',
      'text-muted': '#baa1d1',
      accent: '#cc7eff',
      'on-accent': '#14061f',
      splinter: '#eab8ff',
      danger: '#ff6b8b',
      success: '#cc7eff',
      warning: '#f0ad58',
    },
    font: {
      display: "'Cinzel', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 0, md: 2, lg: 4 },
    shadow: {
      panel: 'inset 0 0 0 1px #4a2d6b, inset 0 2px 0 rgba(204,126,255,.3), 0 14px 36px rgba(0,0,0,.84)',
      'glow-accent': '0 0 22px rgba(204,126,255,.46)',
    },
    motion: {
      'rift-pulse': '3.2s',
      ease: 'cubic-bezier(.25,.8,.25,1)',
    },
  },
  Preview: XeshtPreview,
  components: {
    PanelFrame: XeshtPanelFrame,
    AltarStage: XeshtAltarStage,
    Heading: XeshtHeading,
    DragTrail: XeshtDragTrail,
    DangerBanner: XeshtDangerBanner,
  },
  budget: { particles: 44, reducedParticles: 6 },
};

export default theme;
