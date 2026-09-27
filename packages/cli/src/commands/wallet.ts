import { Command } from 'commander';

// BIP-44 Ethereum path — same as MetaMask, Phantom (EVM), Trust Wallet, Ledger Live
const ethPath = (idx: number) => `m/44'/60'/0'/0/${idx}`;

export function registerWalletCommand(program: Command): void {
  const wallet = program
    .command('wallet')
    .description('Generate or import Ethereum wallets (offline — no API key needed)');

  // ── wallet create ────────────────────────────────────────────────────────────

  wallet
    .command('create')
    .description('Generate a new wallet from a BIP-39 mnemonic (MetaMask / Phantom compatible)')
    .option('--words <count>', 'Mnemonic length: 12 (default) or 24 words', '12')
    .action(async (opts) => {
      const chalk = (await import('chalk')).default;
      const { generateMnemonic } = await import('@scure/bip39');
      const { wordlist } = await import('@scure/bip39/wordlists/english');
      const { mnemonicToAccount } = await import('viem/accounts');

      const entropy = opts.words === '24' ? 256 : 128;
      if (opts.words !== '12' && opts.words !== '24') {
        console.error(chalk.red(`--words must be 12 or 24, got "${opts.words}"`));
        process.exit(1);
      }

      const mnemonic = generateMnemonic(wordlist, entropy);
      const account  = mnemonicToAccount(mnemonic, { accountIndex: 0, addressIndex: 0 });
      const path     = ethPath(0);
      const words    = mnemonic.split(' ');
      const half     = Math.ceil(words.length / 2);
      const row1     = words.slice(0, half).join('  ');
      const row2     = words.slice(half).join('  ');

      console.log('');
      console.log(chalk.bold.green('  ✓ New wallet created'));
      console.log('');
      console.log(`  ${chalk.dim('Address')}      ${chalk.white(account.address)}`);
      console.log(`  ${chalk.dim('Path')}         ${chalk.cyan(path)}  ${chalk.dim('(MetaMask · Phantom · Trust Wallet compatible)')}`);
      console.log('');
      console.log(chalk.bold.yellow('  ⚠  Secret Recovery Phrase — write this down and store it safely:'));
      console.log('');
      console.log(`  ${chalk.white(row1)}`);
      console.log(`  ${chalk.white(row2)}`);
      console.log('');
      console.log(`  ${chalk.dim('Anyone with this phrase can access your funds. Never share it.')}`);
      console.log('');
    });

  // ── wallet import ────────────────────────────────────────────────────────────

  wallet
    .command('import')
    .description('Derive an address from a mnemonic phrase or private key')
    .option('--mnemonic <phrase>',     'BIP-39 seed phrase (12 or 24 words)')
    .option('--private-key <key>',     'Raw private key (0x-prefixed hex)')
    .option('--index <n>',             'Account index for mnemonic import (default 0 = MetaMask Account 1)', '0')
    .action(async (opts) => {
      const chalk = (await import('chalk')).default;
      const clack = await import('@clack/prompts');

      // ── Determine import method ────────────────────────────────────────────

      let method: 'mnemonic' | 'privateKey';
      let mnemonic: string | undefined = opts.mnemonic;
      let privateKey: string | undefined = opts.privateKey;

      if (mnemonic) {
        method = 'mnemonic';
      } else if (privateKey) {
        method = 'privateKey';
      } else {
        // Interactive — prompt for method
        console.log('');
        const chosen = await clack.select({
          message: 'What would you like to import?',
          options: [
            { value: 'mnemonic',   label: 'Secret Recovery Phrase', hint: '12 or 24 word seed phrase' },
            { value: 'privateKey', label: 'Private Key',             hint: '0x-prefixed hex string'   },
          ],
          initialValue: 'mnemonic',
        });

        if (clack.isCancel(chosen)) { clack.cancel('Cancelled.'); process.exit(0); }
        method = chosen as 'mnemonic' | 'privateKey';

        if (method === 'mnemonic') {
          const phrase = await clack.text({
            message: 'Enter your 12 or 24 word seed phrase:',
            placeholder: 'word1 word2 word3 …',
            validate: (v) => v.trim().split(/\s+/).length < 12 ? 'Please enter at least 12 words' : undefined,
          });
          if (clack.isCancel(phrase)) { clack.cancel('Cancelled.'); process.exit(0); }
          mnemonic = (phrase as string).trim();
        } else {
          const key = await clack.text({
            message: 'Enter your private key (0x-prefixed):',
            placeholder: '0xac09…',
            validate: (v) => !v.startsWith('0x') ? 'Private key must start with 0x' : undefined,
          });
          if (clack.isCancel(key)) { clack.cancel('Cancelled.'); process.exit(0); }
          privateKey = (key as string).trim();
        }
      }

      // ── Derive the account ─────────────────────────────────────────────────

      console.log('');

      if (method === 'mnemonic') {
        const { validateMnemonic, mnemonicToAccount } = await importMnemonicUtils();
        const { wordlist } = await import('@scure/bip39/wordlists/english');

        const phrase = mnemonic!.trim();
        if (!validateMnemonic(phrase, wordlist)) {
          console.error(chalk.red('  ✗ Invalid seed phrase. Check your words and try again.'));
          process.exit(1);
        }

        const idx     = parseInt(opts.index ?? '0', 10);
        const path    = ethPath(idx);
        const account = mnemonicToAccount(phrase, { accountIndex: 0, addressIndex: idx });

        console.log(chalk.bold.green('  ✓ Wallet imported'));
        console.log('');
        console.log(`  ${chalk.dim('Address')}      ${chalk.white(account.address)}`);
        console.log(`  ${chalk.dim('Path')}         ${chalk.cyan(path)}  ${chalk.dim(`(MetaMask Account ${idx + 1})`)}`);
        console.log('');

      } else {
        const { privateKeyToAccount } = await import('viem/accounts');

        const key = privateKey!.trim() as `0x${string}`;
        if (!key.startsWith('0x') || key.length !== 66) {
          console.error(chalk.red('  ✗ Invalid private key. Must be a 0x-prefixed 32-byte hex string (66 chars).'));
          process.exit(1);
        }

        let account;
        try {
          account = privateKeyToAccount(key);
        } catch {
          console.error(chalk.red('  ✗ Could not parse private key. Make sure it is a valid secp256k1 key.'));
          process.exit(1);
        }

        console.log(chalk.bold.green('  ✓ Wallet imported'));
        console.log('');
        console.log(`  ${chalk.dim('Address')}      ${chalk.white(account.address)}`);
        console.log(`  ${chalk.dim('Method')}       ${chalk.dim('Private key (not HD — no seed phrase)')}`);
        console.log('');
      }
    });
}

// ─── Lazy helpers ─────────────────────────────────────────────────────────────

async function importMnemonicUtils() {
  const [{ validateMnemonic }, { mnemonicToAccount }] = await Promise.all([
    import('@scure/bip39'),
    import('viem/accounts'),
  ]);
  return { validateMnemonic, mnemonicToAccount };
}
