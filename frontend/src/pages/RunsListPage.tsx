import React, { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { PlayCircle, Plus, Search, Trash2 } from 'lucide-react'
import { api } from '../api/client'
import { ExecutionProgressBar } from '../components/ProgressBar'
import { Modal } from '../components/Modal'

export function RunsListPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  const productId = searchParams.get('productId')
    ? Number(searchParams.get('productId'))
    : undefined
  const [q, setQ] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [selectedPlanId, setSelectedPlanId] = useState<string>('')
  const [summary, setSummary] = useState('')
  const [buildName, setBuildName] = useState('local-dev')
  const [includeUnconfirmed, setIncludeUnconfirmed] = useState(false)

  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: api.listProducts,
  })
  const { data: plans = [] } = useQuery({
    queryKey: ['plans', productId],
    queryFn: () => api.listPlans({ product_id: productId }),
  })
  const { data: runs = [], isLoading } = useQuery({
    queryKey: ['runs', productId, q],
    queryFn: () => api.listRuns({ product_id: productId, q: q.trim() || undefined }),
  })

  const createMut = useMutation({
    mutationFn: api.createRun,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['runs'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setCreateOpen(false)
      navigate(`/runs/${res.run.id}`)
    },
  })

  const deleteMut = useMutation({
    mutationFn: api.deleteRun,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['runs'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-7xl space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">TestRun 一覧</h1>
            <p className="text-sm text-slate-500">
              クリックして実行ワークベンチを開き、1クリックで合否を記録できます
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              createMut.reset()
              if (!selectedPlanId && plans.length > 0) {
                setSelectedPlanId(String(plans[0].id))
                setSummary(`[実施] ${plans[0].name}`)
              }
              setCreateOpen(true)
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            新規 TestRun
          </button>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
          <select
            value={productId ?? ''}
            onChange={(e) => {
              const next = new URLSearchParams()
              if (e.target.value) next.set('productId', e.target.value)
              setSearchParams(next)
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-800"
          >
            <option value="">すべての Product</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Run ID・名前・Plan 名で検索..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-sm focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        {deleteMut.isError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
            TestRun の削除に失敗しました: {(deleteMut.error as Error)?.message}
          </div>
        )}

        {/* Runs List */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
          {isLoading ? (
            <div className="p-8 text-center text-sm text-slate-400">読み込み中...</div>
          ) : runs.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              TestRun が見つかりません
            </div>
          ) : (
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500">
                <tr>
                  <th className="w-20 px-4 py-3">ID</th>
                  <th className="px-4 py-3">Run 名 / Plan</th>
                  <th className="w-36 px-4 py-3">Product / Build</th>
                  <th className="w-72 px-4 py-3">進捗・合否内訳</th>
                  <th className="w-16 px-4 py-3 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {runs.map((run) => (
                  <tr
                    key={run.id}
                    onClick={() => navigate(`/runs/${run.id}`)}
                    className="cursor-pointer transition hover:bg-emerald-50/40"
                  >
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-500">
                      TR-{run.id}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2 font-semibold text-slate-900">
                        <PlayCircle className="h-4 w-4 shrink-0 text-emerald-600" />
                        {run.summary}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-500">
                        TP-{run.plan} {run.plan_name}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      <div className="font-medium text-slate-700">{run.product_name}</div>
                      <div className="font-mono text-[11px] text-slate-400">
                        {run.build_name || '-'}
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <ExecutionProgressBar stats={run.stats} showLegend compact />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <button
                        type="button"
                        disabled={deleteMut.isPending}
                        title="TestRun を削除"
                        aria-label={`TestRun TR-${run.id} を削除`}
                        onClick={(e) => {
                          e.stopPropagation()
                          if (
                            window.confirm(
                              `TestRun TR-${run.id}「${run.summary}」を削除しますか？\n関連する実行結果もすべて削除されます。`,
                            )
                          ) {
                            deleteMut.mutate(run.id)
                          }
                        }}
                        className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* New Run Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="新規 TestRun 作成">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!selectedPlanId || !summary.trim()) return
            createMut.mutate({
              plan_id: Number(selectedPlanId),
              summary: summary.trim(),
              build_name: buildName.trim() || 'local-dev',
              include_unconfirmed: includeUnconfirmed,
            })
          }}
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              対象 TestPlan *
            </label>
            <select
              required
              value={selectedPlanId}
              onChange={(e) => {
                setSelectedPlanId(e.target.value)
                const pl = plans.find((p) => String(p.id) === e.target.value)
                if (pl && !summary.trim()) setSummary(`[実施] ${pl.name}`)
              }}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">選択してください</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  TP-{p.id} {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Run 名 *</label>
            <input
              type="text"
              required
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="例: [リリース前] 認証機能テスト"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Build / ブランチ名
            </label>
            <input
              type="text"
              value={buildName}
              onChange={(e) => setBuildName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={includeUnconfirmed}
              onChange={(e) => setIncludeUnconfirmed(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-600"
            />
            PROPOSED（未確定）のケースも含める
          </label>
          {createMut.isError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {(createMut.error as Error)?.message || 'TestRun の作成に失敗しました'}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
            >
              キャンセル
            </button>
            <button
              type="submit"
              disabled={createMut.isPending}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {createMut.isPending ? '作成中...' : '作成して実行へ'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
