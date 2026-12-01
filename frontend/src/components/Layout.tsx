import React from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckCircle2,
  ClipboardList,
  FolderKanban,
  FolderSync,
  LayoutDashboard,
  PlayCircle,
  RefreshCw,
  WifiOff,
} from 'lucide-react'
import { api } from '../api/client'
import { useSelectedProduct } from '../contexts/ProductContext'

const NAV_ITEMS = [
  { to: '/', label: 'ダッシュボード', icon: LayoutDashboard, end: true },
  { to: '/plans', label: 'TestPlan / Case', icon: ClipboardList, end: false },
  { to: '/runs', label: 'TestRun 実行', icon: PlayCircle, end: false },
  { to: '/tools', label: '同期・入出力', icon: FolderSync, end: false },
]

export function Layout() {
  const queryClient = useQueryClient()
  const { selectedProductId, setSelectedProductId } = useSelectedProduct()

  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: api.listProducts,
    staleTime: 60_000,
  })

  const {
    data: health,
    isError,
    error,
    isFetching,
  } = useQuery({
    queryKey: ['health'],
    queryFn: api.getHealth,
    retry: 1,
    staleTime: 60_000,
  })

  const handleGlobalRefresh = () => {
    queryClient.invalidateQueries()
  }

  const buildNavTo = (path: string) => {
    if (selectedProductId === undefined) return path
    return `${path}?productId=${selectedProductId}`
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-50">
      {/* Left Navigation */}
      <aside className="flex w-56 shrink-0 flex-col border-r border-slate-200 bg-slate-900 text-slate-100">
        <div className="flex items-center gap-2.5 border-b border-slate-800 px-4 py-4">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 font-bold text-slate-950 shadow-sm">
            K
          </div>
          <div>
            <div className="text-sm font-bold tracking-tight text-white">Kiwi Studio</div>
            <div className="text-[11px] text-slate-400">TCMS Workspace</div>
          </div>
        </div>

        {/* Product Selector */}
        <div className="border-b border-slate-800 px-3 py-3">
          <label
            htmlFor="sidebar-product-select"
            className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400"
          >
            <FolderKanban className="h-3.5 w-3.5 text-emerald-400" />
            <span>表示する Product</span>
          </label>
          <select
            id="sidebar-product-select"
            value={selectedProductId ?? ''}
            onChange={(e) => {
              const val = e.target.value
              setSelectedProductId(val ? Number(val) : undefined)
            }}
            className="w-full rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value="">すべての Product</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <nav className="flex-1 space-y-1 px-2.5 py-3">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={buildNavTo(to)}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Connection Status Footer */}
        <div className="border-t border-slate-800 p-3 text-xs">
          {isError ? (
            <div className="rounded-lg bg-rose-950/60 p-2.5 text-rose-200 ring-1 ring-rose-500/30">
              <div className="flex items-center gap-1.5 font-semibold text-rose-300">
                <WifiOff className="h-3.5 w-3.5" />
                接続エラー
              </div>
              <p className="mt-1 line-clamp-3 text-[11px] text-rose-200/80">
                {(error as Error)?.message}
              </p>
            </div>
          ) : health ? (
            <div className="rounded-lg bg-slate-800/80 p-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  接続中
                </span>
                <button
                  type="button"
                  onClick={handleGlobalRefresh}
                  title="全体を再読み込み"
                  className="rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-white"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
                </button>
              </div>
              <div className="mt-1 truncate font-mono text-[11px] text-slate-300" title={health.kiwi_url}>
                {health.username}
              </div>
              <div className="truncate text-[10px] text-slate-400" title={health.kiwi_url}>
                {health.kiwi_url.replace(/^https?:\/\//, '')}
              </div>
            </div>
          ) : (
            <div className="text-slate-400">接続確認中...</div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <Outlet />
      </main>
    </div>
  )
}
