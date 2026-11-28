import React from 'react'
import type { ExecutionStats } from '../types/kiwi'

export function ExecutionProgressBar({
  stats,
  showLegend = false,
  compact = false,
}: {
  stats: ExecutionStats
  showLegend?: boolean
  compact?: boolean
}) {
  const total = stats.total || 0
  const pct = (n: number) => (total > 0 ? (n / total) * 100 : 0)
  const passRate = total > 0 ? Math.round((stats.PASSED / total) * 100) : 0

  return (
    <div className="w-full">
      <div className="flex items-center gap-2">
        <div
          className={`flex flex-1 overflow-hidden rounded-full bg-slate-200 ${
            compact ? 'h-2' : 'h-2.5'
          }`}
        >
          {stats.PASSED > 0 && (
            <div
              className="bg-emerald-500 transition-all"
              style={{ width: `${pct(stats.PASSED)}%` }}
              title={`PASSED: ${stats.PASSED}`}
            />
          )}
          {stats.FAILED > 0 && (
            <div
              className="bg-rose-500 transition-all"
              style={{ width: `${pct(stats.FAILED)}%` }}
              title={`FAILED: ${stats.FAILED}`}
            />
          )}
          {stats.BLOCKED > 0 && (
            <div
              className="bg-amber-400 transition-all"
              style={{ width: `${pct(stats.BLOCKED)}%` }}
              title={`BLOCKED: ${stats.BLOCKED}`}
            />
          )}
          {stats.WAIVED > 0 && (
            <div
              className="bg-sky-400 transition-all"
              style={{ width: `${pct(stats.WAIVED)}%` }}
              title={`WAIVED: ${stats.WAIVED}`}
            />
          )}
        </div>
        <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-600">
          {passRate}% ({stats.PASSED}/{total})
        </span>
      </div>
      {showLegend && (
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            PASS {stats.PASSED}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            FAIL {stats.FAILED}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-amber-400" />
            BLOCKED {stats.BLOCKED}
          </span>
          {stats.WAIVED > 0 && (
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-sky-400" />
              WAIVED {stats.WAIVED}
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-slate-300" />
            IDLE {stats.IDLE}
          </span>
        </div>
      )}
    </div>
  )
}
