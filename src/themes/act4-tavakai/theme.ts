import type { ThemeDefinition } from '../contract';
import { Act4TavakaiPanelFrame } from './PanelFrame';
import { Act4TavakaiAltarStage } from './AltarStage';
import { Act4TavakaiHeading } from './Heading';
import { Act4TavakaiDragTrail } from './DragTrail';
import { Act4TavakaiDangerBanner } from './DangerBanner';
import { Act4TavakaiPreview } from './Preview';

const theme: ThemeDefinition = {
  id: 'act4-tavakai',
  category: 'bosses',
  nameKey: 'themes.act4-tavakai.name',
  taglineKey: 'themes.act4-tavakai.tagline',
  status: 'ready',
  tokens: {
    color: {
      bg: '#080c0a',
      surface: '#101915',
      'surface-raised': '#192721',
      border: '#324f42',
      'border-input': '#6da68c',
      text: '#e7f3ec',
      'text-muted': '#9ebda9',
      accent: '#5be0a2',
      'on-accent': '#071710',
      magma: '#ff7a45',
      danger: '#ff7354',
      success: '#5be0a2',
      warning: '#ffad4d',
    },
    font: {
      display: "'Marcellus', Georgia, serif",
      body: "'Alegreya Sans', 'Segoe UI', sans-serif",
    },
    radius: { sm: 2, md: 4, lg: 6 },
    shadow: {
      panel: 'inset 0 0 0 1px #324f42, inset 0 2px 0 rgba(91,224,162,.28), 0 14px 36px rgba(0,0,0,.84)',
      'glow-accent': '0 0 20px rgba(91,224,162,.38)',
    },
    motion: { 'ember-drift': '6.5s', ease: 'cubic-bezier(.25,.8,.25,1)' },
  },
  Preview: Act4TavakaiPreview,
  components: {
    PanelFrame: Act4TavakaiPanelFrame,
    AltarStage: Act4TavakaiAltarStage,
    Heading: Act4TavakaiHeading,
    DragTrail: Act4TavakaiDragTrail,
    DangerBanner: Act4TavakaiDangerBanner,
  },
  budget: { particles: 36, reducedParticles: 6 },
};

export default theme;
