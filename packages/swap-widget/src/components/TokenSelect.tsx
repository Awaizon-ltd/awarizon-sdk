import { useEffect, useMemo, useRef, useState } from 'react';
import { detectAddressType, type AssetList, type ChainInfo, type Token } from '@awarizon/swap';
import { Logo } from './TokenLogo';
import { IconBack } from './icons';

interface Props {
  title: string;
  assets: AssetList;
  chains: ChainInfo[];
  chainId: number;
  onChainChange: (chainId: number) => void;
  onSelect: (token: Token) => void;
  onClose: () => void;
  /** Hide this token (the one already selected on the other side). */
  exclude?: Token | null;
}

export function TokenSelect({ title, assets, chains, chainId, onChainChange, onSelect, onClose, exclude }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Token[]>(() => assets.tokens(chainId).slice(0, 80));
  const [searching, setSearching] = useState(false);
  const [pendingImport, setPendingImport] = useState<Token | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const chain = chains.find((c) => c.chainId === chainId);

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const isAddress = useMemo(() => !!query.trim() && detectAddressType(query.trim()) === chain?.type, [query, chain?.type]);

  useEffect(() => {
    let cancelled = false;
    setPendingImport(null);
    setSearching(isAddress);
    const t = setTimeout(() => {
      assets.search(query, chainId, 80)
        .then((r) => { if (!cancelled) setResults(r); })
        .catch(() => { if (!cancelled) setResults([]); })
        .finally(() => { if (!cancelled) setSearching(false); });
    }, isAddress ? 0 : 120);
    return () => { cancelled = true; clearTimeout(t); };
  }, [query, chainId, isAddress]);

  const pick = (t: Token) => {
    // Tokens found only by pasted address need an explicit confirmation first
    if (t.tags?.includes('imported') && !assets.findToken(t.chainId, t.address)) { setPendingImport(t); return; }
    onSelect(t);
  };

  const visible = results.filter((t) => !(exclude && t.chainId === exclude.chainId && t.address === exclude.address));

  return (
    <div className="awz-sw-sheet" role="dialog" aria-label={title}>
      <div className="awz-sw-head">
        <button className="awz-sw-icon-btn" onClick={onClose} aria-label="Back"><IconBack /></button>
        <span className="awz-sw-title">{title}</span>
        <span style={{ width: 32 }} />
      </div>

      <input
        ref={inputRef}
        className="awz-sw-search"
        placeholder={`Search name or paste ${chain?.type === 'svm' ? 'mint' : 'token'} address`}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        spellCheck={false}
        autoComplete="off"
      />

      <div className="awz-sw-chains" role="tablist" aria-label="Network">
        {chains.map((c) => (
          <button key={c.chainId} role="tab" aria-selected={c.chainId === chainId}
            className={`awz-sw-chain-chip${c.chainId === chainId ? ' is-active' : ''}`}
            onClick={() => onChainChange(c.chainId)}>
            <Logo src={c.logoURI} label={c.name} size={20} />{c.name}
          </button>
        ))}
      </div>

      {pendingImport ? (
        <div className="awz-sw-import">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 8 }}>
            <Logo src={pendingImport.logoURI} label={pendingImport.symbol} size={36} chain={chain} />
            <div>
              <div style={{ fontWeight: 600 }}>{pendingImport.symbol}</div>
              <div className="awz-sw-item-name">{pendingImport.name}</div>
            </div>
          </div>
          <p className="awz-sw-warn" style={{ margin: '0 0 6px', fontWeight: 600 }}>This token isn't on the Awarizon list</p>
          <p style={{ margin: '0 0 8px', color: 'var(--awz-muted)', fontSize: 13 }}>
            Anyone can create a token, including fake versions of real ones. Make sure this is the token you intend to trade.
          </p>
          <div className="awz-sw-mono" style={{ marginBottom: 12 }}>{pendingImport.address}</div>
          <div className="awz-sw-seg">
            <button onClick={() => setPendingImport(null)}>Cancel</button>
            <button className="is-active" onClick={() => { assets.importToken(pendingImport); onSelect(pendingImport); }}>I understand, import</button>
          </div>
        </div>
      ) : (
        <div className="awz-sw-list">
          {searching && <div className="awz-sw-empty">Looking up token on {chain?.name}…</div>}
          {!searching && visible.length === 0 && (
            <div className="awz-sw-empty">{isAddress ? `No token found at this address on ${chain?.name}` : 'No tokens match your search'}</div>
          )}
          {!searching && visible.map((t) => (
            <button key={`${t.chainId}:${t.address}`} className="awz-sw-item" onClick={() => pick(t)}>
              <Logo src={t.logoURI} label={t.symbol} size={36} chain={chain} />
              <span style={{ minWidth: 0, flex: 1 }}>
                <span style={{ display: 'flex', gap: 6, alignItems: 'center', fontWeight: 600 }}>
                  {t.symbol}
                  {t.tags?.includes('imported') && <span className="awz-sw-badge">Imported</span>}
                </span>
                <span className="awz-sw-item-name" style={{ display: 'block' }}>{t.name}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
