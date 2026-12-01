import type {
  DashboardResponse,
  ExecutionComment,
  HealthInfo,
  MetaData,
  Product,
  ProductCaseSummary,
  ProjectBookmark,
  RunDetailResponse,
  SyncSpecsResponse,
  TestCase,
  TestPlan,
  TestRunSummary,
} from '../types/kiwi'

const BASE = '/api'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
    ...init,
  })
  if (!res.ok) {
    let detail = `HTTP ${res.status}`
    try {
      const data = await res.json()
      detail = data.detail || JSON.stringify(data)
    } catch {
      const text = await res.text()
      if (text) detail = text
    }
    throw new Error(detail)
  }
  return res.json() as Promise<T>
}

function toQuery(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v))
    }
  }
  const str = sp.toString()
  return str ? `?${str}` : ''
}

export const api = {
  getHealth: () => request<HealthInfo>('/health'),
  getMeta: (refresh = false) => request<MetaData>(`/meta${toQuery({ refresh })}`),
  refreshMeta: () => request<MetaData>('/meta/refresh', { method: 'POST' }),
  getDashboard: () => request<DashboardResponse>('/dashboard'),

  listProducts: () => request<Product[]>('/products'),
  getProductCaseSummary: (productId?: number) =>
    request<ProductCaseSummary>(`/products/case-summary${toQuery({ product_id: productId })}`),
  createProduct: (body: { name: string; description?: string; version?: string }) =>
    request('/products', { method: 'POST', body: JSON.stringify(body) }),

  listPlans: (params?: { product_id?: number; is_active?: boolean; q?: string }) =>
    request<TestPlan[]>(`/plans${toQuery(params || {})}`),
  getPlan: (planId: number) => request<TestPlan>(`/plans/${planId}`),
  createPlan: (body: {
    name: string
    product_id: number
    version_id?: number
    type_id?: number
    text?: string
    is_active?: boolean
  }) => request<TestPlan>('/plans', { method: 'POST', body: JSON.stringify(body) }),
  updatePlan: (
    planId: number,
    body: { name?: string; text?: string; is_active?: boolean; type_id?: number },
  ) => request<TestPlan>(`/plans/${planId}`, { method: 'PATCH', body: JSON.stringify(body) }),

  listCases: (params?: {
    plan_id?: number
    product_id?: number
    status_id?: number
    priority_id?: number
    tag?: string
    q?: string
  }) => request<TestCase[]>(`/cases${toQuery(params || {})}`),
  getCase: (caseId: number) => request<TestCase>(`/cases/${caseId}`),
  createCase: (body: {
    plan_id?: number
    product_id?: number
    summary: string
    text: string
    case_status_id?: number
    case_status_name?: string
    priority_id?: number
    category_id?: number
    is_automated?: boolean
    tags?: string[]
  }) => request<TestCase>('/cases', { method: 'POST', body: JSON.stringify(body) }),
  updateCase: (
    caseId: number,
    body: {
      summary?: string
      text?: string
      case_status_id?: number
      priority_id?: number
      category_id?: number
      is_automated?: boolean
      tags?: string[]
    },
  ) => request<TestCase>(`/cases/${caseId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  bulkUpdateCases: (body: {
    case_ids: number[]
    plan_id?: number
    case_status_id?: number
    priority_id?: number
    is_automated?: boolean
    add_tags?: string[]
    remove_tags?: string[]
    remove_from_plan?: boolean
  }) =>
    request<{ updated_count: number; errors: { case_id: number; error: string }[] }>(
      '/cases/bulk-update',
      { method: 'POST', body: JSON.stringify(body) },
    ),
  removeCaseFromPlan: (planId: number, caseId: number) =>
    request(`/plans/${planId}/cases/${caseId}`, { method: 'DELETE' }),

  listRuns: (params?: { product_id?: number; plan_id?: number; q?: string }) =>
    request<TestRunSummary[]>(`/runs${toQuery(params || {})}`),
  createRun: (body: {
    plan_id: number
    summary: string
    build_name?: string
    notes?: string
    case_ids?: number[]
    include_unconfirmed?: boolean
  }) => request<{ run: { id: number }; execution_count: number }>('/runs', {
    method: 'POST',
    body: JSON.stringify(body),
  }),
  getRunDetail: (runId: number) => request<RunDetailResponse>(`/runs/${runId}`),
  updateRun: (runId: number, body: { summary?: string; notes?: string; stop_date?: string }) =>
    request(`/runs/${runId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteRun: (runId: number) =>
    request<{ ok: boolean; run_id: number; deleted: unknown }>(`/runs/${runId}`, {
      method: 'DELETE',
    }),

  updateExecution: (
    executionId: number,
    body: { status_id?: number; status_name?: string; comment?: string },
  ) =>
    request(`/executions/${executionId}`, { method: 'PATCH', body: JSON.stringify(body) }),
  getExecutionComments: (executionId: number) =>
    request<ExecutionComment[]>(`/executions/${executionId}/comments`),
  addExecutionComment: (executionId: number, comment: string) =>
    request(`/executions/${executionId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ comment }),
    }),
  uploadExecutionAttachment: (executionId: number, runId: number, file: File) => {
    const fd = new FormData()
    fd.append('file', file)
    return request<{ ok: boolean; filename: string; size: number }>(
      `/executions/${executionId}/attachments?run_id=${runId}`,
      { method: 'POST', body: fd },
    )
  },

  importCases: (body: {
    plan_id: number
    format: 'csv' | 'markdown'
    content: string
    default_status?: string
    default_priority?: string
    default_category?: string
    dry_run: boolean
  }) =>
    request<{
      dry_run: boolean
      count?: number
      preview?: { summary: string; text: string; status: string; priority: string; tags: string[] }[]
      created_count?: number
      created_ids?: number[]
      errors?: { index: number; summary: string; error: string }[]
    }>('/tools/import/cases', { method: 'POST', body: JSON.stringify(body) }),

  listProjects: () => request<ProjectBookmark[]>('/tools/projects'),
  saveProject: (body: ProjectBookmark) =>
    request<ProjectBookmark[]>('/tools/projects', { method: 'POST', body: JSON.stringify(body) }),
  deleteProject: (path: string) =>
    request<ProjectBookmark[]>(`/tools/projects${toQuery({ path })}`, { method: 'DELETE' }),
  runSyncSpecs: (body: {
    project_path: string
    product?: string
    specs_dir?: string
    spec?: string
    dry_run: boolean
    docs_only: boolean
    update_existing: boolean
    prune: boolean
  }) => request<SyncSpecsResponse>('/tools/sync-specs', { method: 'POST', body: JSON.stringify(body) }),
}
