import React, { useState, useEffect } from 'react';
import { TOKEN_METADATA, getTokenColor, COINGECKO_IDS } from '@awarizon/web3';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TokenIconProps {
  symbol: string;
  size?: number;
  /** Border radius as fraction of size. Default 0.28 (rounded square); 0.5 = circle. */
  radiusFraction?: number;
  style?: React.CSSProperties;
  className?: string;
}

// ─── In-memory URL cache (persists for the lifetime of the page) ──────────────

const _dynamicCache = new Map<string, string[]>();

// ─── Dynamic URL resolver ─────────────────────────────────────────────────────

async function resolveDynamic(symbol: string): Promise<string[]> {
  if (_dynamicCache.has(symbol)) return _dynamicCache.get(symbol)!;

  const urls: string[] = [];
  const coingeckoId = (COINGECKO_IDS as Record<string, string>)[symbol];

  if (coingeckoId) {
    const sym = symbol.toLowerCase();

    // CryptoLogos.cc — name comes from coingeckoId (works for most tokens)
    // Also try first word of coingeckoId for compound names (e.g. "curve-dao-token" → "curve")
    const firstWord = coingeckoId.split('-')[0];
    urls.push(`https://cryptologos.cc/logos/${coingeckoId}-${sym}-logo.png`);
    urls.push(`https://logos.cryptologos.io/${coingeckoId}-${sym}-logo.png`);
    if (firstWord !== coingeckoId) {
      urls.push(`https://cryptologos.cc/logos/${firstWord}-${sym}-logo.png`);
    }

    // CoinGecko API — authoritative image URL
    try {
      const res = await fetch(
        `https://api.coingecko.com/api/v3/coins/${coingeckoId}` +
        `?localization=false&tickers=false&market_data=false` +
        `&community_data=false&developer_data=false&sparkline=false`,
        { signal: AbortSignal.timeout(6000) },
      );
      if (res.ok) {
        const data = await res.json() as { image?: { small?: string; thumb?: string } };
        const img = data.image?.small ?? data.image?.thumb;
        if (img) urls.push(img);
      }
    } catch { /* network or timeout — fall through */ }

  } else {
    // Symbol not in COINGECKO_IDS — search CoinGecko by symbol
    try {
      const res = await fetch(
        `https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(symbol)}`,
        { signal: AbortSignal.timeout(6000) },
      );
      if (res.ok) {
        const data = await res.json() as {
          coins?: Array<{ symbol: string; large?: string; thumb?: string }>;
        };
        const match = data.coins?.find(
          (c) => c.symbol.toUpperCase() === symbol,
        );
        const img = match?.large ?? match?.thumb;
        if (img) urls.push(img);
      }
    } catch { /* ignore */ }
  }

  _dynamicCache.set(symbol, urls);
  return urls;
}

// ─── Letter avatar fallback ───────────────────────────────────────────────────

function LetterAvatar({
  symbol, color, size, radius, style, className,
}: {
  symbol: string; color: string; size: number;
  radius: number; style?: React.CSSProperties; className?: string;
}) {
  return (
    <span
      className={className}
      style={{
        width: size, height: size, borderRadius: radius, flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: `${color}20`, border: `1px solid ${color}30`, color,
        fontSize: Math.round(size * 0.34), fontWeight: 700, letterSpacing: '-0.02em',
        userSelect: 'none',
        ...style,
      }}
      aria-label={symbol}
    >
      {symbol.slice(0, 2)}
    </span>
  );
}

// ─── TokenIcon ────────────────────────────────────────────────────────────────

/**
 * Displays a token logo with a four-level fallback chain:
 *   1. Pre-baked URLs from TOKEN_METADATA  (instant, no network)
 *   2. CryptoLogos CDN computed from COINGECKO_IDS  (fast CDN)
 *   3. CoinGecko API image URL  (authoritative, covers any listed token)
 *   4. CoinGecko search  (catches tokens not in COINGECKO_IDS registry)
 *   5. Colored letter avatar  (always works, zero network)
 *
 * @example
 * <TokenIcon symbol="ETH" size={40} />
 * <TokenIcon symbol="HYPE" size={32} radiusFraction={0.5} />
 */
export function TokenIcon({
  symbol,
  size = 40,
  radiusFraction = 0.28,
  style,
  className,
}: TokenIconProps): React.ReactElement {
  const upper  = symbol.toUpperCase();
  const meta   = TOKEN_METADATA[upper];
  const color  = meta?.color ?? getTokenColor(upper);
  const radius = Math.round(size * radiusFraction);

  const staticUrls = meta?.logoURIs ? [...meta.logoURIs] : [];

  const [urls,          setUrls]          = useState<string[]>(staticUrls);
  const [idx,           setIdx]           = useState(0);
  const [fetchedDynamic, setFetchedDynamic] = useState(false);

  // When static URLs are exhausted, kick off dynamic resolution
  useEffect(() => {
    if (idx < urls.length) return;
    if (fetchedDynamic) return;
    if (typeof window === 'undefined') return;
    setFetchedDynamic(true);
    resolveDynamic(upper).then((dynamic) => {
      if (dynamic.length > 0) setUrls((prev) => [...prev, ...dynamic]);
    });
  }, [idx, urls.length, upper, fetchedDynamic]);

  const imgStyle: React.CSSProperties = {
    width: size, height: size, borderRadius: radius,
    flexShrink: 0, display: 'block',
    ...style,
  };

  if (idx < urls.length) {
    return (
      <img
        src={urls[idx]}
        alt={upper}
        width={size}
        height={size}
        className={className}
        style={imgStyle}
        onError={() => setIdx((i) => i + 1)}
        loading="lazy"
      />
    );
  }

  // Show letter avatar while dynamic fetch is in flight, and after if nothing resolves
  return (
    <LetterAvatar
      symbol={upper} color={color}
      size={size} radius={radius}
      style={style} className={className}
    />
  );
}
