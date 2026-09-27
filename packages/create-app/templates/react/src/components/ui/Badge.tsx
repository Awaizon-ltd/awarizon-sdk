import { ReactNode } from 'react'
import { cn } from '../../lib/utils'

type BadgeVariant = 'default' | 'success' | 'loading' | 'warning' | 'outline'

interface BadgeProps {
  children: ReactNode
  variant?: BadgeVariant
  className?: string
}

const variants: Record<BadgeVariant, string> = {
  default: 'bg-zinc-800 text-zinc-400',
  success: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20',
  loading: 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20',
  warning: 'bg-amber-500/10 text-amber-400 border border-amber-500/20',
  outline: 'border border-zinc-700 text-zinc-400',
}

export function Badge({ children, variant = 'default', className }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center font-mono text-[10px] tracking-widest px-2 py-1 rounded-md uppercase',
        variants[variant],
        className,
      )}
    >
      {children}
    </span>
  )
}
