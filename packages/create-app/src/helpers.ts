// ─── create-awarizon-app — pure helpers (extracted for testability) ───────────

import fs   from 'fs-extra';
import path from 'node:path';

export type Template        = 'nextjs' | 'react' | 'expo';
export type Language        = 'ts' | 'js';
export type PackageManager  = 'npm' | 'pnpm' | 'yarn' | 'bun';

/** Detect the package manager from npm_config_user_agent env var. */
export function detectPackageManager(): PackageManager {
  const ua = process.env.npm_config_user_agent ?? '';
  if (ua.startsWith('pnpm')) return 'pnpm';
  if (ua.startsWith('yarn')) return 'yarn';
  if (ua.startsWith('bun'))  return 'bun';
  return 'npm';
}

/** Returns the install command for the given package manager. */
export function installCmd(pm: PackageManager): string {
  return pm === 'yarn' ? 'yarn' : `${pm} install`;
}

/** Returns the dev/start command for the given package manager and template. */
export function devCmd(pm: PackageManager, template: Template): string {
  const script = template === 'expo' ? 'start' : 'dev';
  if (pm === 'yarn') return `yarn ${script}`;
  if (pm === 'pnpm') return `pnpm ${script}`;
  if (pm === 'bun')  return `bun run ${script}`;
  return `npm run ${script}`;
}

/** Convert kebab-case / snake_case / spaces to PascalCase. */
export function toPascalCase(str: string): string {
  return str
    .replace(/[-_\s]+(.)/g, (_, c: string) => c.toUpperCase())
    .replace(/^(.)/, (c: string) => c.toUpperCase());
}

/** Map (template, language) → the template directory name under `templates/`. */
export function resolveTemplateDir(template: Template, lang: Language): string {
  return lang === 'js' ? `${template}-js` : template;
}

/**
 * Recursively replace all template placeholders in every file under `dir`.
 * Placeholders: {{project-name}}, {{ProjectName}}, {{API_KEY}}
 */
export async function processTemplate(
  dir: string,
  projectName: string,
  apiKey: string,
): Promise<void> {
  const pascal  = toPascalCase(projectName);
  const entries = await fs.readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      await processTemplate(full, projectName, apiKey);
    } else {
      const text     = await fs.readFile(full, 'utf-8');
      const replaced = text
        .replaceAll('{{project-name}}', projectName)
        .replaceAll('{{ProjectName}}',  pascal)
        .replaceAll('{{API_KEY}}',      apiKey);
      await fs.writeFile(full, replaced, 'utf-8');
    }
  }
}
