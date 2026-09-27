import type { Abi, AbiFunction, AbiEvent, AbiParameter } from 'viem';
// AbiConstructor lives in abitype (viem's peer dep), re-exported here for convenience
import type { AbiConstructor } from 'abitype';

export type { Abi, AbiFunction, AbiEvent, AbiConstructor, AbiParameter };

// ─── Parsed ABI ──────────────────────────────────────────────────────────────

export interface ParsedABI {
  /** view / pure functions — safe to call without a signer */
  readFunctions: AbiFunction[];
  /** nonpayable / payable functions — require a signer */
  writeFunctions: AbiFunction[];
  /** payable subset of writeFunctions */
  payableFunctions: AbiFunction[];
  /** all events declared on the contract */
  events: AbiEvent[];
  /** the constructor, if present */
  constructor?: AbiConstructor;
}

// ─── Function metadata ───────────────────────────────────────────────────────

export type FunctionKind = 'read' | 'write' | 'payable';

export interface FunctionMetadata {
  name: string;
  kind: FunctionKind;
  inputs: AbiParameter[];
  outputs: AbiParameter[];
  stateMutability: AbiFunction['stateMutability'];
}

// ─── Method generation ───────────────────────────────────────────────────────

export interface GeneratedMethod {
  name: string;
  kind: FunctionKind;
  /** Human-readable TypeScript signature */
  signature: string;
  /** Parameter names + types */
  params: Array<{ name: string; type: string }>;
}
