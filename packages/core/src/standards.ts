import { erc20Abi, type Address, type Abi } from 'viem';
import type { ContractInstance, TransactionResult } from './types';

// ─── ERC-20 ───────────────────────────────────────────────────────────────────

export const ERC20_ABI = erc20Abi;

export interface Erc20Contract {
  name(): Promise<string>;
  symbol(): Promise<string>;
  decimals(): Promise<number>;
  totalSupply(): Promise<bigint>;
  balanceOf(owner: Address): Promise<bigint>;
  allowance(owner: Address, spender: Address): Promise<bigint>;
  transfer(to: Address, amount: bigint): Promise<TransactionResult>;
  transferFrom(from: Address, to: Address, amount: bigint): Promise<TransactionResult>;
  approve(spender: Address, amount: bigint): Promise<TransactionResult>;
  on: ContractInstance['on'];
  estimateGas: ContractInstance['estimateGas'];
  readonly _address: Address;
  readonly _abi: Abi;
}

// ─── ERC-721 ──────────────────────────────────────────────────────────────────
// Single safeTransferFrom overload (3-arg) to avoid ABI duplicate conflicts.
// Includes tokenURI + totalSupply (ERC721Metadata / ERC721Enumerable extensions
// present on virtually every deployed NFT contract).

export const ERC721_ABI = [
  { type: 'function', name: 'name',              stateMutability: 'view',        inputs: [],                                                                                        outputs: [{ type: 'string' }]  },
  { type: 'function', name: 'symbol',            stateMutability: 'view',        inputs: [],                                                                                        outputs: [{ type: 'string' }]  },
  { type: 'function', name: 'tokenURI',          stateMutability: 'view',        inputs: [{ name: 'tokenId',  type: 'uint256' }],                                                   outputs: [{ type: 'string' }]  },
  { type: 'function', name: 'totalSupply',       stateMutability: 'view',        inputs: [],                                                                                        outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'ownerOf',           stateMutability: 'view',        inputs: [{ name: 'tokenId',  type: 'uint256' }],                                                   outputs: [{ type: 'address' }] },
  { type: 'function', name: 'balanceOf',         stateMutability: 'view',        inputs: [{ name: 'owner',    type: 'address' }],                                                   outputs: [{ type: 'uint256' }] },
  { type: 'function', name: 'getApproved',       stateMutability: 'view',        inputs: [{ name: 'tokenId',  type: 'uint256' }],                                                   outputs: [{ type: 'address' }] },
  { type: 'function', name: 'isApprovedForAll',  stateMutability: 'view',        inputs: [{ name: 'owner',    type: 'address' }, { name: 'operator',  type: 'address' }],           outputs: [{ type: 'bool' }]    },
  { type: 'function', name: 'transferFrom',      stateMutability: 'nonpayable',  inputs: [{ name: 'from',     type: 'address' }, { name: 'to', type: 'address' }, { name: 'tokenId', type: 'uint256' }], outputs: [] },
  { type: 'function', name: 'safeTransferFrom',  stateMutability: 'nonpayable',  inputs: [{ name: 'from',     type: 'address' }, { name: 'to', type: 'address' }, { name: 'tokenId', type: 'uint256' }], outputs: [] },
  { type: 'function', name: 'approve',           stateMutability: 'nonpayable',  inputs: [{ name: 'to',       type: 'address' }, { name: 'tokenId', type: 'uint256' }],             outputs: [] },
  { type: 'function', name: 'setApprovalForAll', stateMutability: 'nonpayable',  inputs: [{ name: 'operator', type: 'address' }, { name: 'approved', type: 'bool'    }],            outputs: [] },
  { type: 'event',    name: 'Transfer',          inputs: [{ indexed: true, name: 'from', type: 'address' }, { indexed: true, name: 'to',       type: 'address' }, { indexed: true, name: 'tokenId',  type: 'uint256' }] },
  { type: 'event',    name: 'Approval',          inputs: [{ indexed: true, name: 'owner', type: 'address' }, { indexed: true, name: 'approved', type: 'address' }, { indexed: true, name: 'tokenId',  type: 'uint256' }] },
  { type: 'event',    name: 'ApprovalForAll',    inputs: [{ indexed: true, name: 'owner', type: 'address' }, { indexed: true, name: 'operator', type: 'address' }, { name: 'approved', type: 'bool' }] },
] as const;

