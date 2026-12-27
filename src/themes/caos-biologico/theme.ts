import type { ThemeDefinition } from '../contract';
import { BioPanelFrame } from './PanelFrame';
import { BioAltarStage } from './AltarStage';
import { BioHeading } from './Heading';
import { BioDragTrail } from './DragTrail';
import { BioDangerBanner } from './DangerBanner';
import { BioPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'caos-biologico',
  category: 'factions',
  nameKey: 'themes.caos-biologico.name',
  taglineKey: 'themes.caos-biologico.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#0c080a',
      surface: '#181014',
      'surface-raised': '#24181e',
      border: '#442a34',
      'border-input': '#966270',
      text: '#ede0dc',
      'text-muted': '#b59ca4',
      accent: '#e05568',
      'on-accent': '#140608',
      violet: '#b583f5',
      danger: '#ff6370',
      success: '#b583f5',
      warning: '#e89c52',
    },
    font: {
      display: "'Cormorant Garamond', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 2, md: 4, lg: 6 },
    shadow: {
      panel: 'inset 0 0 0 1px #442a34, inset 0 2px 0 rgba(224,85,104,.22), 0 12px 32px rgba(0,0,0,.72)',
      'glow-accent': '0 0 18px rgba(224,85,104,.4)',
    },
    motion: {
      'pulse-vein': '3.6s',
      ease: 'cubic-bezier(.25,.7,.2,1)',
    },
  },
  Preview: BioPreview,
  components: {
    PanelFrame: BioPanelFrame,
    AltarStage: BioAltarStage,
    Heading: BioHeading,
    DragTrail: BioDragTrail,
    DangerBanner: BioDangerBanner,
  },
  budget: { particles: 42, reducedParticles: 6 },
};

export default theme;
