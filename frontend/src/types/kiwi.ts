export interface HealthInfo {
  status: string
  kiwi_url: string
  username: string
  user: { id: number; username: string; email?: string } | null
  loaded_env_files: string[]
  sync_script_exists: boolean
  sync_script_path: string
}

export interface CaseStatus {
  id: number
  name: string
  is_confirmed: boolean
}

export interface ExecutionStatus {
  id: number
  name: string
  weight: number
  icon?: string
  color?: string
}

export interface Priority {
  id: number
  value: string
  is_active: boolean
}

export interface PlanType {
  id: number
  name: string
}

export interface Category {
  id: number
  name: string
  product: number
  description?: string
}

export interface KiwiUser {
  id: number
  username: string
  email?: string
}

export interface MetaData {
  case_statuses: CaseStatus[]
  execution_statuses: ExecutionStatus[]
  priorities: Priority[]
  plan_types: PlanType[]
  categories: Category[]
  classifications: { id: number; name: string }[]
  users: KiwiUser[]
}

export interface ExecutionStats {
  total: number
  PASSED: number
  FAILED: number
  BLOCKED: number
  WAIVED: number
  IDLE: number
  OTHER: number
}

export interface DashboardProductCard {
  id: number
  name: string
  description: string
  plan_count: number
  active_plan_count: number
  case_count: number
  proposed_count: number
  confirmed_count: number
  run_count: number
  latest_run: {
    id: number
    summary: string
    plan_id: number
    plan_name: string
    start_date: string | null
    stop_date: string | null
    stats: ExecutionStats
  } | null
}

export interface RecentRunItem {
  id: number
  summary: string
  plan_id: number
  plan_name: string
  product_id: number | null
  product_name: string
  start_date: string | null
  stop_date: string | null
  stats: ExecutionStats
}

export interface DashboardResponse {
  totals: {
    products: number
    plans: number
    cases: number
    proposed_cases: number
    confirmed_cases: number
    runs: number
  }
  products: DashboardProductCard[]
  recent_runs: RecentRunItem[]
}

export interface Product {
  id: number
  name: string
  description: string
  classification: number
  versions: { id: number; value: string; product: number }[]
  categories: Category[]
}

export interface ProductCaseSummary {
  product_id: number | null
  total_cases: number
  case_statuses: Record<string, number>
  plan_count: number
  run_count: number
  latest_run: {
    id: number
    summary: string
    plan_id: number
    plan_name: string
    start_date: string | null
    stop_date: string | null
    stats: ExecutionStats
  } | null
}

export interface TestPlan {
  id: number
  name: string
  text: string
  product: number
  product_name: string
  product_version: number
  type: number
  type_name: string
  is_active: boolean
  create_date?: string
  case_count?: number
  case_statuses?: Record<string, number>
  latest_run?: {
    id: number
    summary: string
    stats: ExecutionStats
  } | null
}

export interface TestCase {
  id: number
  summary: string
  text: string
  case_status: number
  case_status_name: string
  case_status_is_confirmed: boolean
  priority: number
  priority_value: string
  category: number
  category_name: string
  is_automated: boolean
  author?: number
  author_username: string
  create_date?: string
  tags: string[]
}

export interface TestRunSummary {
  id: number
  summary: string
  notes?: string
  plan: number
  plan_name: string
  product_id: number | null
  product_name: string
  build: number
  build_name: string
  manager: number
  manager_username: string
  start_date: string | null
  stop_date: string | null
  stats: ExecutionStats
}

export interface TestExecution {
  id: number
  run: number
  case: number
  status: number
  status_name: string
  status_color: string
  status_weight: number
  case_summary: string
  case_text: string
  priority_value: string
  category_name: string
  is_automated: boolean
  tags: string[]
  tested_by: number | null
  tested_by_username: string
  close_date: string | null
  sortkey: number
}

export interface RunDetailResponse {
  run: TestRunSummary
  stats: ExecutionStats
  executions: TestExecution[]
}

export interface ExecutionComment {
  id?: number
  comment: string
  user_name?: string
  submit_date?: string
}

export interface ProjectBookmark {
  name: string
  path: string
  product: string
  specs_dir: string
}

export interface SyncSpecsResponse {
  ok: boolean
  returncode: number
  command: string
  cwd: string
  stdout: string
  stderr: string
}
