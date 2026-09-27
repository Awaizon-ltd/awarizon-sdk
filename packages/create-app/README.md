# create-awarizon-app

Scaffold a new web3 app that uses the Awarizon Web3 SDK, with a single command.

```bash
npx create-awarizon-app my-app
```

The CLI asks for a template, a language and your API key, then installs dependencies. The result runs straight away and includes wallet connection, a live contract read, a wallet page and an NFT page.

## Templates

| Template | Stack | Languages |
|---|---|---|
| `nextjs` | Next.js 14 (App Router), Tailwind, `@awarizon/react` | TypeScript, JavaScript |
| `react` | React + Vite, Tailwind, `@awarizon/react` | TypeScript, JavaScript |
| `expo` | Expo Router (iOS and Android), `@awarizon/react-native` | TypeScript, JavaScript |

Every template includes:

- `AwarizonProvider` already set up, with `<ConnectButton />` in the header
- a home page with a live contract read
- a **wallet** page showing balance, tokens and send
- an **NFT** page
- `.env` files pre-filled with your API key

## Options

Skip the prompts by passing flags:

```bash
npx create-awarizon-app my-app --template nextjs --lang ts --api-key awz_live_… --pm pnpm
```

| Flag | Description |
|---|---|
| `[project-name]` | The directory to create. |
| `-t, --template <nextjs\|react\|expo>` | The template. |
| `-l, --lang <ts\|js>` | The language. Default `ts`. |
| `-k, --api-key <key>` | Your Awarizon API key. Get one at [awarizon.com/dashboard/api-keys](https://awarizon.com/dashboard/api-keys). |
| `--pm <npm\|pnpm\|yarn\|bun>` | The package manager. |
| `--skip-install` | Don't install dependencies. |

## After scaffolding

```bash
cd my-app
npm run dev          # Next.js / Vite
npx expo start       # Expo
```

To add WalletConnect, set `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (Next.js) or the equivalent variable in your template's `.env` file.

## Developing templates

Templates live in [`templates/`](./templates). Each one is copied as-is, and the `{{API_KEY}}` placeholder is replaced at scaffold time. Files named `_gitignore` are renamed to `.gitignore`, because npm strips real `.gitignore` files from published packages.

## Related packages

- [`@awarizon/react`](../react): used by the Next.js and Vite templates
- [`@awarizon/react-native`](../react-native): used by the Expo template

## License

MIT
