import { Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

interface LoadingSpinnerProps {
  label?: string
  className?: string
  fullScreen?: boolean
}

export function LoadingSpinner({
  label = 'Loading...',
  className,
  fullScreen = false,
}: LoadingSpinnerProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 text-slate-500',
        fullScreen ? 'min-h-screen bg-slate-50' : 'py-16',
        className
      )}
    >
      <Loader2 className="h-7 w-7 animate-spin text-primary" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  )
}

