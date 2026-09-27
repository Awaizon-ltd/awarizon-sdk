import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import os   from 'node:os';
import path from 'node:path';
import fs   from 'fs-extra';
import {
  detectPackageManager,
  installCmd,
  devCmd,
  toPascalCase,
  resolveTemplateDir,
  processTemplate,
} from '../src/helpers';
import type { Template, Language, PackageManager } from '../src/helpers';

// ─── detectPackageManager ─────────────────────────────────────────────────────

describe('detectPackageManager', () => {
  const originalUA = process.env.npm_config_user_agent;

  afterEach(() => {
    if (originalUA === undefined) {
      delete process.env.npm_config_user_agent;
    } else {
      process.env.npm_config_user_agent = originalUA;
    }
  });

  it('returns "pnpm" when user agent starts with "pnpm"', () => {
    process.env.npm_config_user_agent = 'pnpm/8.15.0 npm/? node/v20.0.0 linux x64';
    expect(detectPackageManager()).toBe('pnpm');
  });

  it('returns "yarn" when user agent starts with "yarn"', () => {
    process.env.npm_config_user_agent = 'yarn/1.22.21 npm/? node/v20.0.0 linux x64';
    expect(detectPackageManager()).toBe('yarn');
  });

  it('returns "bun" when user agent starts with "bun"', () => {
    process.env.npm_config_user_agent = 'bun/1.1.0 npm/? node/v20.0.0 linux x64';
    expect(detectPackageManager()).toBe('bun');
  });

  it('returns "npm" when user agent starts with "npm"', () => {
    process.env.npm_config_user_agent = 'npm/10.2.0 node/v20.0.0 linux x64';
    expect(detectPackageManager()).toBe('npm');
  });

  it('returns "npm" when user agent is an empty string', () => {
    process.env.npm_config_user_agent = '';
    expect(detectPackageManager()).toBe('npm');
  });

  it('returns "npm" when user agent env var is not set', () => {
    delete process.env.npm_config_user_agent;
    expect(detectPackageManager()).toBe('npm');
  });
});

// ─── installCmd ───────────────────────────────────────────────────────────────

describe('installCmd', () => {
  it('yarn → "yarn" (no install subcommand)', () => {
    expect(installCmd('yarn')).toBe('yarn');
  });

  it('npm → "npm install"', () => {
    expect(installCmd('npm')).toBe('npm install');
  });

  it('pnpm → "pnpm install"', () => {
    expect(installCmd('pnpm')).toBe('pnpm install');
  });

  it('bun → "bun install"', () => {
    expect(installCmd('bun')).toBe('bun install');
  });
});

// ─── devCmd ───────────────────────────────────────────────────────────────────

describe('devCmd', () => {
  const cases: Array<[PackageManager, Template, string]> = [
    // npm
    ['npm',  'nextjs', 'npm run dev'],
    ['npm',  'react',  'npm run dev'],
    ['npm',  'expo',   'npm run start'],
    // pnpm
    ['pnpm', 'nextjs', 'pnpm dev'],
    ['pnpm', 'react',  'pnpm dev'],
    ['pnpm', 'expo',   'pnpm start'],
    // yarn
    ['yarn', 'nextjs', 'yarn dev'],
    ['yarn', 'react',  'yarn dev'],
    ['yarn', 'expo',   'yarn start'],
    // bun
    ['bun',  'nextjs', 'bun run dev'],
    ['bun',  'react',  'bun run dev'],
    ['bun',  'expo',   'bun run start'],
  ];

  for (const [pm, template, expected] of cases) {
    it(`${pm} + ${template} → "${expected}"`, () => {
      expect(devCmd(pm, template)).toBe(expected);
    });
  }

  it('expo always uses "start" instead of "dev"', () => {
    for (const pm of ['npm', 'pnpm', 'yarn', 'bun'] as PackageManager[]) {
      expect(devCmd(pm, 'expo')).toContain('start');
      expect(devCmd(pm, 'expo')).not.toContain('dev');
    }
  });

  it('nextjs and react always use "dev"', () => {
    for (const pm of ['npm', 'pnpm', 'yarn', 'bun'] as PackageManager[]) {
      expect(devCmd(pm, 'nextjs')).toContain('dev');
      expect(devCmd(pm, 'react')).toContain('dev');
    }
  });
});

