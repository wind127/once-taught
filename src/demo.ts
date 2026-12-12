import { readFileSync } from 'node:fs'
import { Library } from './store.js'
import type { Kind, Resource } from './types.js'

export const studio = '小满工作室'
export function seed(lib: Library) {
  if (!lib.memory) throw Error('Demo requires an isolated database')
  lib.register(studio, 'codex')
  lib.register(studio, 'claude')
  const examples: [Kind, string, string, string[], Partial<Resource>?][] = [
    [
      'workflow',
      '长文发布前的检查顺序',
      '核对「主题」的关键事实，再检查论述顺序，最后逐段朗读，删掉不自然的连接词。',
      ['写作', '长文', '校对'],
      { domains: ['写作'], checks: ['关键事实有可复核的来源。', '删去重复的过渡语后，段落之间仍然衔接。'] },
    ],
    [
      'example',
      '把功能写成使用场景',
      '写产品文案时，用一个真实的动作说明功能带来的变化。',
      ['产品介绍', '写作'],
      {
        domains: ['写作'],
        before: '支持强大的离线模式。',
        after: '列车开进隧道，刚才那份文档依然能改。',
        evidence: '修改后的文案让人看得见功能在什么时候有用。',
      },
    ],
    [
      'taste',
      '插画里的低饱和配色',
      '用雾蓝和浅灰绿画城市插画，主要角色用小面积暖色点亮。',
      ['绘图', '插画', '色彩'],
      { domains: ['绘图'] },
    ],
    [
      'habit',
      '先给结论，再展开细节',
      '工作汇报先交代结果和待决事项，再列依据和细节。',
      ['汇报', '通用'],
      { domains: ['汇报'], before: '本周我们做了很多调研……', after: '建议把试用期延长一周，理由有两点。' },
    ],
    [
      'lesson',
      '缺少数据时不补造数字',
      '写产品介绍时，缺少原始数据就用定性描述，必要时请用户补充来源。',
      ['写作', '产品介绍', '事实核查'],
      { domains: ['写作'], avoid: '虚构百分比、时间、客户名称或引语。' },
    ],
    [
      'prompt',
      '静物摄影提示词模板',
      '拍摄 {{主体}}，{{背景}}，柔和的窗边漫射光，保留材质纹理，使用 50mm 镜头平视拍摄。',
      ['绘图', '静物', '产品摄影'],
      { domains: ['绘图'], evidence: '相同光线下更换主体，系列图的质感依然统一。' },
    ],
    [
      'experience',
      '用具体事件开篇',
      '从已知的时间、人物和动作切入文章，再从事件引出观点。缺少事实时先询问。',
      ['写作', '开头', '产品介绍'],
      {
        domains: ['写作'],
        checks: ['第一段有可核对的具体事件。'],
        before: '在这个飞速发展的时代，效率显得尤为重要。',
        after: '周一早上，店长花了四十分钟，才把两张表里的库存对上。',
        avoid: '空泛的时代背景和杜撰的情节。',
        evidence: '两次改稿都删掉了宏观背景，直接从现场写起。',
      },
    ],
    [
      'taste',
      '产品摄影的光线与留白',
      '产品海报用柔和的自然侧光，保留物体表面的细微质感。主体放在画面左侧三分之一处，右侧留白，方便后续排版。',
      ['产品摄影', '海报', '绘图'],
      {
        domains: ['绘图'],
        checks: ['主体材质在自然侧光下清晰可见。', '标题区域没有道具遮挡。'],
        avoid: '避免强烈的正面直射光、过多道具和拥挤的满版构图。',
        before: '主体居中，道具填满画面，阴影过重。',
        after: '左侧自然光，右侧留出足够的标题空间。',
        asset: 'demo:after',
        assetBefore: 'demo:before',
        evidence: '“喜欢第二张的光线和右边的留白，之后做产品海报都按这个方向来。”',
      },
    ],
  ]
  // The downloadable examples and the interactive demo share the same source.
  const sample = JSON.parse(readFileSync(new URL('../examples/multitask.json', import.meta.url), 'utf8'))
  for (const { kind, title, rule, tags, ...extra } of sample.resources) {
    examples.splice(-1, 0, [kind, title, rule, tags, extra])
  }
  for (const [i, [kind, title, rule, tags, extra]] of examples.entries()) {
    const r = lib.save(
      { kind, title, rule, tags, scope: i === 1 ? 'project' : 'global', ...extra },
      studio,
      undefined,
      i === 2 ? 'candidate' : 'active',
    )
    const host = i % 2 ? 'codex' : 'claude'
    lib.log('learn', r, host, i === 2 ? '单次选择 · 待确认' : '从用户反馈中提炼 · 已生效')
    if (i > 2) {
      const deliveredTo = i % 2 ? 'claude' : 'codex'
      const record = (domain: string | undefined, helpful?: boolean, corrected?: boolean) => {
        const event = lib.log(
          'reuse',
          r,
          deliveredTo,
          '匹配场景 · ' + (domain || tags.slice(0, 2).join('、')),
          studio,
          domain,
        )
        if (helpful !== undefined) lib.vote(r.id, helpful, deliveredTo, event, studio)
        if (corrected !== undefined) lib.correction(event, corrected)
      }
      const domain = r.domains?.[0]
      if (domain === '会议') {
        for (let j = 0; j < 3; j++) record('会议', true, false)
        for (let j = 0; j < 2; j++) record('项目管理', false, true)
      } else if (domain === '汇报') {
        record(domain, false)
        record(domain, false, true)
      } else if (domain === '展览策划') {
        record(domain, true, true)
        record(domain, undefined, true)
      } else record(domain, i === 4 ? undefined : true, i % 3 ? false : undefined)
    }
  }
}
