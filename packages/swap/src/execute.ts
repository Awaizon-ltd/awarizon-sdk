import { createPublicClient, encodeFunctionData, erc20Abi, http, maxUint256, type Address, type Hash } from 'viem';
import { SignerMissingError, SwapError, toSwapError } from './errors';
import { fetchLifiStatus } from './providers/lifi';
import type { QuoteContext, SwapProviderAdapter } from './providers/types';
import type { ChainInfo, ExecutionResult, ExecutionUpdate, Quote, Signers, SolanaSigner, SwapClientConfig } from './types';
import { explorerTxLink, isValueNative, publicKeyToString, sleep } from './utils';

export interface ExecuteOptions {
  onUpdate?: (u: ExecutionUpdate) => void;
  signal?: AbortSignal;
  /** 'exact' approves only the swap amount (default); 'infinite' approves max uint256. */
  approval?: 'exact' | 'infinite';
  /** Max time to wait for a bridge to complete. Default 30 min. */
  bridgeTimeoutMs?: number;
}

export interface ExecuteDeps {
  config: SwapClientConfig;
  provider: SwapProviderAdapter;
  fromChain: ChainInfo;
  toChain: ChainInfo;
  buildContext: (fromAddress: string, toAddress: string) => QuoteContext;
  fetchImpl: typeof fetch;
}

// Tokens that revert on approve(x) when the current allowance is non-zero
const RESET_APPROVAL_TOKENS = new Set(['1:0xdac17f958d2ee523a2206206994597c13d831ec7']);

export async function executeQuote(quote: Quote, signers: Signers, deps: ExecuteDeps, opts: ExecuteOptions = {}): Promise<ExecutionResult> {
  const { fromChain, toChain } = deps;
  const emit = (u: ExecutionUpdate) => opts.onUpdate?.(u);

  // Work out sender/recipient from the connected wallets
  const fromAddress = fromChain.type === 'evm'
    ? await requireEvm(signers).getAddress()
    : requireSolanaKey(signers.solana);
  let toAddress = quote.request.toAddress;
  if (!toAddress) {
    if (toChain.type === fromChain.type) toAddress = fromAddress;
    else toAddress = toChain.type === 'evm' ? await signers.evm?.getAddress() : publicKeyToString(signers.solana?.publicKey);
  }
  if (!toAddress) throw new SignerMissingError(toChain.type === 'evm' ? 'evm' : 'solana');

  try {
    emit({ stage: 'preparing', message: 'Preparing transaction…' });
    const ctx = deps.buildContext(fromAddress, toAddress);
    const { quote: finalQuote, execution } = await deps.provider.buildExecution(
      { ...quote, request: { ...quote.request, fromAddress, toAddress } },
      ctx,
    );

    let txHash: string;
    if (execution.kind === 'evm') {
      txHash = await runEvm(finalQuote, execution, signers, deps, opts, emit);
    } else {
      if (!execution.serializedTx) throw new SwapError('Provider did not return a Solana transaction', 'NO_TRANSACTION');
      txHash = await runSolana(execution.serializedTx, signers.solana!, deps, opts, emit);
    }
    const txLink = explorerTxLink(fromChain, txHash);

    if (!finalQuote.crossChain) {
      emit({ stage: 'done', message: 'Swap complete', txHash, txLink });
      return { status: 'done', txHash, txLink, toAmount: finalQuote.toAmount };
    }

    return await waitForBridge(finalQuote, txHash, deps, opts, emit);
  } catch (err) {
    const e = toSwapError(err);
    emit({ stage: 'failed', message: e.message });
    throw e;
  }
}

// ─── EVM ──────────────────────────────────────────────────────────────────────

