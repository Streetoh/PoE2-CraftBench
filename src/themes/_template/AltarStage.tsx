import type { AltarStageProps } from '../contract';
import styles from './styles.module.css';

export function AltarStage({ state, children }: AltarStageProps) {
  return (
    <div className={styles.stage} data-state={state}>
      <div className={styles.pedestal}>{children}</div>
    </div>
  );
}
