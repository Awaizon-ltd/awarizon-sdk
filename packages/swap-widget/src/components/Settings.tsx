import { useState } from 'react';
import { IconBack } from './icons';

const PRESETS = [10, 50, 100];

export function Settings({ slippageBps, onChange, onClose }: { slippageBps: number; onChange: (bps: number) => void; onClose: () => void }) {
  const isPreset = PRESETS.includes(slippageBps);
  const [custom, setCustom] = useState(isPreset ? '' : String(slippageBps / 100));
  const pct = slippageBps / 100;

  return (
    <div className="awz-sw-sheet" role="dialog" aria-label="Settings">
      <div className="awz-sw-head">
        <button className="awz-sw-icon-btn" onClick={onClose} aria-label="Back"><IconBack /></button>
        <span className="awz-sw-title">Settings</span>
        <span style={{ width: 32 }} />
      </div>
      <div style={{ padding: '4px 4px 0' }}>
        <div style={{ fontWeight: 600, marginBottom: 4 }}>Max slippage</div>
        <p style={{ margin: '0 0 12px', color: 'var(--awz-muted)', fontSize: 13 }}>
          Your swap reverts if the price moves against you by more than this.
        </p>
        <div className="awz-sw-seg">
          {PRESETS.map((bps) => (
            <button key={bps} className={slippageBps === bps && !custom ? 'is-active' : ''} onClick={() => { setCustom(''); onChange(bps); }}>
              {bps / 100}%
            </button>
          ))}
          <input
            inputMode="decimal"
            placeholder="Custom %"
            aria-label="Custom slippage percent"
            value={custom}
            onChange={(e) => {
              const v = e.target.value.replace(/[^0-9.]/g, '');
              setCustom(v);
              const n = Number(v);
              if (v && n > 0 && n <= 50) onChange(Math.round(n * 100));
            }}
          />
        </div>
        {pct > 3 && <p className="awz-sw-warn" style={{ fontSize: 13, marginTop: 10 }}>High slippage — your trade may be front-run.</p>}
        {pct < 0.05 && <p className="awz-sw-warn" style={{ fontSize: 13, marginTop: 10 }}>Very low slippage — your trade may fail.</p>}
      </div>
    </div>
  );
}