export interface Erc721Contract {
  name(): Promise<string>;
  symbol(): Promise<string>;
  tokenURI(tokenId: bigint): Promise<string>;
  totalSupply(): Promise<bigint>;
  ownerOf(tokenId: bigint): Promise<Address>;
  balanceOf(owner: Address): Promise<bigint>;
  getApproved(tokenId: bigint): Promise<Address>;
  isApprovedForAll(owner: Address, operator: Address): Promise<boolean>;
  transferFrom(from: Address, to: Address, tokenId: bigint): Promise<TransactionResult>;
  safeTransferFrom(from: Address, to: Address, tokenId: bigint): Promise<TransactionResult>;
  approve(to: Address, tokenId: bigint): Promise<TransactionResult>;
  setApprovalForAll(operator: Address, approved: boolean): Promise<TransactionResult>;
  on: ContractInstance['on'];
  estimateGas: ContractInstance['estimateGas'];
  readonly _address: Address;
  readonly _abi: Abi;
}

// ─── ERC-1155 ─────────────────────────────────────────────────────────────────

export const ERC1155_ABI = [
  { type: 'function', name: 'uri',                   stateMutability: 'view',       inputs: [{ name: 'id',       type: 'uint256' }],                                                                                                                                                outputs: [{ type: 'string' }]     },
  { type: 'function', name: 'balanceOf',             stateMutability: 'view',       inputs: [{ name: 'account',  type: 'address' }, { name: 'id',       type: 'uint256' }],                                                                                                         outputs: [{ type: 'uint256' }]    },
  { type: 'function', name: 'balanceOfBatch',        stateMutability: 'view',       inputs: [{ name: 'accounts', type: 'address[]' }, { name: 'ids',     type: 'uint256[]' }],                                                                                                      outputs: [{ type: 'uint256[]' }]  },
  { type: 'function', name: 'isApprovedForAll',      stateMutability: 'view',       inputs: [{ name: 'account',  type: 'address' }, { name: 'operator',  type: 'address' }],                                                                                                        outputs: [{ type: 'bool' }]       },
  { type: 'function', name: 'setApprovalForAll',     stateMutability: 'nonpayable', inputs: [{ name: 'operator', type: 'address' }, { name: 'approved',  type: 'bool'    }],                                                                                                        outputs: []                       },
  { type: 'function', name: 'safeTransferFrom',      stateMutability: 'nonpayable', inputs: [{ name: 'from',     type: 'address' }, { name: 'to',        type: 'address' }, { name: 'id',      type: 'uint256'   }, { name: 'amount',  type: 'uint256'   }, { name: 'data', type: 'bytes' }], outputs: [] },
  { type: 'function', name: 'safeBatchTransferFrom', stateMutability: 'nonpayable', inputs: [{ name: 'from',     type: 'address' }, { name: 'to',        type: 'address' }, { name: 'ids',     type: 'uint256[]' }, { name: 'amounts', type: 'uint256[]' }, { name: 'data', type: 'bytes' }], outputs: [] },
  { type: 'event',    name: 'TransferSingle',        inputs: [{ indexed: true, name: 'operator', type: 'address' }, { indexed: true, name: 'from', type: 'address' }, { indexed: true, name: 'to',  type: 'address' }, { name: 'id',     type: 'uint256'   }, { name: 'value',   type: 'uint256'   }] },
  { type: 'event',    name: 'TransferBatch',         inputs: [{ indexed: true, name: 'operator', type: 'address' }, { indexed: true, name: 'from', type: 'address' }, { indexed: true, name: 'to',  type: 'address' }, { name: 'ids',    type: 'uint256[]' }, { name: 'values',  type: 'uint256[]' }] },
  { type: 'event',    name: 'ApprovalForAll',        inputs: [{ indexed: true, name: 'account',  type: 'address' }, { indexed: true, name: 'operator', type: 'address' }, { name: 'approved', type: 'bool' }] },
] as const;

export interface Erc1155Contract {
  uri(id: bigint): Promise<string>;
  balanceOf(account: Address, id: bigint): Promise<bigint>;
  balanceOfBatch(accounts: Address[], ids: bigint[]): Promise<bigint[]>;
  isApprovedForAll(account: Address, operator: Address): Promise<boolean>;
  setApprovalForAll(operator: Address, approved: boolean): Promise<TransactionResult>;
  safeTransferFrom(from: Address, to: Address, id: bigint, amount: bigint, data: `0x${string}`): Promise<TransactionResult>;
  safeBatchTransferFrom(from: Address, to: Address, ids: bigint[], amounts: bigint[], data: `0x${string}`): Promise<TransactionResult>;
  on: ContractInstance['on'];
  estimateGas: ContractInstance['estimateGas'];
  readonly _address: Address;
  readonly _abi: Abi;
}
