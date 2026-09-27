import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, renderHook, screen } from '@testing-library/react';
import { AwarizonProvider, useAwarizon, useSDK, AwarizonContext } from '../src/context';
import type { AwarizonWeb3 } from '@awarizon/web3';

function makeSDK(overrides: Partial<AwarizonWeb3> = {}): AwarizonWeb3 {
  return { wallet: {}, contract: vi.fn(), ...overrides } as unknown as AwarizonWeb3;
}

// ─── AwarizonProvider ─────────────────────────────────────────────────────────

describe('AwarizonProvider', () => {
  it('renders children', () => {
    const sdk = makeSDK();
    render(
      <AwarizonProvider awarizon={sdk}>
        <span data-testid="child">hello</span>
      </AwarizonProvider>,
    );
    expect(screen.getByTestId('child')).toBeTruthy();
  });

  it('places the SDK instance in context', () => {
    const sdk = makeSDK();
    let captured: AwarizonWeb3 | null = null;
    function Consumer() {
      const ctx = React.useContext(AwarizonContext);
      captured = ctx?.awarizon ?? null;
      return null;
    }
    render(<AwarizonProvider awarizon={sdk}><Consumer /></AwarizonProvider>);
    expect(captured).toBe(sdk);
  });

  it('nested providers give children the nearest SDK', () => {
    const outer = makeSDK();
    const inner = makeSDK();
    const captured: AwarizonWeb3[] = [];
    function Consumer() {
      const ctx = React.useContext(AwarizonContext);
      if (ctx?.awarizon) captured.push(ctx.awarizon);
      return null;
    }
    render(
      <AwarizonProvider awarizon={outer}>
        <Consumer />
        <AwarizonProvider awarizon={inner}>
          <Consumer />
        </AwarizonProvider>
      </AwarizonProvider>,
    );
    expect(captured[0]).toBe(outer);
    expect(captured[1]).toBe(inner);
  });
});

// ─── useAwarizon ──────────────────────────────────────────────────────────────

describe('useAwarizon', () => {
  it('returns context value when inside AwarizonProvider', () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useAwarizon(), {
      wrapper: ({ children }) => (
        <AwarizonProvider awarizon={sdk}>{children}</AwarizonProvider>
      ),
    });
    expect(result.current.awarizon).toBe(sdk);
  });

  it('throws when called outside AwarizonProvider', () => {
    const { result } = renderHook(() => {
      try { return useAwarizon(); } catch (e) { return e as Error; }
    });
    expect(result.current).toBeInstanceOf(Error);
    expect((result.current as Error).message).toContain('useAwarizon() must be used inside <AwarizonProvider>');
  });

  it('throws when awarizon prop is null-ish', () => {
    const { result } = renderHook(
      () => { try { return useAwarizon(); } catch (e) { return e as Error; } },
      {
        wrapper: ({ children }) =>
          React.createElement(AwarizonContext.Provider, { value: { awarizon: null as unknown as AwarizonWeb3 } }, children),
      },
    );
    expect(result.current).toBeInstanceOf(Error);
  });
});

// ─── useSDK ───────────────────────────────────────────────────────────────────

describe('useSDK', () => {
  it('returns the SDK instance directly', () => {
    const sdk = makeSDK();
    const { result } = renderHook(() => useSDK(), {
      wrapper: ({ children }) => (
        <AwarizonProvider awarizon={sdk}>{children}</AwarizonProvider>
      ),
    });
    expect(result.current).toBe(sdk);
  });

  it('throws when called outside AwarizonProvider', () => {
    const { result } = renderHook(() => {
      try { return useSDK(); } catch (e) { return e as Error; }
    });
    expect(result.current).toBeInstanceOf(Error);
  });
});
