import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatDate(dateString: string): string {
  const d = new Date(dateString)
  if (Number.isNaN(d.getTime())) return dateString
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d)
}

export function formatShortDate(dateString: string): string {
  const d = new Date(dateString)
  if (Number.isNaN(d.getTime())) return dateString
  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(d)
}

export function getPerformanceBand(percentage: number): {
  label: 'Excellent' | 'Good' | 'Average' | 'Poor'
  badgeClass: string
} {
  if (percentage >= 80) {
    return {
      label: 'Excellent',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    }
  }
  if (percentage >= 60) {
    return {
      label: 'Good',
      badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    }
  }
  if (percentage >= 40) {
    return {
      label: 'Average',
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
    }
  }
  return {
    label: 'Poor',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  }
}

export function buildPublicFormUrl(shareToken: string): string {
  return `${window.location.origin}/form/${shareToken}`
}

export function generateShareToken(): string {
  const bytes = new Uint8Array(12)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