// ─── toPascalCase ─────────────────────────────────────────────────────────────

describe('toPascalCase', () => {
  it('converts kebab-case to PascalCase', () => {
    expect(toPascalCase('my-web3-app')).toBe('MyWeb3App');
  });

  it('converts snake_case to PascalCase', () => {
    expect(toPascalCase('my_web3_app')).toBe('MyWeb3App');
  });

  it('converts space-separated words to PascalCase', () => {
    expect(toPascalCase('hello world')).toBe('HelloWorld');
  });

  it('capitalizes a single lowercase word', () => {
    expect(toPascalCase('simple')).toBe('Simple');
  });

  it('handles a single uppercase word unchanged', () => {
    expect(toPascalCase('Already')).toBe('Already');
  });

  it('handles mixed separators (kebab + underscore)', () => {
    expect(toPascalCase('hello-world_test')).toBe('HelloWorldTest');
  });

  it('handles react-native-style names', () => {
    expect(toPascalCase('react-native-app')).toBe('ReactNativeApp');
  });

  it('handles a two-word kebab name', () => {
    expect(toPascalCase('my-app')).toBe('MyApp');
  });

  it('preserves numbers in the string', () => {
    expect(toPascalCase('web3-dapp')).toBe('Web3Dapp');
  });

  it('handles consecutive separators', () => {
    expect(toPascalCase('a--b')).toBe('AB');
  });
});

// ─── resolveTemplateDir ───────────────────────────────────────────────────────

describe('resolveTemplateDir', () => {
  const cases: Array<[Template, Language, string]> = [
    ['nextjs', 'ts', 'nextjs'],
    ['nextjs', 'js', 'nextjs-js'],
    ['react',  'ts', 'react'],
    ['react',  'js', 'react-js'],
    ['expo',   'ts', 'expo'],
    ['expo',   'js', 'expo-js'],
  ];

  for (const [template, lang, expected] of cases) {
    it(`(${template}, ${lang}) → "${expected}"`, () => {
      expect(resolveTemplateDir(template, lang)).toBe(expected);
    });
  }

  it('TypeScript templates have no suffix', () => {
    for (const t of ['nextjs', 'react', 'expo'] as Template[]) {
      expect(resolveTemplateDir(t, 'ts')).not.toContain('-js');
    }
  });

  it('JavaScript templates always end with "-js"', () => {
    for (const t of ['nextjs', 'react', 'expo'] as Template[]) {
      expect(resolveTemplateDir(t, 'js')).toMatch(/-js$/);
    }
  });
});

// ─── processTemplate ──────────────────────────────────────────────────────────

