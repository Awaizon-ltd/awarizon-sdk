import { type Abi, decodeErrorResult } from 'viem';

// ─── Known human-readable messages ────────────────────────────────────────────

const KNOWN_ERRORS: Record<string, string> = {
  // ERC-20
  ERC20InsufficientBalance:    'Insufficient token balance to complete this transfer.',
  ERC20InsufficientAllowance:  'Insufficient allowance — approve spending first.',
  ERC20InvalidSender:          'Invalid sender address.',
  ERC20InvalidReceiver:        'Invalid recipient address.',
  ERC20InvalidApprover:        'Invalid approver address.',
  ERC20InvalidSpender:         'Invalid spender address.',
  // ERC-721
  ERC721InvalidOwner:          'This token has no valid owner.',
  ERC721NonexistentToken:      'This NFT token does not exist.',
  ERC721IncorrectOwner:        'You do not own this NFT.',
  ERC721InvalidSender:         'Invalid NFT sender.',
  ERC721InvalidReceiver:       'Recipient cannot receive NFTs.',
  ERC721InsufficientApproval:  'Not approved to transfer this NFT.',
  // Ownable
  OwnableUnauthorizedAccount:  'Only the owner can call this function.',
  OwnableInvalidOwner:         'Invalid owner address.',
  // Access Control
  AccessControlUnauthorizedAccount: 'You do not have the required role for this action.',
  // Pausable
  EnforcedPause:               'This contract is currently paused.',
  ExpectedPause:               'This contract must be paused to call this function.',
};

// ─── Decoder ──────────────────────────────────────────────────────────────────

export function decodeContractError(err: unknown, abi: Abi): string {
  const raw = err instanceof Error ? err.message : String(err);

  // Try to extract hex error data from the error message
  const dataMatch = raw.match(/0x[0-9a-fA-F]{8,}/);
  if (dataMatch && dataMatch[0]) {
    try {
      const decoded = decodeErrorResult({ abi, data: dataMatch[0] as `0x${string}` });
      const human = KNOWN_ERRORS[decoded.errorName];
      return human ?? `${decoded.errorName}: contract reverted`;
    } catch { /* not an ABI error */ }
  }

  // Normalise common raw messages
  if (raw.includes('user rejected'))         return 'Transaction rejected by user.';
  if (raw.includes('insufficient funds'))    return 'Insufficient funds for gas.';
  if (raw.includes('nonce too low'))         return 'Transaction nonce is too low — try again.';
  if (raw.includes('replacement fee'))       return 'Gas price too low to replace pending transaction.';
  if (raw.includes('execution reverted'))    return raw.replace('execution reverted: ', '').replace('execution reverted', 'Transaction reverted by contract.');

  return raw;
}
