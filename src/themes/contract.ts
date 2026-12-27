import type { ComponentType, ReactNode } from 'react';
import type { TranslationKey } from '../i18n/locales/en';

export type ThemeCategory = 'base' | 'factions' | 'leagues' | 'bosses';

export interface ThemeTokens {
  color: Record<string, string>;
  font: {
    display: string;
    body: string;
  };
  radius: Record<string, number>;
  shadow: Record<string, string>;
  motion: Record<string, string>;
}

export interface PanelFrameProps {
  region: 'top' | 'left' | 'center' | 'right';
  title?: string;
  children: ReactNode;
  className?: string;
}

export interface AltarStageProps {
  state: 'idle' | 'valid-target' | 'illegal-target' | 'applying' | 'corrupted';
  reduced: boolean;
  children: ReactNode;
}

export interface HeadingProps {
  level: 1 | 2 | 3;
  children: ReactNode;
  className?: string;
}

export interface DragTrailProps {
  getPointer: () => { x: number; y: number };
  active: boolean;
  tone: 'neutral' | 'valid' | 'danger';
  reduced: boolean;
}

export interface DangerBannerProps {
  tone: 'favorite-risk' | 'terminal' | 'illegal';
  message: string;
  probability?: string;
}

export interface ThemeDefinition {
  id: string;
  category: ThemeCategory;
  nameKey: TranslationKey;
  taglineKey: TranslationKey;
  status: 'ready' | 'soon';
  tokens: ThemeTokens;
  Preview: ComponentType<{ reduced: boolean }>;
  components: {
    PanelFrame: ComponentType<PanelFrameProps>;
    AltarStage: ComponentType<AltarStageProps>;
    Heading: ComponentType<HeadingProps>;
    DragTrail: ComponentType<DragTrailProps>;
    DangerBanner: ComponentType<DangerBannerProps>;
  };
  budget: {
    particles: number;
    reducedParticles: number;
  };
}
