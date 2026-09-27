import { cn } from '../../lib/utils'

/** @type {Record<string, string>} */
const variants = {
  primary:   'bg-yellow-400 text-black hover:bg-yellow-300 active:bg-yellow-500',
  secondary: 'bg-zinc-800 text-zinc-200 border border-zinc-700 hover:bg-zinc-700 hover:text-white',
  ghost:     'text-zinc-400 hover:text-white',
}

const base = 'inline-flex items-center gap-1.5 font-mono text-[11px] tracking-widest px-4 py-2.5 rounded-lg transition-colors cursor-pointer'

export function Button({ variant = 'primary', className, children, href, ...props }) {
  if (href !== undefined) {
    return (
      <a href={href} className={cn(base, variants[variant], className)} {...props}>
        {children}
      </a>
    )
  }
  return (
    <button type="button" className={cn(base, variants[variant], className)} {...props}>
      {children}
    </button>
  )
}
