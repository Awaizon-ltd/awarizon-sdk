import { Command } from 'commander';
import fs from 'fs-extra';
import path from 'node:path';
import { generateContractClient, generateReactHooks, type OutputLang, type HookStyle } from '../codegen';
import type { Abi } from '@awarizon/abi-engine';

export function registerGenerateCommand(program: Command): void {
  program
    .command('generate')
    .alias('gen')
    .description('Generate a typed contract client and React hooks from an ABI file')
    .requiredOption('-a, --abi <path>',      'Path to ABI JSON file')
    .requiredOption('-n, --name <name>',     'Contract name in PascalCase (e.g. StakingPool)')
    .requiredOption('--address <address>',   'Deployed contract address (0x...)')
    .option('-o, --out <dir>',               'Output directory', './src/contracts')
    .option('--lang <language>',             'Output language: "ts" (TypeScript, default) or "js" (JavaScript)', 'ts')
    .option('--hook-style <style>',          'Hook style: "awarizon" (default) or "wagmi"')
    .option('--no-react',                    'Skip React hooks generation')
    .action(async (opts) => {
      const chalk  = (await import('chalk')).default;
      const ora    = (await import('ora')).default;
      const clack  = await import('@clack/prompts');

      // ── Validate --lang ──────────────────────────────────────────────────────
      const lang = opts.lang as string;
      if (lang !== 'ts' && lang !== 'js') {
        console.error(chalk.red(`Invalid --lang "${lang}". Choose "ts" or "js".`));
        process.exit(1);
      }
      const outputLang = lang as OutputLang;
      const ext        = outputLang === 'ts' ? 'ts' : 'js';

      // ── Resolve hook style (flag or interactive prompt) ──────────────────────
      let hookStyle: HookStyle = 'awarizon';

      if (opts.react !== false) {
        const flagStyle = opts.hookStyle as string | undefined;

        if (flagStyle === 'awarizon' || flagStyle === 'wagmi') {
          hookStyle = flagStyle;
        } else if (flagStyle) {
          console.error(chalk.red(`Invalid --hook-style "${flagStyle}". Choose "awarizon" or "wagmi".`));
          process.exit(1);
        } else {
          // Interactive — ask only when hooks are being generated and no flag given
          console.log('');
          const chosen = await clack.select({
            message: 'Choose a hook style for the generated React hooks:',
            options: [
              {
                value: 'awarizon',
                label: 'Awarizon  (Recommended)',
                hint: 'contract() binding + useRead / useWrite — works best with @awarizon/sdk',
              },
              {
                value: 'wagmi',
                label: 'Wagmi / viem',
                hint: 'useReadContract / useWriteContract — drop-in for existing wagmi projects',
              },
            ],
            initialValue: 'awarizon',
          });

          if (clack.isCancel(chosen)) {
            clack.cancel('Cancelled.');
            process.exit(0);
          }

          hookStyle = chosen as HookStyle;
          console.log('');
        }
      }

      const spinner = ora('Reading ABI…').start();

      try {
        // ── Load ABI ────────────────────────────────────────────────────────────
        const abiPath = path.resolve(process.cwd(), opts.abi);
        if (!fs.existsSync(abiPath)) {
          spinner.fail(chalk.red(`ABI file not found: ${abiPath}`));
          process.exit(1);
        }

        const raw = await fs.readJson(abiPath) as Abi | { abi: Abi };
        const abi: Abi = Array.isArray(raw) ? raw : (raw as any).abi;

        if (!Array.isArray(abi)) {
          spinner.fail(chalk.red('Invalid ABI: expected an array or an object with an "abi" field.'));
          process.exit(1);
        }

        // ── Output directory ────────────────────────────────────────────────────
        const outDir = path.resolve(process.cwd(), opts.out);
        await fs.ensureDir(outDir);

        // ── Contract client ─────────────────────────────────────────────────────
        spinner.text = `Generating ${opts.name}Client.${ext}…`;
        const clientCode = generateContractClient(opts.name, opts.address, abi, outputLang);
        const clientFile = path.join(outDir, `${opts.name}Client.${ext}`);
        await fs.writeFile(clientFile, clientCode, 'utf-8');

        // ── React hooks ─────────────────────────────────────────────────────────
        let hooksFile: string | null = null;
        if (opts.react !== false) {
          spinner.text = `Generating use${opts.name}.${ext}…`;
          const hooksCode = generateReactHooks(opts.name, opts.address, abi, outputLang, hookStyle);
          hooksFile = path.join(outDir, `use${opts.name}.${ext}`);
          await fs.writeFile(hooksFile, hooksCode, 'utf-8');
        }

        const langLabel      = outputLang === 'ts' ? chalk.blue('TypeScript') : chalk.yellow('JavaScript');
        const styleLabel     = hookStyle === 'awarizon' ? chalk.green('Awarizon') : chalk.magenta('Wagmi');

        spinner.succeed(
          chalk.green(`Generated ${opts.name} contract client`) +
          chalk.dim(` (${langLabel}`) +
          (hooksFile ? chalk.dim(` · hooks: ${styleLabel}`) : '') +
          chalk.dim(')'),
        );

        console.log('');
        console.log(chalk.bold('  Output files:'));
        console.log(`  ${chalk.cyan('→')} ${clientFile}`);
        if (hooksFile) console.log(`  ${chalk.cyan('→')} ${hooksFile}`);

        console.log('');
        console.log(chalk.bold('  Usage:'));

        const jsExt = outputLang === 'ts' ? '' : '.js';
        console.log(`  ${chalk.gray(`// ${outputLang === 'ts' ? 'TypeScript' : 'JavaScript (ESM)'}`)}`);
        console.log(`  ${chalk.white(`import { ${opts.name}Client } from "./${opts.name}Client${jsExt}"`)}`);
        console.log(`  ${chalk.white(`const client = await ${opts.name}Client.create(awarizon)`)}`);

        if (hooksFile) {
          console.log('');
          console.log(`  ${chalk.gray(`// React hooks  [${hookStyle} style]`)}`);
          console.log(`  ${chalk.white(`import { useRead..., useWrite... } from "./use${opts.name}${jsExt}"`)}`);
        }

        console.log('');

      } catch (err) {
        spinner.fail(chalk.red(`Generation failed: ${(err as Error).message}`));
        process.exit(1);
      }
    });
}