async function runEvm(
  quote: Quote,
  execution: Extract<Quote['execution'], { kind: 'evm' }>,
  signers: Signers,
  deps: ExecuteDeps,
  opts: ExecuteOptions,
  emit: (u: ExecutionUpdate) => void,
): Promise<string> {
  const signer = requireEvm(signers);
  const { fromChain } = deps;
  if (!execution.tx) throw new SwapError('Provider did not return a transaction', 'NO_TRANSACTION');

  if ((await signer.getChainId()) !== execution.chainId) {
    emit({ stage: 'switching-chain', message: `Switch your wallet to ${fromChain.name}` });
    await signer.switchChain(execution.chainId);
  }

  const rpc = deps.config.rpcUrls?.[fromChain.chainId] ?? fromChain.rpcUrls[0];
  const client = createPublicClient({ transport: http(rpc) });
  const owner = (await signer.getAddress()) as Address;

  // ERC-20 allowance
  if (execution.approvalAddress && !isValueNative(quote.fromToken, fromChain)) {
    const token = quote.fromToken.address as Address;
    const spender = execution.approvalAddress as Address;
    const needed = BigInt(quote.fromAmount);
    const current = await client.readContract({ address: token, abi: erc20Abi, functionName: 'allowance', args: [owner, spender] });

    if (current < needed) {
      const approve = async (amount: bigint) => {
        const hash = await signer.sendTransaction({
          chainId: execution.chainId,
          to: token,
          data: encodeFunctionData({ abi: erc20Abi, functionName: 'approve', args: [spender, amount] }),
          value: '0',
        });
        emit({ stage: 'approving', message: `Approving ${quote.fromToken.symbol}…`, txHash: hash, txLink: explorerTxLink(fromChain, hash) });
        const r = await client.waitForTransactionReceipt({ hash: hash as Hash });
        if (r.status !== 'success') throw new SwapError('Approval transaction reverted', 'APPROVAL_FAILED');
      };

      emit({ stage: 'approving', message: `Approve ${quote.fromToken.symbol} in your wallet` });
      if (current > 0n && RESET_APPROVAL_TOKENS.has(`${fromChain.chainId}:${token.toLowerCase()}`)) await approve(0n);
      await approve(opts.approval === 'infinite' ? maxUint256 : needed);
      emit({ stage: 'approved', message: `${quote.fromToken.symbol} approved` });
    }
  }

  emit({ stage: 'signing', message: 'Confirm the swap in your wallet' });
  const hash = await signer.sendTransaction({ chainId: execution.chainId, ...execution.tx });
  emit({ stage: 'submitted', message: 'Transaction submitted', txHash: hash, txLink: explorerTxLink(fromChain, hash) });

  emit({ stage: 'confirming', message: 'Waiting for confirmation…', txHash: hash, txLink: explorerTxLink(fromChain, hash) });
  const receipt = await client.waitForTransactionReceipt({ hash: hash as Hash, timeout: 5 * 60_000 });
  if (receipt.status !== 'success') throw new SwapError('Swap transaction reverted', 'TX_REVERTED');
  return hash;
}

// ─── Solana ───────────────────────────────────────────────────────────────────

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function loadSolanaWeb3() {
  try {
    return await import('@solana/web3.js');
  } catch {
    throw new SwapError('Solana swaps need @solana/web3.js — install it alongside @awarizon/swap', 'MISSING_DEPENDENCY');
  }
}

