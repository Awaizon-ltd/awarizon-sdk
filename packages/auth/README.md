# @awarizon/auth

Sign-In with Ethereum ([EIP-4361](https://eips.ethereum.org/EIPS/eip-4361)) for the Awarizon Web3 SDK.

The user signs a standard SIWE message with their wallet and your server verifies it. That gives you a session tied to a wallet address, with no passwords and no third-party auth service.

## Install

```bash
npm install @awarizon/auth viem
```

## Flow

1. **Server** generates a nonce and stores it against the visitor's session.
2. **Client** builds a SIWE message with that nonce and asks the wallet to sign it.
3. **Server** verifies the signature, checks the domain and nonce, and issues a session.

## Client

```ts
import { AwarizonAuth } from "@awarizon/auth"

const auth = new AwarizonAuth(awarizon, {
  domain: "myapp.com",
  uri: "https://myapp.com",
  statement: "Sign in to MyApp",   // optional; shown in the wallet
  expiresIn: 3600,                 // seconds; 0 omits the expiry. Default 3600
})

const nonce = await fetch("/api/auth/nonce").then((r) => r.text())
const { message, signature } = await auth.signIn({ nonce })

await fetch("/api/auth/verify", {
  method: "POST",
  body: JSON.stringify({ message, signature }),
})
```

In React, [`useSiwe`](../react) from `@awarizon/react` wraps this flow in a hook.

## Server

```ts
import { generateNonce, verifySiweSignature } from "@awarizon/auth"

// GET /api/auth/nonce
const nonce = generateNonce()        // store it in the session

// POST /api/auth/verify
const result = await verifySiweSignature({
  message,
  signature,
  options: { domain: "myapp.com", nonce: session.nonce },
})
// result.address is recovered from the signature, so it can be trusted
```

If you have an `AwarizonAuth` instance, `auth.verify({ message, signature, nonce })` does the same and returns a `SiweSession`. `auth.isValid(session)` and `auth.isExpired(session)` check it later.

## API

| Export | Description |
|---|---|
| `AwarizonAuth` | High-level class with `generateNonce()`, `signIn()`, `verify()`, `isValid()` and `isExpired()`. |
| `verifySiweSignature({ message, signature, options })` | Verifies a signature and returns a `SiweVerifyResult`. Works on the server with no wallet. |
| `generateNonce()` | A cryptographically random nonce. |
| `SiweMessage` | Builds an EIP-4361 message. `.prepare()` returns the string to sign. |
| `parseSiweMessage(raw)` | Parses a message string into its fields. |

## Errors

| Error | Thrown when |
|---|---|
| `SiweVerificationError` | The signature doesn't match the message's address. |
| `SiweExpiredError` | The message is past its `expirationTime`. |
| `SiweNotBeforeError` | The message isn't valid yet (`notBefore`). |
| `SiweDomainMismatchError` | The message's domain isn't the expected one. |
| `SiweNonceMismatchError` | The nonce doesn't match the one you issued. |
| `SiweParseError` | The message isn't valid EIP-4361 text. |
| `SiweNoWalletError` | `signIn()` was called with no wallet connected. |

## Security notes

- Always verify on the server. A client-side check proves nothing.
- Make nonces single-use: delete the stored nonce once it's verified.
- Pin the `domain` option to your real domain so that signatures collected by another site can't be replayed against yours.

## License

MIT
