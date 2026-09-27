// ─── ABI Engine ──────────────────────────────────────────────────────────────
// Parses raw ABI arrays, classifies functions, and generates TypeScript
// method signatures for use by the core SDK and the CLI.

export {
  parseABI,
  getFunctionMetadata,
  isWriteFunction,
  isPayableFunction,
  generateMethodSignature,
  generateAllMethodSignatures,
} from './parser';

export type {
  ParsedABI,
  FunctionMetadata,
  FunctionKind,
  GeneratedMethod,
  Abi,
  AbiFunction,
  AbiEvent,
  AbiConstructor,
  AbiParameter,
} from './types';

export {
  InvalidABIError,
  UnsupportedABIItemError,
  DuplicateFunctionError,
} from './errors';
