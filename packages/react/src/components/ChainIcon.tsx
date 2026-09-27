import React, { useState } from 'react';
import { CHAIN_LOGO_URIS, CHAIN_NAMES } from './chainIcons';

export interface ChainIconProps {
  chainId: number;
  size?: number;
  /** Border radius as fraction of size. Default 0.5 (circle). */
  radiusFraction?: number;
  style?: React.CSSProperties;
  className?: string;
}

function LetterAvatar({
  letter, size, radius, style, className,
}: {
  letter: string; size: number; radius: number;
  style?: React.CSSProperties; className?: string;
}) {
  return (
    <span
      className={className}
      style={{
        width: size, height: size, borderRadius: radius, flexShrink: 0,
        display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
        background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)',
        color: 'rgba(255,255,255,0.6)', fontSize: Math.round(size * 0.4),
        fontWeight: 700, userSelect: 'none',
        ...style,
      }}
    >
      {letter}
    </span>
  );
}

export function ChainIcon({
  chainId,
  size = 28,
  radiusFraction = 0.5,
  style,
  className,
}: ChainIconProps): React.ReactElement {
  const urls      = CHAIN_LOGO_URIS[chainId] ?? [];
  const chainName = CHAIN_NAMES[chainId] ?? `Chain ${chainId}`;
  const letter    = chainName.charAt(0).toUpperCase();
  const radius    = Math.round(size * radiusFraction);

  const [idx, setIdx] = useState(0);

  const imgStyle: React.CSSProperties = {
    width: size, height: size, borderRadius: radius, flexShrink: 0,
    display: 'block', objectFit: 'cover',
    ...style,
  };

  if (idx < urls.length) {
    return (
      <img
        src={urls[idx]}
        alt={chainName}
        width={size}
        height={size}
        style={imgStyle}
        className={className}
        onError={() => setIdx((i) => i + 1)}
        loading="lazy"
      />
    );
  }

  return (
    <LetterAvatar
      letter={letter} size={size} radius={radius}
      style={style} className={className}
    />
  );
}
