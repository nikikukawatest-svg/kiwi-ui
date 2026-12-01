import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Keyboard,
  MessageSquare,
  MinusCircle,
  Paperclip,
  Send,
  ShieldAlert,
  SkipForward,
  Trash2,
  XCircle,
} from 'lucide-react'
import { api } from '../api/client'
import { useSelectedProduct } from '../contexts/ProductContext'
import type { TestExecution } from '../types/kiwi'
import { ExecutionProgressBar } from '../components/ProgressBar'
import { ExecutionStatusBadge, PriorityBadge } from '../components/StatusBadge'
import { MarkdownView } from '../components/MarkdownView'

const STATUS_ACTIONS = [
  {
    name: 'PASSED',
    key: '1',
    label: 'PASSED',
    icon: CheckCircle2,
    btnClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
  },
  {
    name: 'FAILED',
    key: '2',
    label: 'FAILED',
    icon: XCircle,
    btnClass: 'bg-rose-600 hover:bg-rose-700 text-white',
  },
  {
    name: 'BLOCKED',
    key: '3',
    label: 'BLOCKED',
    icon: ShieldAlert,
    btnClass: 'bg-amber-500 hover:bg-amber-600 text-white',
  },
  {
    name: 'WAIVED',
    key: '4',
    label: 'WAIVED',
    icon: SkipForward,
    btnClass: 'bg-sky-600 hover:bg-sky-700 text-white',
  },
  {
    name: 'IDLE',
    key: '5',
    label: 'IDLE',
    icon: MinusCircle,
    btnClass: 'bg-slate-200 hover:bg-slate-300 text-slate-800',
  },
] as const

