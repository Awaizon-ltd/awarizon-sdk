import { Command } from 'commander';
import { registerGenerateCommand } from './commands/generate';
import { registerWalletCommand } from './commands/wallet';

const program = new Command();

program
  .name('awarizon')
  .description(
    'Awarizon Web3 CLI — generate typed contract clients and React hooks from ABI files',
  )
  .version('1.0.0');

registerGenerateCommand(program);
registerWalletCommand(program);

program
  .command('info')
  .description('Print SDK version and supported chains')
  .action(async () => {
    const chalk = (await import('chalk')).default;

    console.log('');
    console.log(chalk.bold.cyan('  @awarizon/web3 — EVM Blockchain SDK'));
    console.log(`  ${'─'.repeat(40)}`);
    console.log(`  ${chalk.bold('Version:')}   1.0.0`);
    console.log(`  ${chalk.bold('Engine:')}    viem`);
    console.log('');
    console.log(`  ${chalk.bold('Supported chains:')}`);

    const chains = [
      'mainnet / ethereum', 'base', 'base-sepolia',
      'polygon', 'arbitrum', 'optimism',
      'bsc', 'avalanche', 'sepolia',
      'linea', 'scroll', 'zora', 'mantle', 'celo',
    ];

    for (const c of chains) {
      console.log(`    ${chalk.cyan('•')} ${c}`);
    }

    console.log('');
    console.log(`  ${chalk.dim('https://github.com/awarizon/web3')}`);
    console.log('');
  });

program.parse(process.argv);
