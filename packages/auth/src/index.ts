// ─── @awarizon/auth ───────────────────────────────────────────────────────────
// Sign-In with Ethereum (EIP-4361) authentication for the Awarizon SDK.
//
// Quick start (React):
//   import { useSiwe } from "@awarizon/react"
//
//   const { isAuthenticated, signIn, signOut } = useSiwe({
//     domain:   "myapp.com",
//     uri:      "https://myapp.com",
//     getNonce: () => fetch("/api/auth/nonce").then(r => r.text()),
//     onVerify: async ({ message, signature }) => {
//       await fetch("/api/auth/verify", {
//         method: "POST",
//         body: JSON.stringify({ message, signature }),
//       })
//     },
//   })
//
// Quick start (vanilla / server-side):
//   import { AwarizonAuth } from "@awarizon/auth"
//
//   const auth = new AwarizonAuth(awarizon, { domain: "myapp.com", uri: "https://myapp.com" })
//   const nonce = await fetch("/api/nonce").then(r => r.text())
//   const { message, signature } = await auth.signIn({ nonce })
//   const session = await auth.verify({ message, signature, nonce })

// ─── High-level class ─────────────────────────────────────────────────────────
export { AwarizonAuth } from './auth';

// ─── Low-level utilities ──────────────────────────────────────────────────────
export { SiweMessage, parseSiweMessage } from './message';
export { verifySiweSignature }           from './verify';
export { generateNonce }                 from './nonce';

// ─── Types ────────────────────────────────────────────────────────────────────
export type {
  SiweParams,
  SiweVerifyOptions,
  SiweVerifyResult,
  SiweSession,
  SignInResult,
  AwarizonAuthConfig,
} from './types';

// ─── Errors ───────────────────────────────────────────────────────────────────
export {
  SiweVerificationError,
  SiweExpiredError,
  SiweDomainMismatchError,
  SiweNonceMismatchError,
  SiweNotBeforeError,
  SiweParseError,
  SiweNoWalletError,
} from './errors';
