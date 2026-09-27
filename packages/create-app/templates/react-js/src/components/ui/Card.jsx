import { cn } from '../../lib/utils'

export function Card({ children, className }) {
  return (
    <div className={cn('bg-zinc-900 border border-zinc-800/60 rounded-xl p-5', className)}>
      {children}
    </div>
  )
}