export function RunExecutionPage() {
  const { runId } = useParams()
  const numericRunId = Number(runId)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { selectedProductId } = useSelectedProduct()
  const runsListPath = selectedProductId !== undefined ? `/runs?productId=${selectedProductId}` : '/runs'

  const [filterStatus, setFilterStatus] = useState<string>('ALL')
  const [activeExecId, setActiveExecId] = useState<number | null>(null)
  const [autoAdvance, setAutoAdvance] = useState(true)
  const [commentText, setCommentText] = useState('')
  const [toast, setToast] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const showToast = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(null), 2200)
  }

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['run-detail', numericRunId],
    queryFn: () => api.getRunDetail(numericRunId),
    enabled: !Number.isNaN(numericRunId),
  })

  const filteredExecutions = useMemo(() => {
    if (!data) return []
    if (filterStatus === 'ALL') return data.executions
    return data.executions.filter((e) => e.status_name.toUpperCase() === filterStatus)
  }, [data, filterStatus])

  useEffect(() => {
    if (!activeExecId && filteredExecutions.length > 0) {
      const firstIdle = filteredExecutions.find((e) => e.status_name.toUpperCase() === 'IDLE')
      setActiveExecId((firstIdle || filteredExecutions[0]).id)
    }
  }, [filteredExecutions, activeExecId])

  const activeExec: TestExecution | null = useMemo(() => {
    if (!data) return null
    return data.executions.find((e) => e.id === activeExecId) || filteredExecutions[0] || null
  }, [data, activeExecId, filteredExecutions])

  const { data: comments = [], refetch: refetchComments } = useQuery({
    queryKey: ['execution-comments', activeExec?.id],
    queryFn: () => api.getExecutionComments(activeExec!.id),
    enabled: !!activeExec?.id,
  })

  const judgeMut = useMutation({
    mutationFn: ({
      execId,
      statusName,
      comment,
    }: {
      execId: number
      statusName: string
      comment?: string
    }) => api.updateExecution(execId, { status_name: statusName, comment }),
    onSuccess: (_res, vars) => {
      queryClient.invalidateQueries({ queryKey: ['run-detail', numericRunId] })
      queryClient.invalidateQueries({ queryKey: ['execution-comments', vars.execId] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setCommentText('')
      showToast(`#${vars.execId} を ${vars.statusName} に記録しました`)

      if (autoAdvance && data) {
        const idx = filteredExecutions.findIndex((e) => e.id === vars.execId)
        const nextCandidate =
          filteredExecutions.slice(idx + 1).find((e) => e.status_name.toUpperCase() === 'IDLE') ||
          filteredExecutions[idx + 1]
        if (nextCandidate) {
          setActiveExecId(nextCandidate.id)
        }
      }
    },
  })

  const commentMut = useMutation({
    mutationFn: ({ execId, comment }: { execId: number; comment: string }) =>
      api.addExecutionComment(execId, comment),
    onSuccess: () => {
      setCommentText('')
      refetchComments()
      showToast('コメントを追加しました')
    },
  })

  const uploadMut = useMutation({
    mutationFn: ({ execId, file }: { execId: number; file: File }) =>
      api.uploadExecutionAttachment(execId, numericRunId, file),
    onSuccess: (res) => {
      refetchComments()
      showToast(`証跡を添付しました: ${res.filename}`)
    },
  })

  const deleteMut = useMutation({
    mutationFn: () => api.deleteRun(numericRunId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['runs'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.removeQueries({ queryKey: ['run-detail', numericRunId] })
      navigate(runsListPath, { replace: true })
    },
    onError: (err) => {
      showToast(`削除に失敗しました: ${(err as Error)?.message || '不明なエラー'}`)
    },
  })

  const moveSelection = useCallback(
    (delta: number) => {
      if (filteredExecutions.length === 0) return
      const curIdx = filteredExecutions.findIndex((e) => e.id === activeExec?.id)
      const nextIdx = Math.max(0, Math.min(filteredExecutions.length - 1, curIdx + delta))
      setActiveExecId(filteredExecutions[nextIdx].id)
    },
    [filteredExecutions, activeExec?.id],
  )

  const handleJudge = useCallback(
    (statusName: string) => {
      if (!activeExec || judgeMut.isPending) return
      judgeMut.mutate({
        execId: activeExec.id,
        statusName,
        comment: commentText.trim() || undefined,
      })
    },
    [activeExec, commentText, judgeMut],
  )

  // Keyboard shortcuts (J/K navigation, 1-5 status)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return
      if (e.metaKey || e.ctrlKey || e.altKey) return

      if (e.key === 'j' || e.key === 'ArrowDown') {
        e.preventDefault()
        moveSelection(1)
      } else if (e.key === 'k' || e.key === 'ArrowUp') {
        e.preventDefault()
        moveSelection(-1)
      } else {
        const matched = STATUS_ACTIONS.find((a) => a.key === e.key)
        if (matched) {
          e.preventDefault()
          handleJudge(matched.name)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [moveSelection, handleJudge])

  // Clipboard image paste for screenshots
  const handlePaste = (e: React.ClipboardEvent) => {
    if (!activeExec) return
    const items = e.clipboardData?.items
    if (!items) return
    for (const item of Array.from(items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile()
        if (file) {
          const named = new File(
            [file],
            `screenshot-exec-${activeExec.id}-${Date.now()}.png`,
            { type: file.type },
          )
          uploadMut.mutate({ execId: activeExec.id, file: named })
        }
      }
    }
  }

  if (isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-slate-500">
        TestRun を読み込み中...
      </div>
    )
  }
  if (isError || !data) {
    return (
      <div className="flex flex-1 items-center justify-center text-sm text-rose-600">
        {(error as Error)?.message || 'TestRun の読み込みに失敗しました'}
      </div>
    )
  }

  const { run, stats } = data

  return (
    <div className="flex flex-1 flex-col overflow-hidden" onPaste={handlePaste}>
      {/* Top Run Header */}
      <header className="border-b border-slate-200 bg-white px-5 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Link
                to={runsListPath}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <ArrowLeft className="h-4 w-4" />
              </Link>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-semibold text-slate-600">
                TR-{run.id}
              </span>
              <h1 className="truncate text-base font-bold text-slate-900">{run.summary}</h1>
            </div>
            <div className="ml-7 mt-0.5 text-xs text-slate-500">
              {run.product_name} / TP-{run.plan} {run.plan_name} / Build:{' '}
              <span className="font-mono">{run.build_name || '-'}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-64">
              <ExecutionProgressBar stats={stats} showLegend compact />
            </div>
            <a
              href={`/api/tools/export/run/${run.id}?format=markdown`}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              MD
            </a>
            <a
              href={`/api/tools/export/run/${run.id}?format=csv`}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </a>
            <button
              type="button"
              disabled={deleteMut.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    `TestRun TR-${run.id}「${run.summary}」を削除しますか？\n関連する実行結果もすべて削除されます。`,
                  )
                ) {
                  deleteMut.mutate()
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-50 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {deleteMut.isPending ? '削除中...' : '削除'}
            </button>
          </div>
        </div>
      </header>

      {/* Split Workbench */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Execution List */}
        <aside className="flex w-80 shrink-0 flex-col border-r border-slate-200 bg-white">
          <div className="flex flex-wrap gap-1 border-b border-slate-200 p-2.5 text-xs">
            {[
              { id: 'ALL', label: `全て (${stats.total})` },
              { id: 'IDLE', label: `未実施 (${stats.IDLE})` },
              { id: 'FAILED', label: `FAIL (${stats.FAILED})` },
              { id: 'BLOCKED', label: `BLK (${stats.BLOCKED})` },
              { id: 'PASSED', label: `PASS (${stats.PASSED})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterStatus(tab.id)}
                className={`rounded-md px-2 py-1 font-medium transition ${
                  filterStatus === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {filteredExecutions.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                該当する項目がありません
              </div>
            ) : (
              filteredExecutions.map((ex) => {
                const isSelected = activeExec?.id === ex.id
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => setActiveExecId(ex.id)}
                    className={`w-full px-3.5 py-3 text-left transition ${
                      isSelected
                        ? 'bg-emerald-50 ring-1 ring-inset ring-emerald-200'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-slate-400">
                        TC-{ex.case}
                      </span>
                      <ExecutionStatusBadge name={ex.status_name} />
                    </div>
                    <div className="mt-1 line-clamp-2 text-xs font-semibold text-slate-800">
                      {ex.case_summary}
                    </div>
                  </button>
                )
              })
            )}
          </div>

          <div className="border-t border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
            <span className="inline-flex items-center gap-1">
              <Keyboard className="h-3.5 w-3.5" />
              <kbd className="rounded border bg-white px-1">J</kbd>/
              <kbd className="rounded border bg-white px-1">K</kbd> 移動 ・
              <kbd className="rounded border bg-white px-1">1</kbd>-
              <kbd className="rounded border bg-white px-1">5</kbd> 判定
            </span>
          </div>
        </aside>

        {/* Right Detail & Judge Workbench */}
        <section className="flex min-w-0 flex-1 flex-col overflow-hidden bg-slate-50">
          {activeExec ? (
            <>
              {/* Sticky Judge Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-6 py-3 shadow-2xs">
                <div className="flex flex-wrap items-center gap-2">
                  {STATUS_ACTIONS.map(({ name, key, label, icon: Icon, btnClass }) => (
                    <button
                      key={name}
                      type="button"
                      disabled={judgeMut.isPending}
                      onClick={() => handleJudge(name)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold shadow-xs transition disabled:opacity-50 ${btnClass} ${
                        activeExec.status_name.toUpperCase() === name
                          ? 'ring-2 ring-slate-900 ring-offset-1'
                          : ''
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {label}
                      <span className="ml-0.5 rounded bg-black/15 px-1 font-mono text-[10px]">
                        {key}
                      </span>
                    </button>
                  ))}
                </div>

                <label className="flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-600">
                  <input
                    type="checkbox"
                    checked={autoAdvance}
                    onChange={(e) => setAutoAdvance(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                  />
                  判定後に自動で次へ
                </label>
              </div>

              {/* Scrollable Case Content & Comments */}
              <div className="flex-1 overflow-y-auto p-6">
                <div className="mx-auto max-w-4xl space-y-5">
                  {/* Case Card */}
                  <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
                        Exec #{activeExec.id} / TC-{activeExec.case}
                      </span>
                      <ExecutionStatusBadge name={activeExec.status_name} />
                      <PriorityBadge value={activeExec.priority_value} />
                      {activeExec.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600"
                        >
                          #{t}
                        </span>
                      ))}
                    </div>
                    <h2 className="mt-3 text-lg font-bold text-slate-900">
                      {activeExec.case_summary}
                    </h2>
                    <div className="mt-4 border-t border-slate-100 pt-4">
                      <MarkdownView content={activeExec.case_text} />
                    </div>
                  </div>

                  {/* Comment & Evidence Box */}
                  <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                        <MessageSquare className="h-4 w-4 text-emerald-600" />
                        結果コメント・証跡添付
                      </h3>
                      <div>
                        <input
                          ref={fileInputRef}
                          type="file"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            if (f) {
                              uploadMut.mutate({ execId: activeExec.id, file: f })
                              e.target.value = ''
                            }
                          }}
                        />
                        <button
                          type="button"
                          disabled={uploadMut.isPending}
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Paperclip className="h-3.5 w-3.5" />
                          {uploadMut.isPending ? '添付中...' : '証跡ファイル添付 (Ctrl+Vでスクショ可)'}
                        </button>
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <textarea
                        rows={2}
                        value={commentText}
                        onChange={(e) => setCommentText(e.target.value)}
                        placeholder="確認結果や不具合内容を入力...（上の判定ボタンを押すと同時に記録されます）"
                        className="flex-1 rounded-lg border border-slate-300 p-2.5 text-sm focus:border-emerald-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!commentText.trim() || commentMut.isPending}
                        onClick={() =>
                          commentMut.mutate({
                            execId: activeExec.id,
                            comment: commentText.trim(),
                          })
                        }
                        className="inline-flex shrink-0 items-center gap-1 self-end rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                      >
                        <Send className="h-3.5 w-3.5" />
                        コメント送信
                      </button>
                    </div>

                    {/* Comments History */}
                    <div className="mt-4 space-y-2">
                      {comments.length === 0 ? (
                        <p className="text-xs text-slate-400">コメントはまだありません</p>
                      ) : (
                        comments.map((c, idx) => (
                          <div
                            key={c.id ?? idx}
                            className="rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs"
                          >
                            <div className="mb-1 flex items-center justify-between text-[11px] text-slate-400">
                              <span className="font-semibold text-slate-600">
                                {c.user_name || 'tester'}
                              </span>
                              <span>{c.submit_date || ''}</span>
                            </div>
                            <div className="whitespace-pre-wrap text-slate-700">{c.comment}</div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center text-sm text-slate-400">
              左のリストから実行項目を選択してください
            </div>
          )}
        </section>
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  )
}
