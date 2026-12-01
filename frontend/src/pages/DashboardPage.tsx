import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertCircle,
  ArrowRight,
  ClipboardList,
  FolderKanban,
  PlayCircle,
  Plus,
  RefreshCw,
} from 'lucide-react'
import { api } from '../api/client'
import { useSelectedProduct } from '../contexts/ProductContext'
import { ExecutionProgressBar } from '../components/ProgressBar'
import { Modal } from '../components/Modal'

export function DashboardPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { selectedProductId, setSelectedProductId } = useSelectedProduct()
  const [newProdOpen, setNewProdOpen] = useState(false)
  const [prodName, setProdName] = useState('')
  const [prodDesc, setProdDesc] = useState('')
  const [prodVer, setProdVer] = useState('1.0.0')

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ['dashboard'],
    queryFn: api.getDashboard,
  })

  const createProdMutation = useMutation({
    mutationFn: api.createProduct,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['products'] })
      setNewProdOpen(false)
      setProdName('')
      setProdDesc('')
      setProdVer('1.0.0')
    },
  })

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-slate-500">
        ダッシュボードを集計中...
      </div>
    )
  }

  if (isError || !data) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
        <AlertCircle className="h-10 w-10 text-rose-500" />
        <div className="text-base font-semibold text-slate-800">
          Kiwi TCMS からデータを取得できませんでした
        </div>
        <p className="max-w-md text-sm text-slate-500">{(error as Error)?.message}</p>
        <button
          type="button"
          onClick={() => refetch()}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          再試行
        </button>
      </div>
    )
  }

  const { totals, products, recent_runs } = data
  const selectedProduct =
    selectedProductId !== undefined
      ? products.find((p) => p.id === selectedProductId)
      : undefined
  const visibleProducts =
    selectedProductId !== undefined ? (selectedProduct ? [selectedProduct] : []) : products
  const visibleRuns =
    selectedProductId !== undefined
      ? recent_runs.filter((r) => r.product_id === selectedProductId)
      : recent_runs

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-7xl space-y-6 p-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">ダッシュボード</h1>
            <p className="text-sm text-slate-500">
              {selectedProduct
                ? `${selectedProduct.name} のテスト計画・レビュー待ち・最新実行結果のサマリー`
                : '全プロジェクトのテスト計画・レビュー待ち・最新実行結果のサマリー'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => refetch()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
              更新
            </button>
            <button
              type="button"
              onClick={() => setNewProdOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white shadow-sm hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              新規 Product
            </button>
          </div>
        </div>

        {/* KPI Cards */}
        {selectedProduct ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            <KpiCard label="TestPlans" value={selectedProduct.plan_count} accent="text-indigo-600" />
            <KpiCard label="総 TestCases" value={selectedProduct.case_count} accent="text-slate-900" />
            <KpiCard
              label="確認済み (CONFIRMED)"
              value={selectedProduct.confirmed_count}
              accent="text-emerald-600"
            />
            <KpiCard
              label="未レビュー (PROPOSED)"
              value={selectedProduct.proposed_count}
              accent={selectedProduct.proposed_count > 0 ? 'text-amber-600' : 'text-emerald-600'}
            />
            <KpiCard label="TestRuns" value={selectedProduct.run_count} accent="text-emerald-600" />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
            <KpiCard label="Products" value={totals.products} accent="text-slate-900" />
            <KpiCard label="TestPlans" value={totals.plans} accent="text-indigo-600" />
            <KpiCard label="総 TestCases" value={totals.cases} accent="text-slate-900" />
            <KpiCard
              label="未レビュー (PROPOSED)"
              value={totals.proposed_cases}
              accent={totals.proposed_cases > 0 ? 'text-amber-600' : 'text-emerald-600'}
            />
            <KpiCard label="TestRuns" value={totals.runs} accent="text-emerald-600" />
          </div>
        )}

        {/* Product Cards */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
              <FolderKanban className="h-4 w-4 text-emerald-600" />
              {selectedProduct ? `選択中の Product: ${selectedProduct.name}` : 'Product 一覧'}
            </h2>
            {selectedProduct && (
              <button
                type="button"
                onClick={() => setSelectedProductId(undefined)}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 hover:underline"
              >
                すべての Product を表示
              </button>
            )}
          </div>

          {visibleProducts.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              {selectedProductId !== undefined
                ? '選択された Product が見つかりませんでした。'
                : 'Product がまだ登録されていません。「新規 Product」から作成してください。'}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {visibleProducts.map((prod) => (
                <div
                  key={prod.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-emerald-300 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-slate-900">{prod.name}</h3>
                        {prod.description && prod.description !== prod.name && (
                          <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                            {prod.description}
                          </p>
                        )}
                      </div>
                      {prod.proposed_count > 0 && (
                        <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                          未レビュー {prod.proposed_count}
                        </span>
                      )}
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2.5 text-center">
                      <div>
                        <div className="text-lg font-bold text-slate-800">{prod.plan_count}</div>
                        <div className="text-[11px] text-slate-500">Plans</div>
                      </div>
                      <div>
                        <div className="text-lg font-bold text-slate-800">{prod.case_count}</div>
                        <div className="text-[11px] text-slate-500">Cases</div>
                      </div>
                      <div>
                        <div className="text-lg font-bold text-slate-800">{prod.run_count}</div>
                        <div className="text-[11px] text-slate-500">Runs</div>
                      </div>
                    </div>

                    <div className="mt-4">
                      {prod.latest_run ? (
                        <div
                          onClick={() => navigate(`/runs/${prod.latest_run!.id}`)}
                          className="cursor-pointer rounded-lg border border-slate-200 p-2.5 hover:bg-slate-50"
                        >
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="truncate font-medium text-slate-700">
                              最新 Run #{prod.latest_run.id}: {prod.latest_run.summary}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          </div>
                          <ExecutionProgressBar stats={prod.latest_run.stats} compact />
                        </div>
                      ) : (
                        <div className="rounded-lg border border-dashed border-slate-200 p-2.5 text-center text-xs text-slate-400">
                          TestRun 未実施
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                    <button
                      type="button"
                      onClick={() => navigate(`/plans?productId=${prod.id}`)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
                    >
                      <ClipboardList className="h-3.5 w-3.5" />
                      Plan / Case 管理
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate(`/runs?productId=${prod.id}`)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                    >
                      <PlayCircle className="h-3.5 w-3.5" />
                      Runs 一覧
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Runs */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
              <PlayCircle className="h-4 w-4 text-emerald-600" />
              最近の TestRun
            </h2>
            <button
              type="button"
              onClick={() =>
                navigate(selectedProductId !== undefined ? `/runs?productId=${selectedProductId}` : '/runs')
              }
              className="text-xs font-medium text-emerald-700 hover:underline"
            >
              すべて見る →
            </button>
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">ID</th>
                  <th className="px-4 py-2.5">Product / Plan</th>
                  <th className="px-4 py-2.5">Run 名</th>
                  <th className="w-64 px-4 py-2.5">進捗</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleRuns.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-6 text-center text-slate-400">
                      TestRun はまだありません
                    </td>
                  </tr>
                ) : (
                  visibleRuns.map((run) => (
                    <tr
                      key={run.id}
                      onClick={() => navigate(`/runs/${run.id}`)}
                      className="cursor-pointer hover:bg-slate-50"
                    >
                      <td className="px-4 py-3 font-mono text-xs text-slate-500">#{run.id}</td>
                      <td className="px-4 py-3">
                        <div className="text-xs font-semibold text-slate-700">
                          {run.product_name}
                        </div>
                        <div className="text-xs text-slate-500">{run.plan_name}</div>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{run.summary}</td>
                      <td className="px-4 py-3">
                        <ExecutionProgressBar stats={run.stats} compact />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Create Product Modal */}
      <Modal open={newProdOpen} onClose={() => setNewProdOpen(false)} title="新規 Product 作成">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!prodName.trim()) return
            createProdMutation.mutate({
              name: prodName.trim(),
              description: prodDesc.trim(),
              version: prodVer.trim() || '1.0.0',
            })
          }}
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Product 名 *
            </label>
            <input
              type="text"
              required
              value={prodName}
              onChange={(e) => setProdName(e.target.value)}
              placeholder="例: my-web-app"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              初期 Version
            </label>
            <input
              type="text"
              value={prodVer}
              onChange={(e) => setProdVer(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">説明</label>
            <textarea
              rows={3}
              value={prodDesc}
              onChange={(e) => setProdDesc(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          {createProdMutation.isError && (
            <p className="text-xs text-rose-600">
              {(createProdMutation.error as Error)?.message}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setNewProdOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
            >
              キャンセル
            </button>
            <button
              type="submit"
              disabled={createProdMutation.isPending}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {createProdMutation.isPending ? '作成中...' : '作成'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

function KpiCard({ label, value, accent }: { label: string; value: number; accent: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className={`mt-1 text-2xl font-bold tabular-nums ${accent}`}>{value}</div>
    </div>
  )
}
