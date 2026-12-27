import type { ThemeDefinition } from '../contract';
import { Act6TheBeastPanelFrame } from './PanelFrame';
import { Act6TheBeastAltarStage } from './AltarStage';
import { Act6TheBeastHeading } from './Heading';
import { Act6TheBeastDragTrail } from './DragTrail';
import { Act6TheBeastDangerBanner } from './DangerBanner';
import { Act6TheBeastPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'act6-the-beast',
  category: 'bosses',
  nameKey: 'themes.act6-the-beast.name',
  taglineKey: 'themes.act6-the-beast.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#0a0709',
      surface: '#160f13',
      'surface-raised': '#24171e',
      border: '#4f2e3b',
      'border-input': '#a6637b',
      text: '#f5e8ee',
      'text-muted': '#c4a3b0',
      accent: '#f0708b',
      'on-accent': '#1c070c',
      nightmare: '#c494ff',
      danger: '#ff6673',
      success: '#c494ff',
      warning: '#f2a85c',
    },
    font: {
      display: "'Cormorant Garamond', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 1, md: 3, lg: 5 },
    shadow: {
      panel: 'inset 0 0 0 1px #4f2e3b, inset 0 2px 0 rgba(240,112,139,.28), 0 14px 36px rgba(0,0,0,.88)',
      'glow-accent': '0 0 22px rgba(240,112,139,.4)',
    },
    motion: { 'pulse-heart': '4.5s', ease: 'cubic-bezier(.3,.7,.2,1)' },
  },
  Preview: Act6TheBeastPreview,
  components: {
    PanelFrame: Act6TheBeastPanelFrame,
    AltarStage: Act6TheBeastAltarStage,
    Heading: Act6TheBeastHeading,
    DragTrail: Act6TheBeastDragTrail,
    DangerBanner: Act6TheBeastDangerBanner,
  },
  budget: { particles: 38, reducedParticles: 6 },
};

export default theme;