describe('processTemplate', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'create-app-test-'));
  });

  afterEach(async () => {
    await fs.remove(tmpDir);
  });

  it('replaces {{project-name}} with the project name', async () => {
    await fs.writeFile(path.join(tmpDir, 'package.json'), '{"name": "{{project-name}}"}');
    await processTemplate(tmpDir, 'my-app', 'awz_live_abc');
    const result = await fs.readFile(path.join(tmpDir, 'package.json'), 'utf-8');
    expect(result).toBe('{"name": "my-app"}');
  });

  it('replaces {{ProjectName}} with the PascalCase project name', async () => {
    await fs.writeFile(path.join(tmpDir, 'App.tsx'), 'export default function {{ProjectName}}() {}');
    await processTemplate(tmpDir, 'my-app', '');
    const result = await fs.readFile(path.join(tmpDir, 'App.tsx'), 'utf-8');
    expect(result).toBe('export default function MyApp() {}');
  });

  it('replaces {{API_KEY}} with the provided api key', async () => {
    await fs.writeFile(path.join(tmpDir, '.env.local'), 'AWARIZON_API_KEY={{API_KEY}}');
    await processTemplate(tmpDir, 'demo', 'awz_live_secret');
    const result = await fs.readFile(path.join(tmpDir, '.env.local'), 'utf-8');
    expect(result).toBe('AWARIZON_API_KEY=awz_live_secret');
  });

  it('replaces all three placeholders in a single file', async () => {
    const content = '# {{project-name}}\n\nconst app = new {{ProjectName}}();\nconst key = "{{API_KEY}}";\n';
    await fs.writeFile(path.join(tmpDir, 'README.md'), content);
    await processTemplate(tmpDir, 'my-web3-app', 'awz_live_xyz');
    const result = await fs.readFile(path.join(tmpDir, 'README.md'), 'utf-8');
    expect(result).toContain('# my-web3-app');
    expect(result).toContain('new MyWeb3App()');
    expect(result).toContain('"awz_live_xyz"');
  });

  it('replaces multiple occurrences of the same placeholder in one file', async () => {
    await fs.writeFile(path.join(tmpDir, 'config.ts'), '{{project-name}} {{project-name}} {{project-name}}');
    await processTemplate(tmpDir, 'demo', '');
    const result = await fs.readFile(path.join(tmpDir, 'config.ts'), 'utf-8');
    expect(result).toBe('demo demo demo');
  });

  it('recursively processes files inside subdirectories', async () => {
    const subDir = path.join(tmpDir, 'src', 'components');
    await fs.ensureDir(subDir);
    await fs.writeFile(path.join(subDir, 'Header.tsx'), '<h1>{{project-name}}</h1>');
    await processTemplate(tmpDir, 'my-app', '');
    const result = await fs.readFile(path.join(subDir, 'Header.tsx'), 'utf-8');
    expect(result).toBe('<h1>my-app</h1>');
  });

  it('leaves files unchanged when they contain no placeholders', async () => {
    const original = 'This file has no placeholders.';
    await fs.writeFile(path.join(tmpDir, 'static.txt'), original);
    await processTemplate(tmpDir, 'my-app', 'key');
    const result = await fs.readFile(path.join(tmpDir, 'static.txt'), 'utf-8');
    expect(result).toBe(original);
  });

  it('replaces {{API_KEY}} with empty string when apiKey is ""', async () => {
    await fs.writeFile(path.join(tmpDir, '.env'), 'KEY={{API_KEY}}');
    await processTemplate(tmpDir, 'app', '');
    const result = await fs.readFile(path.join(tmpDir, '.env'), 'utf-8');
    expect(result).toBe('KEY=');
  });

  it('works correctly with kebab-case project names in PascalCase slot', async () => {
    await fs.writeFile(path.join(tmpDir, 'index.ts'), 'class {{ProjectName}} {}');
    await processTemplate(tmpDir, 'my-defi-protocol', '');
    const result = await fs.readFile(path.join(tmpDir, 'index.ts'), 'utf-8');
    expect(result).toBe('class MyDefiProtocol {}');
  });

  it('processes multiple files in the same directory', async () => {
    await fs.writeFile(path.join(tmpDir, 'a.ts'), '{{project-name}}');
    await fs.writeFile(path.join(tmpDir, 'b.ts'), '{{ProjectName}}');
    await processTemplate(tmpDir, 'cool-app', '');
    expect(await fs.readFile(path.join(tmpDir, 'a.ts'), 'utf-8')).toBe('cool-app');
    expect(await fs.readFile(path.join(tmpDir, 'b.ts'), 'utf-8')).toBe('CoolApp');
  });

  it('processes files at multiple nesting levels', async () => {
    const deep = path.join(tmpDir, 'a', 'b', 'c');
    await fs.ensureDir(deep);
    await fs.writeFile(path.join(deep, 'deep.ts'), 'name: {{project-name}}');
    await processTemplate(tmpDir, 'nested-app', '');
    const result = await fs.readFile(path.join(deep, 'deep.ts'), 'utf-8');
    expect(result).toBe('name: nested-app');
  });
});

// ─── toPascalCase (edge cases) ────────────────────────────────────────────────

