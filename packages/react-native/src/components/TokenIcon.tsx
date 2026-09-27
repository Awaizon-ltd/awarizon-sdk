import React, { useState, useEffect } from 'react';
import { Image, View, Text, StyleSheet } from 'react-native';
import { TOKEN_METADATA, getTokenColor, COINGECKO_IDS } from '@awarizon/web3';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TokenIconProps {
  symbol: string;
  size?: number;
  /** Border radius as fraction of size. Default 0.28 (rounded square); 0.5 = circle. */
  radiusFraction?: number;
}

// ─── In-memory URL cache ──────────────────────────────────────────────────────

const _dynamicCache = new Map<string, string[]>();

// ─── Dynamic URL resolver ─────────────────────────────────────────────────────

async function resolveDynamic(symbol: string): Promise<string[]> {
  if (_dynamicCache.has(symbol)) return _dynamicCache.get(symbol)!;

  const urls: string[] = [];
  const coingeckoId = (COINGECKO_IDS as Record<string, string>)[symbol];

  if (coingeckoId) {
    const sym = symbol.toLowerCase();
    const firstWord = coingeckoId.split('-')[0];

    urls.push(`https://cryptologos.cc/logos/${coingeckoId}-${sym}-logo.png`);
    urls.push(`https://logos.cryptologos.io/${coingeckoId}-${sym}-logo.png`);
    if (firstWord !== coingeckoId) {
      urls.push(`https://cryptologos.cc/logos/${firstWord}-${sym}-logo.png`);
    }

    try {
      const res = await fetch(
        `https://api.coingecko.com/api/v3/coins/${coingeckoId}` +
        `?localization=false&tickers=false&market_data=false` +
        `&community_data=false&developer_data=false&sparkline=false`,
      );
      if (res.ok) {
        const data = await res.json() as { image?: { small?: string; thumb?: string } };
        const img = data.image?.small ?? data.image?.thumb;
        if (img) urls.push(img);
      }
    } catch { /* ignore */ }

  } else {
    try {
      const res = await fetch(
        `https://api.coingecko.com/api/v3/search?query=${encodeURIComponent(symbol)}`,
      );
      if (res.ok) {
        const data = await res.json() as {
          coins?: Array<{ symbol: string; large?: string; thumb?: string }>;
        };
        const match = data.coins?.find((c) => c.symbol.toUpperCase() === symbol);
        const img = match?.large ?? match?.thumb;
        if (img) urls.push(img);
      }
    } catch { /* ignore */ }
  }

  _dynamicCache.set(symbol, urls);
  return urls;
}

// ─── TokenIcon ────────────────────────────────────────────────────────────────

/**
 * React Native token logo with four-level fallback:
 *   1. Pre-baked TOKEN_METADATA URLs  (instant)
 *   2. CryptoLogos CDN computed from COINGECKO_IDS  (fast)
 *   3. CoinGecko API image  (authoritative)
 *   4. CoinGecko search  (any listed token)
 *   5. Colored letter avatar  (always works)
 */
export function TokenIcon({
  symbol,
  size = 40,
  radiusFraction = 0.28,
}: TokenIconProps): React.ReactElement {
  const upper  = symbol.toUpperCase();
  const meta   = TOKEN_METADATA[upper];
  const color  = meta?.color ?? getTokenColor(upper);
  const radius = Math.round(size * radiusFraction);

  const staticUrls = meta?.logoURIs ? [...meta.logoURIs] : [];

  const [urls,           setUrls]           = useState<string[]>(staticUrls);
  const [idx,            setIdx]            = useState(0);
  const [fetchedDynamic, setFetchedDynamic] = useState(false);

  useEffect(() => {
    if (idx < urls.length) return;
    if (fetchedDynamic) return;
    setFetchedDynamic(true);
    resolveDynamic(upper).then((dynamic) => {
      if (dynamic.length > 0) setUrls((prev) => [...prev, ...dynamic]);
    });
  }, [idx, urls.length, upper, fetchedDynamic]);

  if (idx < urls.length) {
    return (
      <Image
        source={{ uri: urls[idx] }}
        style={{ width: size, height: size, borderRadius: radius }}
        onError={() => setIdx((i) => i + 1)}
      />
    );
  }

  return (
    <View style={[
      styles.avatar,
      {
        width: size, height: size, borderRadius: radius,
        backgroundColor: `${color}20`,
        borderColor: `${color}30`,
      },
    ]}>
      <Text style={[styles.letter, { fontSize: Math.round(size * 0.34), color }]}>
        {upper.slice(0, 2)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: {
    fontWeight: '700',
    letterSpacing: -0.5,
  },
});
