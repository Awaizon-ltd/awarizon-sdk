import { ReactNode } from 'react'
import { cn } from '../../lib/utils'

interface CardProps {
  children: ReactNode
  className?: string
}

export function Card({ children, className }: CardProps) {
  return (
    <div className={cn('bg-zinc-900 border border-zinc-800/60 rounded-xl p-5', className)}>
      {children}
    </div>
  )
}
