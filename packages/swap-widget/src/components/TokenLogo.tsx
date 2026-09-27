import { useState } from 'react';
import type { ChainInfo } from '@awarizon/swap';

function Img({ src, alt, fallback }: { src?: string; alt: string; fallback: string }) {
  const [broken, setBroken] = useState(false);
  if (!src || broken) return <>{fallback}</>;
  return <img src={src} alt={alt} loading="lazy" onError={() => setBroken(true)} />;
}

export function Logo({ src, label, size = 28, chain }: { src?: string; label: string; size?: number; chain?: ChainInfo }) {
  return (
    <span className="awz-sw-logo" style={{ width: size, height: size }}>
      <Img src={src} alt={label} fallback={label.slice(0, 2).toUpperCase()} />
      {chain && (
        <span className="awz-sw-logo-chain" title={chain.name}>
          <Img src={chain.logoURI} alt={chain.name} fallback="" />
        </span>
      )}
    </span>
  );
}
