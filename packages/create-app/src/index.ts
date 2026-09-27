import * as p from '@clack/prompts'
import chalk from 'chalk'
import { Command } from 'commander'
import fs from 'fs-extra'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import {
  detectPackageManager,
  installCmd,
  devCmd,
  toPascalCase,
  resolveTemplateDir,
  processTemplate,
} from './helpers.js'
import type { Template, Language, PackageManager } from './helpers.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// ─── Types ────────────────────────────────────────────────────────────────────

interface Options {
  template?:       Template
  lang?:           Language
  apiKey?:         string
  skipInstall?:    boolean
  packageManager?: PackageManager
}

// ─── Main ─────────────────────────────────────────────────────────────────────

const program = new Command()

program
  .name('create-awarizon-app')
  .description('Scaffold a new project with the Awarizon Web3 SDK')
  .version('1.0.0')
  .argument('[project-name]', 'Directory name for the new project')
  .option('-t, --template <template>', 'Template: nextjs | react | expo')
  .option('-l, --lang <lang>',         'Language: ts | js  (default: ts, expo always ts)')
  .option('-k, --api-key <key>',       'Your Awarizon API key (awz_live_...)')
  .option('--skip-install',            'Skip running npm install after scaffolding')
  .option('--pm <pm>',                 'Package manager: npm | pnpm | yarn | bun')
  .action(async (nameArg: string | undefined, opts: Options & { pm?: string; apiKey?: string }) => {

    console.log('')
    p.intro(chalk.bold.white(' create-awarizon-app ') + chalk.dim(' — Awarizon Web3 SDK'))

    // ── Project name ──────────────────────────────────────────────────────────

    let projectName = nameArg
    if (!projectName) {
      const res = await p.text({
        message: 'Project name',
        placeholder: 'my-web3-app',
        validate: (v) => v.trim() ? undefined : 'Project name is required',
      })
      if (p.isCancel(res)) { p.cancel('Cancelled.'); process.exit(0) }
      projectName = (res as string).trim()
    }

    // ── Template ──────────────────────────────────────────────────────────────

    let template = opts.template as Template | undefined
    if (!template) {
      const res = await p.select({
        message: 'Which template?',
        options: [
          { value: 'nextjs', label: 'Next.js 14',          hint: 'App Router · @awarizon/react hooks' },
          { value: 'react',  label: 'React + Vite',        hint: 'SPA · @awarizon/react hooks'        },
          { value: 'expo',   label: 'Expo (React Native)', hint: 'iOS + Android · TypeScript'         },
        ],
      })
      if (p.isCancel(res)) { p.cancel('Cancelled.'); process.exit(0) }
      template = res as Template
    }

    // ── Language ──────────────────────────────────────────────────────────────

    let lang: Language = (opts.lang as Language) ?? 'ts'
    if (!opts.lang) {
      const res = await p.select({
        message: 'Language',
        options: [
          { value: 'ts', label: 'TypeScript', hint: 'Recommended — full type safety' },
          { value: 'js', label: 'JavaScript',  hint: 'Plain JS with JSDoc hints'      },
        ],
      })
      if (p.isCancel(res)) { p.cancel('Cancelled.'); process.exit(0) }
      lang = res as Language
    }

    // ── API key ───────────────────────────────────────────────────────────────

    let apiKey = opts.apiKey ?? ''
    if (!apiKey) {
      const res = await p.text({
        message: 'Awarizon API key',
        placeholder: 'awz_live_... (get one at awarizon.com/dashboard)',
        validate: () => undefined, // optional — can skip
      })
      if (p.isCancel(res)) { p.cancel('Cancelled.'); process.exit(0) }
      apiKey = ((res as string) ?? '').trim()
    }

    // ── Package manager ───────────────────────────────────────────────────────

    const pm = (opts.pm as Options['packageManager']) ?? detectPackageManager()

    // ── Destination ───────────────────────────────────────────────────────────

    const dest = path.resolve(process.cwd(), projectName)
    if (await fs.pathExists(dest)) {
      p.log.error(`Directory "${projectName}" already exists.`)
      process.exit(1)
    }

    // ── Copy template ─────────────────────────────────────────────────────────

    const templateKey = resolveTemplateDir(template, lang)
    const templateDir = path.join(__dirname, '..', 'templates', templateKey)
    if (!(await fs.pathExists(templateDir))) {
      p.log.error(`Template "${templateKey}" not found. This is a bug — please report it.`)
      process.exit(1)
    }

    const spinner = p.spinner()
    spinner.start('Copying template…')
    await fs.copy(templateDir, dest)

    // Rename _gitignore → .gitignore (npm strips .gitignore on publish)
    const gitignoreSrc = path.join(dest, '_gitignore')
    if (await fs.pathExists(gitignoreSrc)) {
      await fs.rename(gitignoreSrc, path.join(dest, '.gitignore'))
    }

    await processTemplate(dest, projectName, apiKey)
    spinner.stop('Template copied.')

    // ── Install dependencies ──────────────────────────────────────────────────

    if (!opts.skipInstall) {
      p.log.step(`Installing dependencies with ${pm}…`)
      try {
        execSync(installCmd(pm), { cwd: dest, stdio: 'inherit' })
        p.log.success('Dependencies installed.')
      } catch {
        p.log.warn('Install failed — run it manually.')
      }
    }

    // ── Done ──────────────────────────────────────────────────────────────────

    const langLabel = lang === 'js' ? 'JavaScript' : 'TypeScript'
    const templateLabels: Record<Template, string> = {
      nextjs: 'Next.js 14',
      react:  'React + Vite',
      expo:   'Expo (React Native)',
    }

    p.outro(
      chalk.green('✓ Project ready!') + '\n\n' +
      chalk.dim(`  Template: `) + chalk.white(`${templateLabels[template]} · ${langLabel}`) + '\n' +
      chalk.bold('\n  Next steps:\n') +
      chalk.dim(`    cd ${projectName}\n`) +
      (apiKey ? '' : chalk.dim(`    # Add your API key to ${template === 'expo' ? '.env' : '.env.local'}\n`)) +
      chalk.dim(`    ${devCmd(pm, template)}\n`) +
      '\n' +
      chalk.dim('  Docs: ')     + chalk.cyan('https://awarizon.com/docs') + '\n' +
      chalk.dim('  API keys: ') + chalk.cyan('https://awarizon.com/dashboard/api-keys')
    )
  })

program.parse(process.argv)
