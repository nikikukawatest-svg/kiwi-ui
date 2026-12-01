import React, { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BookmarkPlus,
  Download,
  FileSpreadsheet,
  FolderSync,
  Play,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react'
import { api } from '../api/client'
import { useSelectedProduct } from '../contexts/ProductContext'
import type { SyncSpecsResponse } from '../types/kiwi'

const SAMPLE_CSV = `summary,status,priority,tags,text
[ログイン] 正常系: メール・パスワードでログイン,PROPOSED,P1,"ai-browser,smoke","## 手順\n1. ログイン画面を開く\n2. 認証情報を入力して送信\n## 期待結果\n- ダッシュボードへ遷移すること"
[ログイン] 異常系: 不正パスワードでエラー表示,PROPOSED,P2,"ai-browser","## 手順\n1. 誤ったパスワードで送信\n## 期待結果\n- エラーメッセージが表示されること"`

const SAMPLE_MD = `## [ログイン] 正常系: メール・パスワードでログイン
### 前提条件
- 有効なアカウントが存在すること

### 手順
1. ログイン画面を開く
2. 認証情報を入力してログインする

### 期待結果
- ダッシュボード画面が表示される

## [ログイン] 異常系: 不正パスワードでエラー表示
### 手順
1. 誤ったパスワードでログインを試行する

### 期待結果
- ログインエラーが表示される`

export function SyncToolsPage() {
  const queryClient = useQueryClient()
  const { selectedProductId } = useSelectedProduct()
  const [tab, setTab] = useState<'sync' | 'import' | 'export'>('sync')

  // Sync specs state
  const [projectPath, setProjectPath] = useState('/home/nobuki/its-endpoint-shield-manager')
  const [projectName, setProjectName] = useState('its-endpoint-shield-manager')
  const [productName, setProductName] = useState('')
  const [specsDir, setSpecsDir] = useState('docs/00_要件仕様書')
  const [specFilter, setSpecFilter] = useState('')
  const [docsOnly, setDocsOnly] = useState(false)
  const [updateExisting, setUpdateExisting] = useState(false)
  const [prune, setPrune] = useState(false)
  const [syncResult, setSyncResult] = useState<SyncSpecsResponse | null>(null)

  // Import state
  const [importPlanId, setImportPlanId] = useState<string>('')
  const [importFormat, setImportFormat] = useState<'csv' | 'markdown'>('csv')
  const [importContent, setImportContent] = useState(SAMPLE_CSV)
  const [importStatus, setImportStatus] = useState('PROPOSED')
  const [importPriority, setImportPriority] = useState('P2')
  const [importPreview, setImportPreview] = useState<
    { summary: string; text: string; status: string; priority: string; tags: string[] }[] | null
  >(null)
  const [importMessage, setImportMessage] = useState<string | null>(null)

  // Export state
  const [exportPlanId, setExportPlanId] = useState<string>('')
  const [exportRunId, setExportRunId] = useState<string>('')

  const { data: products = [] } = useQuery({
    queryKey: ['products'],
    queryFn: api.listProducts,
  })
  const selectedProduct =
    selectedProductId !== undefined
      ? products.find((p) => p.id === selectedProductId)
      : undefined

  const { data: bookmarks = [] } = useQuery({
    queryKey: ['project-bookmarks'],
    queryFn: api.listProjects,
  })
  const { data: plans = [] } = useQuery({
    queryKey: ['plans', selectedProductId ?? 'all'],
    queryFn: () => api.listPlans({ product_id: selectedProductId }),
  })
  const { data: runs = [] } = useQuery({
    queryKey: ['runs', selectedProductId ?? 'all'],
    queryFn: () => api.listRuns({ product_id: selectedProductId }),
  })

  // Sync productName & reset plan/run selections when selected Product changes
  useEffect(() => {
    if (selectedProduct) {
      setProductName(selectedProduct.name)
    } else if (selectedProductId === undefined) {
      setProductName('')
    }
    setImportPlanId('')
    setExportPlanId('')
    setExportRunId('')
  }, [selectedProductId, selectedProduct?.name])

  const saveBookmarkMut = useMutation({
    mutationFn: api.saveProject,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['project-bookmarks'] }),
  })

  const deleteBookmarkMut = useMutation({
    mutationFn: api.deleteProject,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['project-bookmarks'] }),
  })

  const syncMut = useMutation({
    mutationFn: api.runSyncSpecs,
    onSuccess: (res) => {
      setSyncResult(res)
      queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      queryClient.invalidateQueries({ queryKey: ['plans'] })
      queryClient.invalidateQueries({ queryKey: ['cases'] })
    },
  })

  const importMut = useMutation({
    mutationFn: api.importCases,
    onSuccess: (res) => {
      if (res.dry_run) {
        setImportPreview(res.preview || [])
        setImportMessage(`${res.count ?? 0} 件のケースが抽出されました（プレビュー）`)
      } else {
        setImportPreview(null)
        setImportMessage(
          `${res.created_count ?? 0} 件を登録しました` +
            (res.errors?.length ? `（エラー ${res.errors.length} 件）` : ''),
        )
        queryClient.invalidateQueries({ queryKey: ['cases'] })
        queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      }
    },
  })

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              仕様書同期・インポート / エクスポート
            </h1>
            <p className="text-sm text-slate-500">
              要件仕様書からのテスト項目同期（sync_kiwi_specs.py）や CSV / Markdown の一括入出力
            </p>
          </div>
          {selectedProduct && (
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
              対象 Product: {selectedProduct.name}
            </span>
          )}
        </div>

        {/* Tabs */}
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
          <button
            type="button"
            onClick={() => setTab('sync')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === 'sync' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FolderSync className="h-4 w-4" />
            仕様書同期 GUI
          </button>
          <button
            type="button"
            onClick={() => setTab('import')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === 'import' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Upload className="h-4 w-4" />
            CSV / MD インポート
          </button>
          <button
            type="button"
            onClick={() => setTab('export')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold transition ${
              tab === 'export' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Download className="h-4 w-4" />
            エクスポート
          </button>
        </div>

        {/* TAB 1: Spec Sync */}
        {tab === 'sync' && (
          <div className="grid gap-5 lg:grid-cols-3">
            {/* Bookmarks */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800">プロジェクトブックマーク</h2>
                <button
                  type="button"
                  onClick={() => {
                    if (!projectPath.trim()) return
                    saveBookmarkMut.mutate({
                      name:
                        projectName.trim() ||
                        projectPath.trim().split('/').filter(Boolean).pop() ||
                        'project',
                      path: projectPath.trim(),
                      product: productName.trim(),
                      specs_dir: specsDir.trim() || 'docs/00_要件仕様書',
                    })
                  }}
                  className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                >
                  <BookmarkPlus className="h-3.5 w-3.5" />
                  現在を保存
                </button>
              </div>
              {bookmarks.length === 0 ? (
                <p className="text-xs text-slate-400">
                  よく使うプロジェクトパスを保存しておくとワンクリックで切替できます。
                </p>
              ) : (
                <div className="space-y-1.5">
                  {bookmarks.map((bm) => (
                    <div
                      key={bm.path}
                      className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 hover:bg-slate-50"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setProjectName(bm.name)
                          setProjectPath(bm.path)
                          setProductName(bm.product)
                          setSpecsDir(bm.specs_dir)
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="truncate text-xs font-bold text-slate-800">{bm.name}</div>
                        <div className="truncate font-mono text-[10px] text-slate-400">
                          {bm.path}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteBookmarkMut.mutate(bm.path)}
                        className="ml-2 rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Sync Form & Console */}
            <div className="space-y-4 lg:col-span-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      プロジェクトパス（絶対パス）*
                    </label>
                    <input
                      type="text"
                      value={projectPath}
                      onChange={(e) => setProjectPath(e.target.value)}
                      placeholder="/home/nobuki/my-project"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      仕様書ディレクトリ (--specs-dir)
                    </label>
                    <input
                      type="text"
                      value={specsDir}
                      onChange={(e) => setSpecsDir(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      対象 Product 名（空欄時は .env.kiwi / ディレクトリ名）
                    </label>
                    <input
                      type="text"
                      value={productName}
                      onChange={(e) => setProductName(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      特定機能のみ絞り込み (--spec 任意)
                    </label>
                    <input
                      type="text"
                      value={specFilter}
                      onChange={(e) => setSpecFilter(e.target.value)}
                      placeholder="例: 認証"
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-xs text-slate-700">
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={docsOnly}
                      onChange={(e) => setDocsOnly(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                    />
                    Markdown 生成のみ (--docs-only)
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={updateExisting}
                      onChange={(e) => setUpdateExisting(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                    />
                    既存ケース本文も更新 (--update-existing)
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={prune}
                      onChange={(e) => setPrune(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                    />
                    廃止項目を解除 (--prune)
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={syncMut.isPending || !projectPath.trim()}
                    onClick={() =>
                      syncMut.mutate({
                        project_path: projectPath.trim(),
                        product: productName.trim() || undefined,
                        specs_dir: specsDir.trim() || undefined,
                        spec: specFilter.trim() || undefined,
                        dry_run: true,
                        docs_only: docsOnly,
                        update_existing: updateExisting,
                        prune,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Terminal className="h-3.5 w-3.5" />
                    Dry-Run プレビュー
                  </button>
                  <button
                    type="button"
                    disabled={syncMut.isPending || !projectPath.trim()}
                    onClick={() => {
                      if (
                        !window.confirm('Kiwi TCMS へ同期を実行しますか？（先に Dry-Run 推奨）')
                      ) {
                        return
                      }
                      syncMut.mutate({
                        project_path: projectPath.trim(),
                        product: productName.trim() || undefined,
                        specs_dir: specsDir.trim() || undefined,
                        spec: specFilter.trim() || undefined,
                        dry_run: false,
                        docs_only: docsOnly,
                        update_existing: updateExisting,
                        prune,
                      })
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" />
                    {syncMut.isPending ? '実行中...' : '同期を実行'}
                  </button>
                </div>

                {syncMut.isError && (
                  <p className="text-xs text-rose-600">
                    {(syncMut.error as Error)?.message}
                  </p>
                )}
              </div>

              {syncResult && (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-900 text-slate-100 shadow-xs">
                  <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2 text-xs">
                    <span className="font-mono text-slate-300">
                      exit={syncResult.returncode} | {syncResult.cwd}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 font-semibold ${
                        syncResult.ok
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-rose-500/20 text-rose-300'
                      }`}
                    >
                      {syncResult.ok ? 'SUCCESS' : 'FAILED'}
                    </span>
                  </div>
                  <pre className="max-h-96 overflow-auto p-4 font-mono text-xs leading-relaxed text-slate-200">
                    {syncResult.stdout || '(stdout なし)'}
                    {syncResult.stderr ? `\n--- STDERR ---\n${syncResult.stderr}` : ''}
                  </pre>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: Import */}
        {tab === 'import' && (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
            <div className="grid gap-3 md:grid-cols-4">
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  インポート先 TestPlan *
                </label>
                <select
                  value={importPlanId}
                  onChange={(e) => setImportPlanId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">選択してください</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.product_name}] TP-{p.id} {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">形式</label>
                <select
                  value={importFormat}
                  onChange={(e) => {
                    const fmt = e.target.value as 'csv' | 'markdown'
                    setImportFormat(fmt)
                    setImportContent(fmt === 'csv' ? SAMPLE_CSV : SAMPLE_MD)
                    setImportPreview(null)
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="csv">CSV</option>
                  <option value="markdown">Markdown (## 見出し単位)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  既定ステータス / 優先度
                </label>
                <div className="flex gap-2">
                  <select
                    value={importStatus}
                    onChange={(e) => setImportStatus(e.target.value)}
                    className="w-1/2 rounded-lg border border-slate-300 px-2 py-2 text-xs"
                  >
                    <option value="PROPOSED">PROPOSED</option>
                    <option value="CONFIRMED">CONFIRMED</option>
                  </select>
                  <select
                    value={importPriority}
                    onChange={(e) => setImportPriority(e.target.value)}
                    className="w-1/2 rounded-lg border border-slate-300 px-2 py-2 text-xs"
                  >
                    <option value="P1">P1</option>
                    <option value="P2">P2</option>
                    <option value="P3">P3</option>
                    <option value="P4">P4</option>
                  </select>
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                インポートデータ
              </label>
              <textarea
                rows={10}
                value={importContent}
                onChange={(e) => setImportContent(e.target.value)}
                className="w-full rounded-lg border border-slate-300 p-3 font-mono text-xs focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!importPlanId || !importContent.trim() || importMut.isPending}
                onClick={() =>
                  importMut.mutate({
                    plan_id: Number(importPlanId),
                    format: importFormat,
                    content: importContent,
                    default_status: importStatus,
                    default_priority: importPriority,
                    dry_run: true,
                  })
                }
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40"
              >
                抽出プレビュー
              </button>
              <button
                type="button"
                disabled={!importPlanId || !importContent.trim() || importMut.isPending}
                onClick={() =>
                  importMut.mutate({
                    plan_id: Number(importPlanId),
                    format: importFormat,
                    content: importContent,
                    default_status: importStatus,
                    default_priority: importPriority,
                    dry_run: false,
                  })
                }
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
              >
                {importMut.isPending ? '処理中...' : 'Kiwi TCMS へ一括登録'}
              </button>
              {importMessage && (
                <span className="text-xs font-semibold text-emerald-700">{importMessage}</span>
              )}
            </div>

            {importPreview && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="mb-2 text-xs font-bold text-slate-700">
                  抽出プレビュー ({importPreview.length} 件)
                </div>
                <div className="max-h-64 space-y-2 overflow-y-auto">
                  {importPreview.map((item, idx) => (
                    <div key={idx} className="rounded bg-white p-2.5 text-xs shadow-2xs">
                      <div className="font-semibold text-slate-900">
                        {idx + 1}. {item.summary}
                      </div>
                      <div className="mt-1 line-clamp-2 whitespace-pre-wrap text-slate-500">
                        {item.text}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: Export */}
        {tab === 'export' && (
          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
                TestPlan（テストケース一覧）エクスポート
              </h2>
              <select
                value={exportPlanId}
                onChange={(e) => setExportPlanId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">TestPlan を選択...</option>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    [{p.product_name}] TP-{p.id} {p.name}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <a
                  href={exportPlanId ? `/api/tools/export/plan/${exportPlanId}?format=markdown` : '#'}
                  className={`inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white ${
                    exportPlanId ? 'hover:bg-slate-800' : 'pointer-events-none opacity-40'
                  }`}
                >
                  <Download className="h-3.5 w-3.5" />
                  Markdown で保存
                </a>
                <a
                  href={exportPlanId ? `/api/tools/export/plan/${exportPlanId}?format=csv` : '#'}
                  className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 ${
                    exportPlanId ? 'hover:bg-slate-50' : 'pointer-events-none opacity-40'
                  }`}
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV で保存
                </a>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800">
                <FileSpreadsheet className="h-4 w-4 text-indigo-600" />
                TestRun（実行結果レポート）エクスポート
              </h2>
              <select
                value={exportRunId}
                onChange={(e) => setExportRunId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="">TestRun を選択...</option>
                {runs.map((r) => (
                  <option key={r.id} value={r.id}>
                    [{r.product_name}] TR-{r.id} {r.summary}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <a
                  href={exportRunId ? `/api/tools/export/run/${exportRunId}?format=markdown` : '#'}
                  className={`inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white ${
                    exportRunId ? 'hover:bg-slate-800' : 'pointer-events-none opacity-40'
                  }`}
                >
                  <Download className="h-3.5 w-3.5" />
                  Markdown で保存
                </a>
                <a
                  href={exportRunId ? `/api/tools/export/run/${exportRunId}?format=csv` : '#'}
                  className={`inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 ${
                    exportRunId ? 'hover:bg-slate-50' : 'pointer-events-none opacity-40'
                  }`}
                >
                  <Download className="h-3.5 w-3.5" />
                  CSV で保存
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
