export class WalletNotConnectedError extends Error {
  readonly code = 'WALLET_NOT_CONNECTED' as const;

  constructor(
    message = 'No wallet connected. Call awarizon.wallet.create(), awarizon.wallet.importPrivateKey(), ' +
      'awarizon.wallet.importMnemonic(), or awarizon.connectWallet(walletClient).',
  ) {
    super(`[wallet-engine] ${message}`);
    this.name = 'WalletNotConnectedError';
  }
}

export class InvalidMnemonicError extends Error {
  readonly code = 'INVALID_MNEMONIC' as const;

  constructor(message = 'The provided mnemonic phrase is invalid.') {
    super(`[wallet-engine] ${message}`);
    this.name = 'InvalidMnemonicError';
  }
}

export class InvalidPrivateKeyError extends Error {
  readonly code = 'INVALID_PRIVATE_KEY' as const;

  constructor(message = 'The provided private key is invalid.') {
    super(`[wallet-engine] ${message}`);
    this.name = 'InvalidPrivateKeyError';
  }
}

export class ChainSwitchError extends Error {
  readonly code = 'CHAIN_SWITCH_ERROR' as const;

  constructor(message: string) {
    super(`[wallet-engine] ${message}`);
    this.name = 'ChainSwitchError';
  }
}

export class ChainMismatchError extends Error {
  readonly code = 'CHAIN_MISMATCH' as const;
  readonly walletChainId: number;
  readonly expectedChainId: number;

  constructor(walletChainId: number, expectedChainId: number) {
    super(
      `[wallet-engine] Chain mismatch: wallet is on chain ${walletChainId}, ` +
      `SDK is configured for chain ${expectedChainId}. ` +
      `Switch networks in your wallet or call awarizon.switchChain().`,
    );
    this.name = 'ChainMismatchError';
    this.walletChainId = walletChainId;
    this.expectedChainId = expectedChainId;
  }
}
