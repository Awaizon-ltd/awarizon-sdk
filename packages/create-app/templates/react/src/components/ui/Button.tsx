import { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react'
import { cn } from '../../lib/utils'

type ButtonVariant = 'primary' | 'secondary' | 'ghost'

const variants: Record<ButtonVariant, string> = {
  primary:   'bg-yellow-400 text-black hover:bg-yellow-300 active:bg-yellow-500',
  secondary: 'bg-zinc-800 text-zinc-200 border border-zinc-700 hover:bg-zinc-700 hover:text-white',
  ghost:     'text-zinc-400 hover:text-white',
}

const base = 'inline-flex items-center gap-1.5 font-mono text-[11px] tracking-widest px-4 py-2.5 rounded-lg transition-colors cursor-pointer'

interface AsAnchorProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  href: string
  variant?: ButtonVariant
  children: ReactNode
}

interface AsButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  href?: never
  variant?: ButtonVariant
  children: ReactNode
}

type ButtonProps = AsAnchorProps | AsButtonProps

export function Button({ variant = 'primary', className, children, ...props }: ButtonProps) {
  if ('href' in props && props.href !== undefined) {
    const { href, ...rest } = props as AsAnchorProps
    return (
      <a href={href} className={cn(base, variants[variant], className)} {...rest}>
        {children}
      </a>
    )
  }
  const { ...rest } = props as AsButtonProps
  return (
    <button type="button" className={cn(base, variants[variant], className)} {...rest}>
      {children}
    </button>
  )
}
