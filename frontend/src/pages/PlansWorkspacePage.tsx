import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CheckSquare,
  Download,
  Eye,
  FileCode2,
  Play,
  Plus,
  Save,
  Search,
  SplitSquareHorizontal,
  Tag,
  Trash2,
  X,
} from 'lucide-react'
import { api } from '../api/client'
import type { TestCase } from '../types/kiwi'
import { CaseStatusBadge, PriorityBadge } from '../components/StatusBadge'
import { ExecutionProgressBar } from '../components/ProgressBar'
import { MarkdownView } from '../components/MarkdownView'
import { Modal } from '../components/Modal'

const DEFAULT_CASE_TEMPLATE = `## 前提条件
- 

## 手順
1. 

## 期待結果
- `

const CASE_STATUS_CHIP_STYLES: Record<string, string> = {
  CONFIRMED: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
  PROPOSED: 'bg-amber-50 text-amber-700 ring-amber-600/20',
  DISABLED: 'bg-slate-100 text-slate-500 ring-slate-500/20',
  NEED_UPDATE: 'bg-orange-50 text-orange-700 ring-orange-600/20',
}

function getCaseStatusChipClass(name: string): string {
  return CASE_STATUS_CHIP_STYLES[name] || 'bg-slate-100 text-slate-700 ring-slate-500/20'
}

