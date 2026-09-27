// ─── @awarizon/auth — Nonce ───────────────────────────────────────────────────

/**
 * Generate a cryptographically random nonce for SIWE messages.
 *
 * Uses Web Crypto API — available in browser, Node.js 15+, Edge runtime, Deno,
 * and Bun. All environments that can run viem support this.
 *
 * In production, generate nonces **server-side** and store them in the session,
 * then validate the nonce on verify to prevent replay attacks.
 *
 * @returns A random 16-byte hex string (32 characters)
 */
export function generateNonce(): string {
  const bytes = new Uint8Array(16);

  if (typeof globalThis !== 'undefined' && typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    // Fallback for very old environments: not cryptographically strong,
    // but server-side nonce generation is recommended for production anyway.
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }

  return Array.from(bytes)
    .map(b => b.toString(16).padStart(2, '0'))
    .join('');
}
