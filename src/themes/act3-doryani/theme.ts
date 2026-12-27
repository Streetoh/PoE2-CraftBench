import type { ThemeDefinition } from '../contract';
import { Act3DoryaniPanelFrame } from './PanelFrame';
import { Act3DoryaniAltarStage } from './AltarStage';
import { Act3DoryaniHeading } from './Heading';
import { Act3DoryaniDragTrail } from './DragTrail';
import { Act3DoryaniDangerBanner } from './DangerBanner';
import { Act3DoryaniPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'act3-doryani',
  category: 'bosses',
  nameKey: 'themes.act3-doryani.name',
  taglineKey: 'themes.act3-doryani.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#0b0909',
      surface: '#171213',
      'surface-raised': '#241b1d',
      border: '#4d3538',
      'border-input': '#a16c72',
      text: '#f2e8e2',
      'text-muted': '#bfaaa8',
      accent: '#e8b85a',
      'on-accent': '#1a1106',
      thaum: '#ff5978',
      danger: '#ff6675',
      success: '#5fd4a8',
      warning: '#f0aa4d',
    },
    font: {
      display: "'Cinzel', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 0, md: 2, lg: 4 },
    shadow: {
      panel: 'inset 0 0 0 1px #4d3538, inset 0 2px 0 rgba(232,184,90,.28), 0 14px 36px rgba(0,0,0,.85)',
      'glow-accent': '0 0 20px rgba(232,184,90,.38)',
    },
    motion: { 'rune-pulse': '6s', ease: 'cubic-bezier(.3,.7,.2,1)' },
  },
  Preview: Act3DoryaniPreview,
  components: {
    PanelFrame: Act3DoryaniPanelFrame,
    AltarStage: Act3DoryaniAltarStage,
    Heading: Act3DoryaniHeading,
    DragTrail: Act3DoryaniDragTrail,
    DangerBanner: Act3DoryaniDangerBanner,
  },
  budget: { particles: 36, reducedParticles: 6 },
};

export default theme;
