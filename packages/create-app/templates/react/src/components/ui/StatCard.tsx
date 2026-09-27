import { cn } from '../../lib/utils'
import { Skeleton } from './Skeleton'

interface StatCardProps {
  label: string
  value?: string
  sub?: string
  loading?: boolean
  className?: string
}

export function StatCard({ label, value, sub, loading, className }: StatCardProps) {
  return (
    <div className={cn('bg-zinc-900 border border-zinc-800/60 rounded-xl p-5 flex flex-col', className)}>
      <p className="font-mono text-[9px] tracking-widest text-zinc-600 uppercase mb-3">{label}</p>
      {loading
        ? <Skeleton className="h-7 w-3/4" />
        : <p className="font-mono text-xl font-semibold text-white truncate">{value ?? '—'}</p>}
      {sub && (
        <p className="font-mono text-[10px] text-zinc-600 mt-2">{sub}</p>
      )}
    </div>
  )
}