async function runSolana(
  serializedTx: string,
  signer: SolanaSigner,
  deps: ExecuteDeps,
  opts: ExecuteOptions,
  emit: (u: ExecutionUpdate) => void,
): Promise<string> {
  const { VersionedTransaction, Connection } = await loadSolanaWeb3();
  const rpc = deps.config.rpcUrls?.[deps.fromChain.chainId] ?? deps.fromChain.rpcUrls[0];
  const connection = new Connection(rpc, 'confirmed');
  const tx = VersionedTransaction.deserialize(base64ToBytes(serializedTx));

  emit({ stage: 'signing', message: 'Approve the transaction in your wallet' });
  let signature: string;
  let raw: Uint8Array | undefined;
  if (signer.signAndSendTransaction) {
    const res = await signer.signAndSendTransaction(tx);
    signature = typeof res === 'string' ? res : res.signature;
  } else if (signer.signTransaction) {
    const signed = await signer.signTransaction(tx);
    raw = signed.serialize();
    signature = await connection.sendRawTransaction(raw, { skipPreflight: false, maxRetries: 2 });
  } else {
    throw new SwapError('Solana wallet cannot sign transactions', 'SIGNER_UNSUPPORTED');
  }

  const link = explorerTxLink(deps.fromChain, signature);
  emit({ stage: 'submitted', message: 'Transaction submitted', txHash: signature, txLink: link });
  emit({ stage: 'confirming', message: 'Waiting for confirmation…', txHash: signature, txLink: link });

  // Poll + rebroadcast until confirmed or the blockhash expires (~60–90s)
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const { value } = await connection.getSignatureStatuses([signature]);
    const s = value[0];
    if (s?.err) throw new SwapError(`Transaction failed: ${JSON.stringify(s.err)}`, 'TX_REVERTED');
    if (s?.confirmationStatus === 'confirmed' || s?.confirmationStatus === 'finalized') return signature;
    if (raw) void connection.sendRawTransaction(raw, { skipPreflight: true, maxRetries: 0 }).catch(() => {});
    await sleep(2_000, opts.signal);
  }
  throw new SwapError('Transaction was not confirmed in time — check the explorer before retrying', 'TX_TIMEOUT');
}

// ─── Cross-chain ──────────────────────────────────────────────────────────────

async function waitForBridge(
  quote: Quote,
  txHash: string,
  deps: ExecuteDeps,
  opts: ExecuteOptions,
  emit: (u: ExecutionUpdate) => void,
): Promise<ExecutionResult> {
  const txLink = explorerTxLink(deps.fromChain, txHash);
  const bridge = (quote.raw as any)?.tool;
  const deadline = Date.now() + (opts.bridgeTimeoutMs ?? 30 * 60_000);
  emit({ stage: 'bridging', message: `Bridging to ${deps.toChain.name}…`, txHash, txLink });

  while (Date.now() < deadline) {
    await sleep(5_000, opts.signal);
    let s;
    try {
      s = await fetchLifiStatus(deps.config, { txHash, fromChain: deps.fromChain, toChain: deps.toChain, bridge }, deps.fetchImpl);
    } catch {
      continue; // status endpoint can 404 until the tx is indexed
    }
    if (s.status === 'DONE') {
      const partial = s.substatus === 'PARTIAL' || s.substatus === 'REFUNDED';
      const u = {
        stage: 'done' as const,
        message: partial ? (s.substatusMessage ?? 'Completed with a different token than requested') : 'Bridge complete',
        txHash, txLink, receivingTxHash: s.receiving?.txHash, receivingTxLink: s.receiving?.txLink,
      };
      emit(u);
      return { status: 'done', txHash, txLink, receivingTxHash: u.receivingTxHash, receivingTxLink: u.receivingTxLink, toAmount: s.receiving?.amount };
    }
    if (s.status === 'FAILED' || s.status === 'INVALID') {
      throw new SwapError(s.substatusMessage ?? 'Bridge transfer failed', 'BRIDGE_FAILED');
    }
    emit({ stage: 'bridging', message: s.substatusMessage ?? `Bridging to ${deps.toChain.name}…`, txHash, txLink });
  }
  throw new SwapError('Bridge is taking longer than expected — funds are safe; track it with the transaction link', 'BRIDGE_TIMEOUT');
}

// ─── helpers ──────────────────────────────────────────────────────────────────

function requireEvm(signers: Signers) {
  if (!signers.evm) throw new SignerMissingError('evm');
  return signers.evm;
}

function requireSolanaKey(signer?: SolanaSigner): string {
  const pk = publicKeyToString(signer?.publicKey);
  if (!pk) throw new SignerMissingError('solana');
  return pk;
}