export function PlansWorkspacePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()

  const selectedProductId = searchParams.get('productId')
    ? Number(searchParams.get('productId'))
    : undefined
  const selectedPlanId = searchParams.get('planId')
    ? Number(searchParams.get('planId'))
    : undefined

  const [planSearch, setPlanSearch] = useState('')
  const [caseSearch, setCaseSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('')
  const [priorityFilter, setPriorityFilter] = useState<string>('')
  const [tagFilter, setTagFilter] = useState<string>('')

  const [selectedCaseIds, setSelectedCaseIds] = useState<Set<number>>(new Set())
  const [activeCaseId, setActiveCaseId] = useState<number | null>(null)
  const [bulkTagInput, setBulkTagInput] = useState('')

  // Modals
  const [newPlanOpen, setNewPlanOpen] = useState(false)
  const [newPlanName, setNewPlanName] = useState('')
  const [newPlanText, setNewPlanText] = useState('')

  const [newCaseOpen, setNewCaseOpen] = useState(false)
  const [newCaseSummary, setNewCaseSummary] = useState('')
  const [newCaseText, setNewCaseText] = useState(DEFAULT_CASE_TEMPLATE)
  const [newCaseStatus, setNewCaseStatus] = useState('PROPOSED')
  const [newCaseTags, setNewCaseTags] = useState('ai-browser')

  const [newRunOpen, setNewRunOpen] = useState(false)
  const [newRunSummary, setNewRunSummary] = useState('')
  const [newRunBuild, setNewRunBuild] = useState('local-dev')
  const [newRunIncludeUnconfirmed, setNewRunIncludeUnconfirmed] = useState(false)
  const [newRunUseSelectedOnly, setNewRunUseSelectedOnly] = useState(false)

  // Queries
  const { data: meta } = useQuery({ queryKey: ['meta'], queryFn: () => api.getMeta() })
  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: api.listProducts,
  })
  const { data: productSummary, isLoading: productSummaryLoading } = useQuery({
    queryKey: ['product-case-summary', selectedProductId],
    queryFn: () => api.getProductCaseSummary(selectedProductId),
  })
  const { data: plans = [], isLoading: plansLoading } = useQuery({
    queryKey: ['plans', selectedProductId],
    queryFn: () => api.listPlans({ product_id: selectedProductId }),
  })
  const { data: cases = [], isLoading: casesLoading } = useQuery({
    queryKey: ['cases', selectedPlanId],
    queryFn: () => api.listCases({ plan_id: selectedPlanId }),
    enabled: !!selectedPlanId,
  })

  // Auto-select first plan when product changes
  useEffect(() => {
    if (!selectedPlanId && plans.length > 0) {
      const next = new URLSearchParams(searchParams)
      next.set('planId', String(plans[0].id))
      setSearchParams(next, { replace: true })
    }
  }, [plans, selectedPlanId, searchParams, setSearchParams])

  // Clear selection when plan changes
  useEffect(() => {
    setSelectedCaseIds(new Set())
    setActiveCaseId(null)
  }, [selectedPlanId])

  const filteredPlans = useMemo(() => {
    const q = planSearch.trim().toLowerCase()
    if (!q) return plans
    return plans.filter(
      (p) => p.name.toLowerCase().includes(q) || String(p.id).includes(q),
    )
  }, [plans, planSearch])

  const allTagsInPlan = useMemo(() => {
    const s = new Set<string>()
    cases.forEach((c) => c.tags.forEach((t) => s.add(t)))
    return Array.from(s).sort()
  }, [cases])

  const filteredCases = useMemo(() => {
    const q = caseSearch.trim().toLowerCase()
    return cases.filter((c) => {
      if (statusFilter && String(c.case_status) !== statusFilter) return false
      if (priorityFilter && String(c.priority) !== priorityFilter) return false
      if (tagFilter && !c.tags.includes(tagFilter)) return false
      if (q) {
        const hit =
          String(c.id).includes(q) ||
          c.summary.toLowerCase().includes(q) ||
          c.text.toLowerCase().includes(q) ||
          c.tags.some((t) => t.toLowerCase().includes(q))
        if (!hit) return false
      }
      return true
    })
  }, [cases, caseSearch, statusFilter, priorityFilter, tagFilter])

  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId),
    [plans, selectedPlanId],
  )
  const activeCase = useMemo(
    () => cases.find((c) => c.id === activeCaseId) || null,
    [cases, activeCaseId],
  )

  // Mutations
  const createPlanMut = useMutation({
    mutationFn: api.createPlan,
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['plans'] })
      setNewPlanOpen(false)
      setNewPlanName('')
      setNewPlanText('')
      const next = new URLSearchParams(searchParams)
      next.set('planId', String(created.id))
      setSearchParams(next)
    },
  })

  const createCaseMut = useMutation({
    mutationFn: api.createCase,
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ['cases', selectedPlanId] })
      queryClient.invalidateQueries({ queryKey: ['plans'] })
      queryClient.invalidateQueries({ queryKey: ['product-case-summary'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setNewCaseOpen(false)
      setNewCaseSummary('')
      setNewCaseText(DEFAULT_CASE_TEMPLATE)
      setActiveCaseId(created.id)
    },
  })

  const bulkMut = useMutation({
    mutationFn: api.bulkUpdateCases,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cases', selectedPlanId] })
      queryClient.invalidateQueries({ queryKey: ['plans'] })
      queryClient.invalidateQueries({ queryKey: ['product-case-summary'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setSelectedCaseIds(new Set())
      setBulkTagInput('')
    },
  })

  const createRunMut = useMutation({
    mutationFn: api.createRun,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['runs'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setNewRunOpen(false)
      navigate(`/runs/${res.run.id}`)
    },
  })

  const confirmedStatusId = meta?.case_statuses.find(
    (s) => s.name.toUpperCase() === 'CONFIRMED',
  )?.id
  const proposedStatusId = meta?.case_statuses.find(
    (s) => s.name.toUpperCase() === 'PROPOSED',
  )?.id

  const toggleAll = () => {
    if (selectedCaseIds.size === filteredCases.length && filteredCases.length > 0) {
      setSelectedCaseIds(new Set())
    } else {
      setSelectedCaseIds(new Set(filteredCases.map((c) => c.id)))
    }
  }

  const toggleOne = (id: number) => {
    setSelectedCaseIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const openRunModal = (selectedOnly: boolean) => {
    createRunMut.reset()
    setNewRunUseSelectedOnly(selectedOnly)
    setNewRunSummary(
      selectedPlan ? `[実施] ${selectedPlan.name}` : 'TestRun',
    )
    setNewRunOpen(true)
  }

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Left Pane: Product & Plans */}
      <div className="flex w-72 shrink-0 flex-col border-r border-slate-200 bg-white">
        <div className="space-y-2.5 border-b border-slate-200 p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Product
            </span>
            <button
              type="button"
              onClick={() => setNewPlanOpen(true)}
              disabled={products.length === 0}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              Plan
            </button>
          </div>
          <select
            value={selectedProductId ?? ''}
            onChange={(e) => {
              const next = new URLSearchParams()
              if (e.target.value) next.set('productId', e.target.value)
              setSearchParams(next)
            }}
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-800 focus:border-emerald-500 focus:outline-none"
          >
            <option value="">すべての Product</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          {/* Product TestCase & Latest Execution Status Summary */}
          <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-2.5 text-xs">
            {productSummaryLoading ? (
              <div className="text-[11px] text-slate-400">テストケース状態を集計中...</div>
            ) : productSummary ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-600">
                    テストケース状態
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-slate-700">
                    計 {productSummary.total_cases} 件
                  </span>
                </div>
                <div className="flex flex-wrap gap-1">
                  {Object.entries(productSummary.case_statuses)
                    .filter(
                      ([name, count]) =>
                        count > 0 || name === 'CONFIRMED' || name === 'PROPOSED',
                    )
                    .map(([name, count]) => (
                      <span
                        key={name}
                        className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${getCaseStatusChipClass(name)}`}
                      >
                        <span>{name}</span>
                        <span className="font-mono">{count}</span>
                      </span>
                    ))}
                </div>
                <div className="border-t border-slate-200/80 pt-2">
                  {productSummary.latest_run ? (
                    <div className="space-y-1">
                      <button
                        type="button"
                        onClick={() => navigate(`/runs/${productSummary.latest_run!.id}`)}
                        className="flex w-full items-center justify-between gap-1 text-left text-[11px] text-slate-600 hover:text-emerald-700"
                        title={productSummary.latest_run.summary}
                      >
                        <span className="truncate font-medium">
                          最新 Run #{productSummary.latest_run.id}:{' '}
                          {productSummary.latest_run.summary}
                        </span>
                      </button>
                      <ExecutionProgressBar
                        stats={productSummary.latest_run.stats}
                        compact
                        showLegend
                      />
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-400">
                      TestRun 実行履歴なし
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={planSearch}
              onChange={(e) => setPlanSearch(e.target.value)}
              placeholder="TestPlan を検索..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs focus:border-emerald-500 focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          {plansLoading ? (
            <div className="p-4 text-center text-xs text-slate-400">読み込み中...</div>
          ) : filteredPlans.length === 0 ? (
            <div className="p-4 text-center text-xs text-slate-400">
              TestPlan が見つかりません
            </div>
          ) : (
            <div className="space-y-1">
              {filteredPlans.map((plan) => {
                const active = plan.id === selectedPlanId
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => {
                      const next = new URLSearchParams(searchParams)
                      next.set('planId', String(plan.id))
                      setSearchParams(next)
                    }}
                    className={`w-full rounded-lg px-3 py-2 text-left transition ${
                      active
                        ? 'bg-emerald-50 text-emerald-900 ring-1 ring-emerald-200'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[10px] text-slate-400">
                        TP-{plan.id}
                      </span>
                      {!plan.is_active && (
                        <span className="rounded bg-slate-200 px-1.5 text-[10px] text-slate-600">
                          無効
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 line-clamp-2 text-xs font-semibold">
                      {plan.name}
                    </div>
                    {!selectedProductId && plan.product_name && (
                      <div className="mt-0.5 truncate text-[10px] text-slate-400">
                        {plan.product_name}
                      </div>
                    )}
                    {plan.case_statuses && (
                      <div className="mt-1.5 space-y-1.5 border-t border-slate-200/60 pt-1.5">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="font-mono text-[10px] text-slate-500">
                            {plan.case_count ?? 0}件
                          </span>
                          {Object.entries(plan.case_statuses)
                            .filter(([, count]) => count > 0)
                            .map(([name, count]) => (
                              <span
                                key={name}
                                className={`inline-flex items-center gap-0.5 rounded px-1 py-0.2 text-[9px] font-semibold ring-1 ring-inset ${getCaseStatusChipClass(name)}`}
                              >
                                <span>{name}</span>
                                <span className="font-mono">{count}</span>
                              </span>
                            ))}
                        </div>
                        {plan.latest_run ? (
                          <ExecutionProgressBar stats={plan.latest_run.stats} compact />
                        ) : (
                          <div className="text-[10px] text-slate-400">Run なし</div>
                        )}
                      </div>
                    )}
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Center Pane: TestCases List */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-50">
        {selectedPlan ? (
          <>
            {/* Plan Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-5 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs text-slate-600">
                    TP-{selectedPlan.id}
                  </span>
                  <h1 className="truncate text-base font-bold text-slate-900">
                    {selectedPlan.name}
                  </h1>
                </div>
                <div className="mt-0.5 text-xs text-slate-500">
                  {selectedPlan.product_name} ・ {cases.length} ケース
                </div>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={`/api/tools/export/plan/${selectedPlan.id}?format=markdown`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  MD
                </a>
                <a
                  href={`/api/tools/export/plan/${selectedPlan.id}?format=csv`}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV
                </a>
                <button
                  type="button"
                  onClick={() => openRunModal(false)}
                  className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                >
                  <Play className="h-3.5 w-3.5" />
                  TestRun 作成
                </button>
                <button
                  type="button"
                  onClick={() => setNewCaseOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  新規 Case
                </button>
              </div>
            </div>

            {/* Filter Bar */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-5 py-2.5">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={caseSearch}
                  onChange={(e) => setCaseSearch(e.target.value)}
                  placeholder="ID・件名・本文・タグで絞り込み..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              >
                <option value="">全ステータス</option>
                {meta?.case_statuses.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
              >
                <option value="">全優先度</option>
                {meta?.priorities.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.value}
                  </option>
                ))}
              </select>
              {allTagsInPlan.length > 0 && (
                <select
                  value={tagFilter}
                  onChange={(e) => setTagFilter(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                >
                  <option value="">全タグ</option>
                  {allTagsInPlan.map((t) => (
                    <option key={t} value={t}>
                      #{t}
                    </option>
                  ))}
                </select>
              )}
              <span className="text-xs text-slate-400">
                表示: {filteredCases.length} / {cases.length}
              </span>
            </div>

            {/* Bulk Action Bar */}
            {selectedCaseIds.size > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-b border-emerald-200 bg-emerald-50 px-5 py-2 text-xs">
                <span className="inline-flex items-center gap-1 font-bold text-emerald-800">
                  <CheckSquare className="h-4 w-4" />
                  {selectedCaseIds.size} 件選択中
                </span>
                {confirmedStatusId && (
                  <button
                    type="button"
                    disabled={bulkMut.isPending}
                    onClick={() =>
                      bulkMut.mutate({
                        case_ids: Array.from(selectedCaseIds),
                        case_status_id: confirmedStatusId,
                      })
                    }
                    className="rounded-md bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    一括 CONFIRMED
                  </button>
                )}
                {proposedStatusId && (
                  <button
                    type="button"
                    disabled={bulkMut.isPending}
                    onClick={() =>
                      bulkMut.mutate({
                        case_ids: Array.from(selectedCaseIds),
                        case_status_id: proposedStatusId,
                      })
                    }
                    className="rounded-md bg-amber-500 px-2.5 py-1 font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                  >
                    一括 PROPOSED
                  </button>
                )}
                <div className="flex items-center gap-1">
                  <input
                    type="text"
                    value={bulkTagInput}
                    onChange={(e) => setBulkTagInput(e.target.value)}
                    placeholder="タグ追加..."
                    className="w-28 rounded-md border border-emerald-300 bg-white px-2 py-1 text-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={!bulkTagInput.trim() || bulkMut.isPending}
                    onClick={() =>
                      bulkMut.mutate({
                        case_ids: Array.from(selectedCaseIds),
                        add_tags: [bulkTagInput.trim()],
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-300 bg-white px-2 py-1 font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-40"
                  >
                    <Tag className="h-3 w-3" />
                    付与
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => openRunModal(true)}
                  className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 font-semibold text-white hover:bg-indigo-700"
                >
                  <Play className="h-3 w-3" />
                  選択ケースで Run 作成
                </button>
                <button
                  type="button"
                  disabled={bulkMut.isPending}
                  onClick={() => {
                    if (
                      window.confirm(
                        `選択した ${selectedCaseIds.size} 件をこの TestPlan から解除しますか？`,
                      )
                    ) {
                      bulkMut.mutate({
                        case_ids: Array.from(selectedCaseIds),
                        plan_id: selectedPlan.id,
                        remove_from_plan: true,
                      })
                    }
                  }}
                  className="ml-auto inline-flex items-center gap-1 rounded-md border border-rose-200 bg-white px-2 py-1 font-medium text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3 w-3" />
                  Plan から解除
                </button>
              </div>
            )}

            {/* Case Table */}
            <div className="flex-1 overflow-y-auto">
              {casesLoading ? (
                <div className="p-8 text-center text-sm text-slate-400">
                  テストケースを読み込み中...
                </div>
              ) : filteredCases.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-400">
                  該当するテストケースがありません
                </div>
              ) : (
                <table className="min-w-full divide-y divide-slate-200 bg-white text-sm">
                  <thead className="sticky top-0 z-10 bg-slate-50 text-left text-xs font-semibold text-slate-500 shadow-2xs">
                    <tr>
                      <th className="w-10 px-3 py-2.5">
                        <input
                          type="checkbox"
                          checked={
                            filteredCases.length > 0 &&
                            selectedCaseIds.size === filteredCases.length
                          }
                          onChange={toggleAll}
                          className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                        />
                      </th>
                      <th className="w-20 px-2 py-2.5">ID</th>
                      <th className="px-3 py-2.5">件名 / タグ</th>
                      <th className="w-28 px-3 py-2.5">ステータス</th>
                      <th className="w-16 px-3 py-2.5">優先度</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredCases.map((tc) => {
                      const isSelected = selectedCaseIds.has(tc.id)
                      const isActive = activeCaseId === tc.id
                      return (
                        <tr
                          key={tc.id}
                          onClick={() => setActiveCaseId(tc.id)}
                          className={`cursor-pointer transition ${
                            isActive
                              ? 'bg-emerald-50/80'
                              : isSelected
                                ? 'bg-slate-50'
                                : 'hover:bg-slate-50'
                          }`}
                        >
                          <td
                            className="px-3 py-2.5"
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleOne(tc.id)
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => {}}
                              className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                            />
                          </td>
                          <td className="px-2 py-2.5 font-mono text-xs text-slate-500">
                            TC-{tc.id}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-medium text-slate-900">{tc.summary}</div>
                            {tc.tags.length > 0 && (
                              <div className="mt-1 flex flex-wrap gap-1">
                                {tc.tags.map((t) => (
                                  <span
                                    key={t}
                                    className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                                  >
                                    #{t}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <CaseStatusBadge name={tc.case_status_name} />
                          </td>
                          <td className="px-3 py-2.5">
                            <PriorityBadge value={tc.priority_value} />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center text-sm text-slate-400">
            左のリストから TestPlan を選択してください
          </div>
        )}
      </div>

      {/* Right Pane: Case Inline Editor */}
      {activeCase && (
        <CaseEditorPane
          testCase={activeCase}
          planId={selectedPlanId}
          meta={meta}
          onClose={() => setActiveCaseId(null)}
        />
      )}

      {/* New Plan Modal */}
      <Modal open={newPlanOpen} onClose={() => setNewPlanOpen(false)} title="新規 TestPlan 作成">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            const pid = selectedProductId || products[0]?.id
            if (!pid || !newPlanName.trim()) return
            createPlanMut.mutate({
              product_id: pid,
              name: newPlanName.trim(),
              text: newPlanText,
            })
          }}
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Plan 名 *</label>
            <input
              type="text"
              required
              value={newPlanName}
              onChange={(e) => setNewPlanName(e.target.value)}
              placeholder="例: 認証機能 結合テスト"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">説明</label>
            <textarea
              rows={4}
              value={newPlanText}
              onChange={(e) => setNewPlanText(e.target.value)}
              placeholder="対象仕様書やテスト方針など..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewPlanOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
            >
              キャンセル
            </button>
            <button
              type="submit"
              disabled={createPlanMut.isPending}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              {createPlanMut.isPending ? '作成中...' : '作成'}
            </button>
          </div>
        </form>
      </Modal>

      {/* New Case Modal */}
      <Modal
        open={newCaseOpen}
        onClose={() => setNewCaseOpen(false)}
        title="新規 TestCase 作成"
        maxWidth="max-w-2xl"
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!selectedPlanId || !newCaseSummary.trim()) return
            createCaseMut.mutate({
              plan_id: selectedPlanId,
              summary: newCaseSummary.trim(),
              text: newCaseText,
              case_status_name: newCaseStatus,
              tags: newCaseTags
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean),
            })
          }}
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">件名 *</label>
            <input
              type="text"
              required
              value={newCaseSummary}
              onChange={(e) => setNewCaseSummary(e.target.value)}
              placeholder="例: [ログイン] 正常系: 有効な認証情報でダッシュボードへ遷移"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                ステータス
              </label>
              <select
                value={newCaseStatus}
                onChange={(e) => setNewCaseStatus(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="PROPOSED">PROPOSED（レビュー待ち）</option>
                <option value="CONFIRMED">CONFIRMED（確定）</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                タグ（カンマ区切り）
              </label>
              <input
                type="text"
                value={newCaseTags}
                onChange={(e) => setNewCaseTags(e.target.value)}
                placeholder="ai-browser, smoke"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              本文（Markdown）
            </label>
            <textarea
              rows={10}
              value={newCaseText}
              onChange={(e) => setNewCaseText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewCaseOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
            >
              キャンセル
            </button>
            <button
              type="submit"
              disabled={createCaseMut.isPending}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-700"
            >
              {createCaseMut.isPending ? '作成中...' : '作成'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Run Modal */}
      <Modal open={newRunOpen} onClose={() => setNewRunOpen(false)} title="TestRun 作成">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!selectedPlanId || !newRunSummary.trim()) return
            createRunMut.mutate({
              plan_id: selectedPlanId,
              summary: newRunSummary.trim(),
              build_name: newRunBuild.trim() || 'local-dev',
              case_ids: newRunUseSelectedOnly ? Array.from(selectedCaseIds) : undefined,
              include_unconfirmed: newRunIncludeUnconfirmed,
            })
          }}
        >
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Run 名 *</label>
            <input
              type="text"
              required
              value={newRunSummary}
              onChange={(e) => setNewRunSummary(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Build / ブランチ名
            </label>
            <input
              type="text"
              value={newRunBuild}
              onChange={(e) => setNewRunBuild(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
            />
          </div>
          {newRunUseSelectedOnly ? (
            <div className="rounded-lg bg-indigo-50 p-3 text-xs text-indigo-800">
              選択中の <strong>{selectedCaseIds.size} 件</strong>のテストケースのみをこの
              TestRun に含めます。
            </div>
          ) : (
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={newRunIncludeUnconfirmed}
                onChange={(e) => setNewRunIncludeUnconfirmed(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              PROPOSED（未確定）のケースも含める
            </label>
          )}
          {createRunMut.isError && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {(createRunMut.error as Error)?.message || 'TestRun の作成に失敗しました'}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewRunOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm text-slate-700"
            >
              キャンセル
            </button>
            <button
              type="submit"
              disabled={createRunMut.isPending}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {createRunMut.isPending ? '作成中...' : '作成して実行画面へ'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

function CaseEditorPane({
  testCase,
  planId,
  meta,
  onClose,
}: {
  testCase: TestCase
  planId?: number
  meta?: {
    case_statuses: { id: number; name: string }[]
    priorities: { id: number; value: string }[]
  }
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [summary, setSummary] = useState(testCase.summary)
  const [text, setText] = useState(testCase.text)
  const [statusId, setStatusId] = useState(testCase.case_status)
  const [priorityId, setPriorityId] = useState(testCase.priority)
  const [isAutomated, setIsAutomated] = useState(testCase.is_automated)
  const [tagsText, setTagsText] = useState(testCase.tags.join(', '))
  const [viewMode, setViewMode] = useState<'edit' | 'preview' | 'split'>('split')
  const [savedNotice, setSavedNotice] = useState(false)

  useEffect(() => {
    setSummary(testCase.summary)
    setText(testCase.text)
    setStatusId(testCase.case_status)
    setPriorityId(testCase.priority)
    setIsAutomated(testCase.is_automated)
    setTagsText(testCase.tags.join(', '))
    setSavedNotice(false)
  }, [testCase])

  const updateMut = useMutation({
    mutationFn: () =>
      api.updateCase(testCase.id, {
        summary: summary.trim(),
        text,
        case_status_id: statusId,
        priority_id: priorityId,
        is_automated: isAutomated,
        tags: tagsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cases', planId] })
      queryClient.invalidateQueries({ queryKey: ['plans'] })
      queryClient.invalidateQueries({ queryKey: ['product-case-summary'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setSavedNotice(true)
      setTimeout(() => setSavedNotice(false), 2000)
    },
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        updateMut.mutate()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [updateMut])

  return (
    <div className="flex w-[560px] shrink-0 flex-col border-l border-slate-200 bg-white shadow-xl">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
            TC-{testCase.id}
          </span>
          {savedNotice && (
            <span className="text-xs font-semibold text-emerald-600">保存しました</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={updateMut.isPending}
            onClick={() => updateMut.mutate()}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {updateMut.isPending ? '保存中...' : '保存 (Ctrl+S)'}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Meta Form */}
      <div className="space-y-3 border-b border-slate-200 bg-slate-50/70 p-4">
        <input
          type="text"
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 focus:border-emerald-500 focus:outline-none"
        />
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">
              ステータス
            </label>
            <select
              value={statusId}
              onChange={(e) => setStatusId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
            >
              {meta?.case_statuses.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">優先度</label>
            <select
              value={priorityId}
              onChange={(e) => setPriorityId(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
            >
              {meta?.priorities.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.value}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end pb-1.5">
            <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={isAutomated}
                onChange={(e) => setIsAutomated(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-emerald-600"
              />
              自動化済
            </label>
          </div>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">
            タグ（カンマ区切り）
          </label>
          <input
            type="text"
            value={tagsText}
            onChange={(e) => setTagsText(e.target.value)}
            placeholder="ai-browser, regression"
            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          />
        </div>
      </div>

      {/* Markdown Toolbar */}
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2">
        <span className="text-xs font-semibold text-slate-600">本文 (Markdown)</span>
        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setViewMode('edit')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${
              viewMode === 'edit' ? 'bg-white font-semibold text-slate-900 shadow-2xs' : 'text-slate-500'
            }`}
          >
            <FileCode2 className="h-3.5 w-3.5" />
            編集
          </button>
          <button
            type="button"
            onClick={() => setViewMode('split')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${
              viewMode === 'split' ? 'bg-white font-semibold text-slate-900 shadow-2xs' : 'text-slate-500'
            }`}
          >
            <SplitSquareHorizontal className="h-3.5 w-3.5" />
            分割
          </button>
          <button
            type="button"
            onClick={() => setViewMode('preview')}
            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 ${
              viewMode === 'preview' ? 'bg-white font-semibold text-slate-900 shadow-2xs' : 'text-slate-500'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            プレビュー
          </button>
        </div>
      </div>

      {/* Markdown Body */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {viewMode === 'edit' && (
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="h-full w-full resize-none p-4 font-mono text-xs leading-relaxed text-slate-800 focus:outline-none"
          />
        )}
        {viewMode === 'preview' && (
          <div className="h-full overflow-y-auto p-4">
            <MarkdownView content={text} />
          </div>
        )}
        {viewMode === 'split' && (
          <div className="grid h-full grid-rows-2 divide-y divide-slate-200 overflow-hidden">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="h-full w-full resize-none p-3 font-mono text-xs leading-relaxed text-slate-800 focus:outline-none"
            />
            <div className="h-full overflow-y-auto bg-slate-50/50 p-4">
              <MarkdownView content={text} />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
