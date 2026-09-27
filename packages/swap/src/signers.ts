import { numberToHex, type WalletClient } from 'viem';
import type { ChainInfo, EvmSigner } from './types';

interface Eip1193Like {
  request(args: { method: string; params?: unknown[] | object }): Promise<any>;
}

/**
 * Wrap any EIP-1193 provider (window.ethereum, WalletConnect, Privy, …).
 * Pass `getChain` so unknown chains can be added to the wallet automatically.
 */
export function evmSignerFromEip1193(provider: Eip1193Like, getChain?: (chainId: number) => ChainInfo | undefined): EvmSigner {
  const getAddress = async () => {
    let accounts: string[] = await provider.request({ method: 'eth_accounts' });
    if (!accounts?.length) accounts = await provider.request({ method: 'eth_requestAccounts' });
    if (!accounts?.length) throw new Error('No account connected');
    return accounts[0];
  };

  return {
    getAddress,
    async getChainId() {
      return Number(await provider.request({ method: 'eth_chainId' }));
    },
    async switchChain(chainId) {
      try {
        await provider.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: numberToHex(chainId) }] });
      } catch (err: any) {
        const chain = getChain?.(chainId);
        // 4902 = chain not added to the wallet
        if ((err?.code === 4902 || err?.data?.originalError?.code === 4902) && chain) {
          await provider.request({
            method: 'wallet_addEthereumChain',
            params: [{
              chainId: numberToHex(chainId),
              chainName: chain.name,
              nativeCurrency: { name: chain.nativeCurrency.name, symbol: chain.nativeCurrency.symbol, decimals: chain.nativeCurrency.decimals },
              rpcUrls: chain.rpcUrls,
              blockExplorerUrls: chain.explorerUrl ? [chain.explorerUrl] : undefined,
            }],
          });
          return;
        }
        throw err;
      }
    },
    async sendTransaction(tx) {
      const from = await getAddress();
      return provider.request({
        method: 'eth_sendTransaction',
        params: [{
          from,
          to: tx.to,
          data: tx.data,
          value: numberToHex(BigInt(tx.value ?? '0')),
          ...(tx.gas ? { gas: numberToHex(BigInt(tx.gas)) } : {}),
        }],
      });
    },
  };
}

/** Wrap a viem WalletClient (e.g. from wagmi's `useWalletClient`). */
export function evmSignerFromViem(client: WalletClient): EvmSigner {
  return {
    async getAddress() {
      if (client.account) return client.account.address;
      const [addr] = await client.getAddresses();
      return addr;
    },
    getChainId: () => client.getChainId(),
    switchChain: (id) => client.switchChain({ id }),
    async sendTransaction(tx) {
      const account = client.account ?? (await client.getAddresses())[0];
      return client.sendTransaction({
        account,
        chain: null,
        to: tx.to as `0x${string}`,
        data: tx.data as `0x${string}`,
        value: BigInt(tx.value ?? '0'),
        gas: tx.gas ? BigInt(tx.gas) : undefined,
      } as any);
    },
  };
}
