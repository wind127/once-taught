export const kinds = ['prompt', 'experience', 'lesson', 'taste', 'habit', 'workflow', 'example'] as const
export type Kind = (typeof kinds)[number]
export const domainNames = [
  '写作',
  '绘图',
  '编程',
  '数据分析',
  '电子表格',
  '演示文稿',
  '音频',
  '视频',
  '界面设计',
  '项目管理',
  '会议',
  '教学',
  '研究',
  '翻译',
  '汇报',
] as const
export type Applicability = { domains?: string[]; checks?: string[] }
export type Host = 'codex' | 'claude'
export type Status = 'active' | 'candidate' | 'disabled'
export type Observation = Applicability & {
  kind: Kind
  title: string
  rule: string
  tags: string[]
  signal: 'explicit' | 'correction' | 'choice' | 'inferred'
  scope: 'global' | 'project'
  avoid?: string
  before?: string
  after?: string
  evidence?: string
  asset?: string
}
export type Resource = Required<Omit<Observation, 'signal' | keyof Applicability>> &
  Applicability & {
    id: string
    project: string
    status: Status
    source: string
    version: number
    createdAt: string
    updatedAt: string
    confirmations: number
    helpful: number
    unhelpful: number
    domainFeedback?: Record<string, { helpful: number; unhelpful: number }>
    domainCorrections?: Record<string, { corrected: number; unchanged: number }>
    expiresOn?: string
    feedbackEpoch?: number
    assetBefore?: string
  }
export type Match = { resource: Resource; reason: string; domain?: string }
export type Counts = {
  delivered: number
  helpful: number
  unhelpful: number
  corrected: number
  unchanged: number
}
export type Summary = Counts & {
  domains: Array<Counts & { domain: string }>
  review: Array<Counts & { resourceId: string; domain: string; reason: 'negative' | 'correction' | 'mixed' }>
}
export type Impact = { all: Summary; week: Summary; fortnight: Summary }
export type Activity = {
  id: string
  type: 'learn' | 'reuse' | 'edit' | 'feedback' | 'import'
  resourceId: string
  title: string
  source: string
  detail: string
  time: string
  project: string
  digest?: string
  domain?: string
  helpful?: boolean
  corrected?: boolean
  outdated?: boolean
}
