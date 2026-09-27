export class InvalidABIError extends Error {
  readonly code = 'INVALID_ABI' as const;

  constructor(message: string) {
    super(`[abi-engine] ${message}`);
    this.name = 'InvalidABIError';
  }
}

export class UnsupportedABIItemError extends Error {
  readonly code = 'UNSUPPORTED_ABI_ITEM' as const;
  readonly itemType: string;

  constructor(itemType: string) {
    super(`[abi-engine] Unsupported ABI item type: "${itemType}"`);
    this.name = 'UnsupportedABIItemError';
    this.itemType = itemType;
  }
}

export class DuplicateFunctionError extends Error {
  readonly code = 'DUPLICATE_FUNCTION' as const;
  readonly functionName: string;

  constructor(name: string) {
    super(`[abi-engine] Duplicate function name detected: "${name}". Function overloads are not yet supported.`);
    this.name = 'DuplicateFunctionError';
    this.functionName = name;
  }
}
