import { cn } from '@/lib/cn'

// Small bamboo label above a heading, with a short rule (v0 `Eyebrow`).
export default function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn('flex items-center gap-3 text-label font-medium text-bamboo-main', className)}>
      <span aria-hidden="true" className="h-px w-6 shrink-0 bg-current opacity-60" />
      {children}
    </p>
  )
}
