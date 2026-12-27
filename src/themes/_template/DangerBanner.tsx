import type { DangerBannerProps } from '../contract';
import styles from './styles.module.css';

export function DangerBanner({ tone, message, probability }: DangerBannerProps) {
  return (
    <div className={styles.banner} data-tone={tone} role="alert">
      <span>{message}</span>
      {probability && <strong>{probability}</strong>}
    </div>
  );
}
