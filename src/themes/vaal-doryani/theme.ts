import type { ThemeDefinition } from '../contract';
import { VaalPanelFrame } from './PanelFrame';
import { VaalAltarStage } from './AltarStage';
import { VaalHeading } from './Heading';
import { VaalDragTrail } from './DragTrail';
import { VaalDangerBanner } from './DangerBanner';
import { VaalPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'vaal-doryani',
  category: 'base',
  nameKey: 'themes.vaal-doryani.name',
  taglineKey: 'themes.vaal-doryani.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#0c0b0a',
      surface: '#1a1714',
      'surface-raised': '#25201a',
      border: '#3a3127',
      'border-input': '#8a7650',
      text: '#e8dcc4',
      'text-muted': '#a89a80',
      accent: '#d4a843',
      'on-accent': '#1a1208',
      jade: '#4fb38a',
      crimson: '#9e2620',
      danger: '#f05548',
      success: '#4fb38a',
      warning: '#e0a33a',
    },
    font: {
      display: "'Cinzel', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 0, md: 2, lg: 4 },
    shadow: {
      panel: 'inset 0 0 0 1px #3a3127, inset 0 2px 0 #5a4a33, 0 10px 30px rgba(0,0,0,.6)',
      'glow-accent': '0 0 18px rgba(212,168,67,.35)',
    },
    motion: {
      'calendar-rotation': '240s',
      ease: 'cubic-bezier(.3,.7,.2,1)',
    },
  },
  Preview: VaalPreview,
  components: {
    PanelFrame: VaalPanelFrame,
    AltarStage: VaalAltarStage,
    Heading: VaalHeading,
    DragTrail: VaalDragTrail,
    DangerBanner: VaalDangerBanner,
  },
  budget: { particles: 44, reducedParticles: 8 },
};

export default theme;
