import type { Abi, AbiFunction, AbiEvent } from 'viem';
import type { AbiConstructor } from 'abitype';
import { InvalidABIError } from './errors';
import type { ParsedABI, FunctionMetadata, FunctionKind, GeneratedMethod } from './types';

// ─── ABI parser ──────────────────────────────────────────────────────────────

// Module-level WeakMap — ABIs defined as module constants (the 99% case) are
// parsed exactly once per process lifetime. No GC pressure; zero API changes.
const _parseCache = new WeakMap<object, ParsedABI>();

/**
 * Parse a raw ABI array and classify every item into read functions,
 * write functions, payable functions, events, and the constructor.
 *
 * Results are memoized by object identity — passing the same const ABI
 * reference across multiple calls costs only a single WeakMap lookup.
 *
 * @throws {InvalidABIError} when the input is not a valid ABI array
 */
export function parseABI(abi: Abi): ParsedABI {
  const hit = _parseCache.get(abi);
  if (hit) return hit;

  if (!Array.isArray(abi) || abi.length === 0) {
    throw new InvalidABIError('ABI must be a non-empty array');
  }

  const readFunctions: AbiFunction[] = [];
  const writeFunctions: AbiFunction[] = [];
  const payableFunctions: AbiFunction[] = [];
  const events: AbiEvent[] = [];
  let constructor: AbiConstructor | undefined;

  for (const item of abi) {
    if (!item || typeof item !== 'object' || !('type' in item)) {
      throw new InvalidABIError(`Invalid ABI item: ${JSON.stringify(item)}`);
    }

    switch (item.type) {
      case 'function': {
        const fn = item as AbiFunction;
        const sm = fn.stateMutability;

        if (sm === 'view' || sm === 'pure') {
          readFunctions.push(fn);
        } else if (sm === 'payable') {
          payableFunctions.push(fn);
          writeFunctions.push(fn);
        } else {
          // nonpayable
          writeFunctions.push(fn);
        }
        break;
      }

      case 'event':
        events.push(item as AbiEvent);
        break;

      case 'constructor':
        constructor = item as AbiConstructor;
        break;

      case 'fallback':
      case 'receive':
      case 'error':
        // Supported but not surfaced as callable methods
        break;

      default:
        // Unknown item — skip gracefully to stay forward-compatible
        break;
    }
  }

  const result: ParsedABI = { readFunctions, writeFunctions, payableFunctions, events, constructor };
  _parseCache.set(abi, result);
  return result;
}

// ─── Metadata helpers ─────────────────────────────────────────────────────────

/** Return rich metadata for a single ABI function */
export function getFunctionMetadata(fn: AbiFunction): FunctionMetadata {
  const sm = fn.stateMutability;
  let kind: FunctionKind;

  if (sm === 'view' || sm === 'pure') {
    kind = 'read';
  } else if (sm === 'payable') {
    kind = 'payable';
  } else {
    kind = 'write';
  }

  return {
    name: fn.name,
    kind,
    inputs: [...(fn.inputs ?? [])],
    outputs: [...(fn.outputs ?? [])],
    stateMutability: fn.stateMutability,
  };
}

/** Check whether a function mutates state (requires a signer) */
export function isWriteFunction(fn: AbiFunction): boolean {
  return fn.stateMutability !== 'view' && fn.stateMutability !== 'pure';
}

/** Check whether a function can receive ETH */
export function isPayableFunction(fn: AbiFunction): boolean {
  return fn.stateMutability === 'payable';
}

// ─── TypeScript signature generation ─────────────────────────────────────────

/** Map Solidity ABI types to approximate TypeScript types */
function solidityTypeToTS(abiType: string): string {
  if (abiType.endsWith('[]')) return `${solidityTypeToTS(abiType.slice(0, -2))}[]`;
  if (abiType.startsWith('uint') || abiType.startsWith('int')) return 'bigint';
  if (abiType === 'address') return '`0x${string}`';
  if (abiType === 'bool') return 'boolean';
  if (abiType.startsWith('bytes')) return '`0x${string}`';
  if (abiType === 'string') return 'string';
  if (abiType === 'tuple') return 'Record<string, unknown>';
  return 'unknown';
}

/**
 * Generate a human-readable TypeScript method signature from an ABI function.
 * Useful for tooling, code generation, and documentation.
 */
export function generateMethodSignature(fn: AbiFunction): GeneratedMethod {
  const sm = fn.stateMutability;
  const kind: FunctionKind =
    sm === 'view' || sm === 'pure' ? 'read' : sm === 'payable' ? 'payable' : 'write';

  const params = (fn.inputs ?? []).map((p, i) => ({
    name: p.name || `arg${i}`,
    type: solidityTypeToTS(p.type),
  }));

  const paramStr = params.map(p => `${p.name}: ${p.type}`).join(', ');

  let returnType: string;
  const outputs = fn.outputs ?? [];
  if (outputs.length === 0) {
    returnType = kind === 'read' ? 'void' : 'TransactionResult';
  } else if (outputs.length === 1) {
    returnType = solidityTypeToTS(outputs[0].type);
  } else {
    returnType = `[${outputs.map(o => solidityTypeToTS(o.type)).join(', ')}]`;
  }

  const asyncReturn = kind === 'read' ? `Promise<${returnType}>` : 'Promise<TransactionResult>';
  const signature = `${fn.name}(${paramStr}): ${asyncReturn}`;

  return { name: fn.name, kind, signature, params };
}

/**
 * Generate TypeScript method signatures for all functions in a parsed ABI.
 * Used by the CLI to produce fully typed contract client code.
 */
export function generateAllMethodSignatures(parsed: ParsedABI): GeneratedMethod[] {
  const all = [...parsed.readFunctions, ...parsed.writeFunctions];
  return all.map(generateMethodSignature);
}
