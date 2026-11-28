import React from 'react'

export function CaseStatusBadge({ name }: { name: string }) {
  const upper = (name || '').toUpperCase()
  const styles: Record<string, string> = {
    CONFIRMED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    PROPOSED: 'bg-amber-50 text-amber-700 ring-amber-600/20',
    DISABLED: 'bg-slate-100 text-slate-500 ring-slate-500/20',
    NEED_UPDATE: 'bg-orange-50 text-orange-700 ring-orange-600/20',
  }
  const cls = styles[upper] || 'bg-slate-100 text-slate-700 ring-slate-500/20'
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${cls}`}
    >
      {name || 'UNKNOWN'}
    </span>
  )
}

export function ExecutionStatusBadge({ name }: { name: string }) {
  const upper = (name || '').toUpperCase()
  const styles: Record<string, string> = {
    PASSED: 'bg-emerald-100 text-emerald-800 ring-emerald-600/30',
    FAILED: 'bg-rose-100 text-rose-800 ring-rose-600/30',
    BLOCKED: 'bg-amber-100 text-amber-800 ring-amber-600/30',
    WAIVED: 'bg-sky-100 text-sky-800 ring-sky-600/30',
    IDLE: 'bg-slate-100 text-slate-600 ring-slate-500/20',
    RUNNING: 'bg-indigo-100 text-indigo-800 ring-indigo-600/30',
    ERROR: 'bg-purple-100 text-purple-800 ring-purple-600/30',
  }
  const cls = styles[upper] || 'bg-slate-100 text-slate-600 ring-slate-500/20'
  return (
    <span
      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ring-inset ${cls}`}
    >
      {name || 'IDLE'}
    </span>
  )
}

export function PriorityBadge({ value }: { value: string }) {
  const upper = (value || '').toUpperCase()
  const styles: Record<string, string> = {
    P1: 'bg-rose-50 text-rose-700 border-rose-200',
    P2: 'bg-amber-50 text-amber-700 border-amber-200',
    P3: 'bg-sky-50 text-sky-700 border-sky-200',
    P4: 'bg-slate-50 text-slate-600 border-slate-200',
  }
  const cls = styles[upper] || 'bg-slate-50 text-slate-600 border-slate-200'
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-mono font-semibold ${cls}`}
    >
      {value || '-'}
    </span>
  )
}
