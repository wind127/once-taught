export const kinds = ['prompt', 'experience', 'lesson', 'taste', 'habit', 'workflow', 'example'] as const
export type Kind = (typeof kinds)[number]
export type Host = 'codex' | 'claude'
export type Status = 'active' | 'candidate' | 'disabled'
export type Observation = {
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
export type Resource = Required<Omit<Observation, 'signal'>> & {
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
  assetBefore?: string
}
export type Match = { resource: Resource; reason: string }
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
}
