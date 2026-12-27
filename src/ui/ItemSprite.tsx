import { useEffect, useState } from 'react';
import { assetUrl } from '../lib/data/repository';

interface ItemSpriteProps {
  icon: string;
  remoteIcon?: string;
  alt: string;
  className?: string;
  draggable?: boolean;
}

/**
 * Renders an official PoE 2 sprite using local BASE_URL path first, falling back
 * to the verified RePoE PNG URL and ggpk.exposed mirror before ever showing a
 * broken image icon.
 */
export function ItemSprite({ icon, remoteIcon, alt, className, draggable }: ItemSpriteProps) {
  const candidates = [assetUrl(icon)];
  if (remoteIcon) {
    candidates.push(remoteIcon);
    const ggpk = remoteIcon.replace(
      'https://repoe-fork.github.io/poe2/Art/',
      'https://image.ggpk.exposed/poe2/Art/',
    );
    if (ggpk !== remoteIcon) candidates.push(ggpk);
  }

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setAttempt(0);
  }, [icon, remoteIcon]);

  if (attempt >= candidates.length) {
    return (
      <span
        className={className}
        aria-label={alt}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'rgba(20,17,14,0.7)',
          border: '1px solid rgba(125,106,74,0.45)',
          color: '#8f887d',
          fontSize: 10,
          fontFamily: 'var(--font-mono)',
        }}
      >
        ?
      </span>
    );
  }

  return (
    <img
      src={candidates[attempt]}
      alt={alt}
      className={className}
      draggable={draggable}
      decoding="async"
      onError={() => setAttempt((prev) => prev + 1)}
    />
  );
}