describe('toPascalCase (edge cases)', () => {
  it('returns empty string for empty input', () => {
    // No characters to capitalise — both regex passes are no-ops on ''.
    expect(toPascalCase('')).toBe('');
  });

  it('capitalises a single lowercase character', () => {
    expect(toPascalCase('a')).toBe('A');
  });

  it('leaves already-PascalCase strings unchanged', () => {
    expect(toPascalCase('MyApp')).toBe('MyApp');
  });

  it('handles a leading underscore separator', () => {
    // '_m' is consumed by the first regex: underscore + 'm' → 'M'.
    expect(toPascalCase('_my_app')).toBe('MyApp');
  });

  it('handles an all-numeric prefix before a separator', () => {
    // Digits are not capitalised by toUpperCase; only the letter after '-' changes.
    expect(toPascalCase('123-app')).toBe('123App');
  });

  it('converts a long multi-part name correctly', () => {
    expect(toPascalCase('my-web3-defi-protocol-v2')).toBe('MyWeb3DefiProtocolV2');
  });

  it('preserves a trailing separator that has no character after it', () => {
    // The regex /[-_\s]+(.)/g requires at least one non-separator char after the
    // separators, so a lone trailing '-' is not consumed and stays in the output.
    expect(toPascalCase('my-app-')).toBe('MyApp-');
  });
});

// ─── detectPackageManager (edge cases) ───────────────────────────────────────

describe('detectPackageManager (edge cases)', () => {
  const originalUA = process.env.npm_config_user_agent;

  afterEach(() => {
    if (originalUA === undefined) {
      delete process.env.npm_config_user_agent;
    } else {
      process.env.npm_config_user_agent = originalUA;
    }
  });

  it('returns "npm" when "pnpm" appears mid-string but does not start the agent', () => {
    // startsWith semantics: only the *leading* token decides the package manager.
    process.env.npm_config_user_agent = 'npm/10.0.0 pnpm/8.0.0 node/v20.0.0';
    expect(detectPackageManager()).toBe('npm');
  });

  it('returns "npm" for an entirely unrecognised agent string', () => {
    process.env.npm_config_user_agent = 'volta/1.1.1 node/v20.0.0';
    expect(detectPackageManager()).toBe('npm');
  });
});

// ─── processTemplate (edge cases) ────────────────────────────────────────────

describe('processTemplate (edge cases)', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'create-app-edge-'));
  });

  afterEach(async () => {
    await fs.remove(tmpDir);
  });

  it('resolves without error when the directory is empty', async () => {
    await expect(processTemplate(tmpDir, 'app', 'key')).resolves.toBeUndefined();
  });

  it('replaces {{ProjectName}} independently when {{project-name}} is absent', async () => {
    await fs.writeFile(path.join(tmpDir, 'app.tsx'), 'export function {{ProjectName}}() {}');
    await processTemplate(tmpDir, 'hello-world', '');
    const result = await fs.readFile(path.join(tmpDir, 'app.tsx'), 'utf-8');
    expect(result).toBe('export function HelloWorld() {}');
  });

  it('derives PascalCase correctly for names with numeric segments', async () => {
    await fs.writeFile(path.join(tmpDir, 'file.ts'), 'const x = "{{ProjectName}}"');
    await processTemplate(tmpDir, 'web3-dapp', '');
    const result = await fs.readFile(path.join(tmpDir, 'file.ts'), 'utf-8');
    expect(result).toBe('const x = "Web3Dapp"');
  });

  it('processes root files and a sibling subdirectory in a single pass', async () => {
    const sub = path.join(tmpDir, 'lib');
    await fs.ensureDir(sub);
    await fs.writeFile(path.join(tmpDir, 'root.ts'), '// {{project-name}}');
    await fs.writeFile(path.join(sub, 'nested.ts'), '// {{ProjectName}}');
    await processTemplate(tmpDir, 'cool-app', '');
    expect(await fs.readFile(path.join(tmpDir, 'root.ts'), 'utf-8')).toBe('// cool-app');
    expect(await fs.readFile(path.join(sub, 'nested.ts'), 'utf-8')).toBe('// CoolApp');
  });

  it('does not alter a file that has no placeholders (write is idempotent on content)', async () => {
    const original = 'export const version = "1.0.0";';
    await fs.writeFile(path.join(tmpDir, 'version.ts'), original);
    await processTemplate(tmpDir, 'app', 'any-key');
    expect(await fs.readFile(path.join(tmpDir, 'version.ts'), 'utf-8')).toBe(original);
  });
});
