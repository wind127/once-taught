import { domainNames } from './types.js'

type Domain = (typeof domainNames)[number]

// Match the requested artifact first. Cues such as a language or tool are
// useful when no deliverable is named, but are often just the subject.
type Vocabulary = { artifact: RegExp; cue: RegExp }
const vocabulary: Record<Domain, Vocabulary> = {
  写作: {
    artifact:
      /写作|文章|文案|稿件|稿子|文稿|短文|博文|博客|推文|随笔|段落|产品介绍|产品简介|小说|诗歌|邮件|演讲稿|新闻稿|散文|书评|推荐语|\b(?:writing|copywriting|prose|paragraphs?|articles?|stories|story|essays?|novels?|poems?|poetry|blogs?|blog posts?|emails?|newsletters?|cover letters?|product (?:copy|descriptions?|introductions?))\b/i,
    cue: /写[一个篇诗]|段文字|描写|改稿|叙述|撰写|起草|润色|开头|开场|叙事|文风|措辞|套话|短句|长句|写.{0,16}(?:介绍|卖点|简介|故事)|\b(?:write|rewrite|openings?|introduction|sentences?|draft)\b/i,
  },
  绘图: {
    artifact:
      /绘图|作图|画图|生图|插画|插图|绘本|图像|图片|配图|海报|封面|摄影|照片|产品照|人像|肖像|素描|水彩画|线稿|\b(?:drawings?|paintings?|posters?|photos?|images?|pictures?|illustrations?|photograph\w*|product shots?|portraits?|watercolou?rs?|logos?|(?:book|album|magazine|podcast) covers?|cover art|book jackets?|(?:sketch|illustrate|draw|design|paint|render) (?:[\w-]+ ){0,4}covers?(?! (?:letter|note|story|song|version)))\b/i,
    cue: /画[一个幅]|绘制|拍摄|留白|构图|饱和|光线|侧光|自然光|柔光|打光|布光|色调|配色|视觉|\b(?:draw|paint|composition|lighting|natural light|saturation|palette|negative space|whitespace)\b/i,
  },
  编程: {
    artifact:
      /代码|编程|编写脚本|正则表达式|小程序|单元测试|重构|集成测试|调试|修复.{0,10}(?:错误|报错|漏洞|缺陷)|\b(?:code|coding|programming|refactor\w*|unit tests?|debug\w*|bugs?|pull requests?|regex|endpoints?|command.line tools?)\b/i,
    cue: /函数|接口|程序|构建|脚本|开发|报错|算法|软件工程|数据库|依赖包|\b(?:api|functions?|scripts?|python|typescript|javascript|react|sql|java|rust|golang|node\.js|bash|powershell|git|cli|programs?)\b/i,
  },
  数据分析: {
    artifact:
      /数据(?:分析|清洗|处理|可视化|探索|建模)|分析.{0,24}(?:数据|趋势|指标|转化|销量|留存|销售|分布|相关性)|统计分析|回归分析|假设检验|显著性|可视化|散点图|折线图|柱状图|直方图|热力图|\b(?:data (?:analysis|analytics|cleaning|visuali[sz]ation)|analy[sz](?:e|ing) .{0,32}(?:data|sales|trend|metric)|regression|correlation|scatter ?plots?|histograms?|line charts?|bar charts?|a\/b test\w*)\b/i,
    cue: /数据集|样本量|异常值|离群值|缺失值|空值|均值|中位数|置信区间|转化率|留存率|点击率|漏斗分析|分母口径|趋势|统计|图表|可视化|\b(?:datasets?|outliers?|missing values?|statistics?|analytics|dataframes?|charts?|metrics?|percentiles?|confidence intervals?|(?:retention|conversion|click[- ]through|bounce) rates?|cohort analysis)\b/i,
  },
  电子表格: {
    artifact:
      /电子表格|工作簿|工作表|单元格|数据透视表|条件格式|表格公式|冻结[首标]行|\b(?:spreadsheets?|workbooks?|worksheets?|pivot tables?|formulas?|vlookup|xlookup|sumifs?|google sheets|xlsx)\b/i,
    cue: /表格|透视表|列宽|行高|下拉列表|表头|公式|\b(?:excel|csv)\b/i,
  },
  演示文稿: {
    artifact:
      /(?:幻灯片|演示(?:文稿|稿|文档)|路演稿|\bpptx?\b)(?:\s*的?\s*(?:文案|讲稿|稿子|文字|脚本|内容))?|\b(?:powerpoint|presentations?|slides?|slideshows?|(?:slide|pitch) decks?|keynote)\b/i,
    cue: /路演|逐页|每页|演讲者备注|演示大纲|演示材料|\b(?:decks?|speaker notes?)\b/i,
  },
  音频: {
    artifact:
      /音频|播客|配音|录音|配乐|音轨|音效|混音|音乐|乐曲|有声书|歌词|作曲|\b(?:audio|podcasts?|voice[- ]?overs?|voice tracks?|music|songs?|soundtracks?|recordings?|sound effects?|audiobooks?|lyrics|tts)\b/i,
    cue: /降噪|音量|语音|人声|响度|音质|音色|口播|旁白|伴奏|声道|采样率|\b(?:vocals?|loudness|noise (?:reduction|floor|removal)|de-?nois(?:e|ed|ing)|sound quality|room tone|voice clarity|narration|mixing|mastering|mono|stereo)\b/i,
  },
  视频: {
    artifact:
      /视频|短片|分镜|影片|电影|动画|剪映|预告片|运镜|录像|录影|花絮片|短剧|长镜头|\b(?:videos?|storyboards?|films?|animations?|reels?|footage|trailers?|vlogs?|montage)\b/i,
    cue: /剪辑|片头|片尾|转场|字幕|镜头(?:的)?(?:运动|切换|语言|转场|顺序|调度|衔接|节奏|时长|剪接)|慢动作|快切|帧率|画幅|剪切|片段时长|\b(?:subtitles?|frame rate|fps|timecodes?|camera movement)\b/i,
  },
  界面设计: {
    artifact:
      /界面|网页|网站|落地页|登录页|注册页|交互(?:设计|稿)|线框图|原型图|设计系统|设计稿|组件库|页面设计|导航栏|首页|登录表单|结账页|应用原型|前端设计|\b(?:ui|ux|interfaces?|wireframes?|mock-?ups?|prototypes?|websites?|web ?pages?|landing pages?|design systems?|(?:app|login|checkout|settings|onboarding) screens?|figma)\b/i,
    cue: /页面|按钮|布局|表单|组件|移动端|响应式|原型|交互|导航|弹窗|仪表盘|\b(?:app|dashboard|navigation|layouts?|buttons?|frontend|components?|responsive|usability)\b/i,
  },
  项目管理: {
    artifact:
      /项目(?:管理|计划|规划|排期|进度|拆解)|排期|里程碑|路线图|任务(?:拆解|分工|分解|管理|清单|优先级)|甘特图|迭代计划|冲刺计划|工作分解|风险清单|\b(?:project (?:management|plans?|schedules?|timelines?)|roadmaps?|milestones?|sprints?|backlogs?|kanban|gantt charts?|work breakdown|task lists?)\b/i,
    cue: /负责人|分工|优先级|交付日期|工期|依赖关系|验收标准|进度计划|看板|\b(?:dependencies|prioriti[sz]\w*|deadlines?|deliverables?|task breakdown|acceptance criteria)\b/i,
  },
  会议: {
    artifact:
      /会议纪要|会议记录|会议议程|开会|议程|会前|会后|例会|晨会|站会|评审会|研讨会|协调会|讨论会|碰头会|启动会|沟通会|汇报会|复盘会|讨论纪要|会谈纪要|\b(?:meeting (?:minutes|notes?|agendas?)|agendas?|standups?|action items?|meeting recaps?)\b/i,
    cue: /会议|纪要|行动项|参会者|参会人|待办事项|决议|议题|待议事项|待决事项|与会者|\b(?:meetings?|attendees|follow[- ]up actions?|pending decisions?|resolutions? from the meeting)\b/i,
  },
  教学: {
    artifact:
      /教学|教案|课程|(?:一节|一堂|一门|这堂|这节|两节|几节).{0,24}课|公开课|示范课|学案|课堂|课件|教材|练习题|试卷|测验|考题|出题|备课|讲义|培训计划|辅导|课程大纲|\b(?:teach\w*|lessons?|quizzes|quiz|courses?|syllabus|exercises?|worksheets? for students|curriculum|tutoring|homework|exam questions?)\b/i,
    cue: /学生|初学者|小白|讲解|课堂练习|课后练习|知识点|作业|培训|学习目标|讲给|\b(?:students?|beginners?|learners?|tutorials?|explain .{0,24} to)\b/i,
  },
  研究: {
    artifact:
      /研究|论文|文献|学术|综述|实验设计|调研|同行评审|引文|参考资料|\b(?:research|papers?|literature|studies|citations?|bibliograph\w*|scholarly|peer review|experiments?)\b/i,
    cue: /引用|来源|检索|证据|期刊|假设|\b(?:references?|sources?|evidence|hypotheses|journals?)\b/i,
  },
  翻译: {
    artifact:
      /翻译|译文|中译|英译|口译|漏译|错译|误译|校译|译稿|译成|翻成|翻为|译为|译作|笔译|本地化|\b(?:(?:mis)?translat\w*|untranslated|locali[sz](?:e|ation|ing))\b/i,
    cue: /双语|直译|意译|原文|术语表|信达雅|\b(?:bilingual|glossary|source language|target language)\b/i,
  },
  汇报: {
    artifact:
      /汇报|周报|日报|月报|年报|季报|述职|总结报告|工作总结|进度报告|项目报告|复盘|\b(?:reports?|status updates?|executive summar(?:y|ies)|retrospectives?)\b/i,
    cue: /报告|交付|总结|摘要|进展|\b(?:summary|summaries|summari[sz]e|briefing|updates?)\b/i,
  },
}
const generic =
  /通用|回答|回复|答复|沟通|先给结论|简体中文|繁体中文|用中文|用英文|\b(?:answers?|respond|responses?|reply|replies|always be|chinese|english)\b/i
const excluded =
  /(?:不(?:做|用|需要|要|是)|无需|别|去掉|排除|取消|而非|\b(?:instead of|without|not|no|except)\b)\s*(?:写|生成|做|制作|用|创建|make|create|an?|the)?\s*$/i

const normalize = (s: string) => s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')
const builtins = new Set<string>([...domainNames, '通用'])
const outputs = domainNames.map((name) => ({
  name,
  pattern: new RegExp(vocabulary[name].artifact.source, 'gi'),
}))
// Generic verbs such as “write” and “draw” should not outweigh a named tool
// or an explicit subject when no artifact matched.
const cueOrder = [...domainNames].sort(
  (a, b) => Number(a === '写作' || a === '绘图') - Number(b === '写作' || b === '绘图'),
)

function artifact(text: string) {
  // In a compound noun the requested form typically comes last in Chinese.
  // In English, take the head phrase before the topic or purpose.
  let selected: Domain | undefined
  let best = -1
  const chinese = /\p{Script=Han}/u.test(text)
  for (const { name, pattern } of outputs) {
    for (const hit of text.matchAll(pattern)) {
      if (excluded.test(text.slice(0, hit.index))) continue
      // Prefer the fuller name when one artifact ends within another.
      const edge = chinese ? hit.index + hit[0].length : text.length - hit.index
      const score = edge * 100 + hit[0].length
      if (score > best) {
        best = score
        selected = name
      }
    }
  }
  return selected
}

// Ambiguous nouns need an accompanying action or signal. Only use these
// combinations when the requested artifact itself was not identified.
const contextPairs: [Domain, RegExp, RegExp][] = [
  [
    '项目管理',
    /项目|迭代|版本|工程|任务/,
    /排(?:个|一下|一排)?期|安排进度|安排.{0,6}工期|执行计划|实施方案|实施计划|进度安排/,
  ],
  ['教学', /学生|新生|学员|初学者|小朋友|小课|短课|微课|孩子/, /讲解|讲清|解释|讲一讲|演示|辅导|备课|讲授/],
  [
    '数据分析',
    /[\p{Script=Han}]{1,6}率|占比|比例|样本|件数|均价|销量|人数/u,
    /对比|分析|比较|计算|估算|趋势|变化|增幅|差异|分布/,
  ],
  [
    '电子表格',
    /\b(?:sheets?|cells?)\b/i,
    /\b(?:rows?|columns?|totals?|formula|format|values?|numbers?|range|sum|table|budget)\b/i,
  ],
  [
    '数据分析',
    /问卷|数据|调查|日均|客流|满意度|访问量/,
    /差多少|比较|差异|变化|差别|如何|统计|算进|剔除|占比|趋势|分析/,
  ],
  [
    '数据分析',
    /日志|埋点|事件流|分母|分子分母|样本|\b(?:logs?|events?|cohorts?|denominators?)\b/i,
    /聚合|分组|聚类|清洗|去重|按.{1,8}统计|分析|均值|核对|计算|占比|口径|趋势|比率|漏斗|分布|\b(?:aggregate|analy[sz]e|group by|trends?|ratios?|percentages?|compare|calculate|distributions?|deduplicate|sample size|metrics?)\b/i,
  ],
  ['视频', /花絮|镜头/, /剪|拼接|成片|素材|拍摄|转场|排序|片段|时长|运镜|串联|画面|录制|整理/],
  [
    '音频',
    /\b(?:hiss|hum|noise|echo|clipping|pops?|clicks?)\b/i,
    /\b(?:reduce|remove|suppress|filter|clean|eliminate|microphone|speech|dialogue)\b/i,
  ],
  [
    '界面设计',
    /\bmock up\b/i,
    /\b(?:screens?|flows?|dashboards?|forms?|apps?|pages?|menus?|dialogs?|navigation)\b/i,
  ],
]

function contextual(text: string) {
  return contextPairs.find(([, subject, signal]) => subject.test(text) && signal.test(text))?.[0]
}

function classify(input: string): string | undefined {
  const text = input.trim()
  if (!text) return
  // Condition clauses name the scope. Content after them often describes
  // a checklist, not another task.
  const head = text.split(
    /(?:时|的时候)(?=[,:\s]|请|要|都|应|先|默认|避免|不要|优先|注意|必须)|[,;](?:不要|不必|避免|别|先(?!给|为|写|做|制作|生成|设计|准备)|请|要|用|保留|尽量)/,
    1,
  )[0]
  const target = head
    .split(
      /(?:整理|剪|改|转|写|做|生成|输出|汇总)(?:成|为)|(?:最终|最后)(?:交付|产出|输出|提交)|\b(?:into|as a|as an|finally deliver|final output:)\s+/i,
    )
    .at(-1)!
  const focused = target
    .split(
      /\b(?:about|explaining|for|that|which|to (?:create|generate|build|summari[sz]e|make|write))\b|用来|用于|以便|,/,
      1,
    )[0]
    .trim()
  if (/(?:口播|旁白|配音)(?:稿|文案|台词|脚本)\s*$/.test(focused)) return '音频'
  if (/(?:一节|一段|一堂|小|微|短)课(?:的)?讲解/.test(focused)) return '教学'
  if (
    /(?:翻译|译成|翻成|翻为|译为|中译|英译|本地化)|\b(?:translate|locali[sz]e)\b/i.test(head) &&
    !/(?:翻译|译文).{0,10}的(?:文章|教程|课程|视频)/.test(head) &&
    !/(?:不要|无需|别|不用|not |without )翻译/.test(head)
  )
    return '翻译'
  if (
    /(?:编写|写|开发|重构|生成|实现).{0,18}(?:代码|函数|脚本|程序)|\b(?:write|implement|build|debug|develop|refactor|generate) .{0,24}(?:scripts?|code|functions?|programs?|api|tool)\b/i.test(
      focused,
    ) &&
    !/关于|(?:视频|短片|播客|配音|分镜|音频).{0,4}脚本|(?:video|podcast|audio|voiceover) script/i.test(
      focused,
    )
  )
    return '编程'
  if (/(?:视频|短片|分镜)(?:拍摄)?脚本|\b(?:video|film) scripts?\b/i.test(focused)) return '视频'
  if (/(?:播客|音频|配音)脚本|\b(?:audio|voiceover|podcast) scripts?\b/i.test(focused)) return '音频'
  if (
    /(?:用|使用|in)\s*(?:python|javascript|typescript|sql)\b.*(?:写[一段个]|开发|实现)/i.test(focused) &&
    !/文章|文案/.test(focused)
  )
    return '编程'
  if (/(?:汇报|述职)/.test(head) && /^(?:.{0,12})?(?:讲稿|稿子|发言稿)$/.test(target)) return '汇报'
  const name =
    artifact(focused) ??
    contextual(focused) ??
    (focused !== head ? (artifact(head) ?? contextual(head)) : undefined)
  if (name) return name
  for (const domain of cueOrder) {
    const cue = vocabulary[domain].cue.exec(head)
    if (cue && !excluded.test(head.slice(0, cue.index))) return domain
  }
  if (generic.test(head)) return '通用'
}

// A conjunction can join either outputs or source materials. Separate
// independent actions first, then accept a noun list only when each element
// can name an artifact. Never split a list of topics inside a single brief.
const actions =
  /(?:[。!?;]|\.(?:\s|$)|然后|并且|同时|(?:并|,?\s*再|,?\s*另外|,?\s*还要|顺便)(?=制作|做|写|画|生成|设计|分析|整理|给|提供|输出|翻译|准备|创建|提交|交付|剪|编|绘|做)|(?:,\s*|\b(?:and|then|plus)\s+)(?:then |also )?(?=make|write|create|build|draft|design|prepare|draw|produce|generate|analy[sz]e|compile|translate|edit|deliver|provide|record|summari[sz]e))\s*/i
const separator =
  /(?:、|,\s*(?:and\s+)?|以及|(?<!温|柔|饱|平|缓|调)(?:和|与)|(?<!\+)\+(?!\+)|\s+(?:and|plus|&)\s+)/i
const onlySource =
  /^(?:请|帮我|请帮我)?(?:根据|结合|参考|基于|利用|依据|围绕|面向|针对|为|由)|^(?:based on|using|from|given|for|with)\b/i
const excludedOutput =
  /^(?:不用|不要|不必|别|无需|不要再|跳过|不做|不需要|排除|而非|不是|(?:no|not|skip|exclude|without|do not|don['’]t|instead of)\b)/i

function deliverables(clause: string) {
  let request = clause
  const lead = request.split(
    /,\s*(?=请|帮|设计|制作|生成|写|画|创建|做|编|准备|交付|整理|输出|提供|翻译|create|write|draft|prepare|design|make|turn|produce|deliver|generate)/i,
  )
  if (onlySource.test(request)) {
    const action = request.search(
      /(?:交付|制作|编写|撰写|生成|设计|提供|写|做|绘制)(?:一[篇段个份张套]|两[篇段个份张套]|活动|产品)/,
    )
    if (action > 0) request = request.slice(action)
    else if (lead.length > 1) request = lead.slice(1).join(', ')
  }
  const main = request

  // Conversion names inputs before the pivot. Translation itself is an output.
  if (!/(?:翻译|译为|译成)|\btranslate\b/i.test(request)) {
    const pivot =
      /(?:整理|剪|改|转|写|做|生成|输出|汇总)(?:成|为)|(?:最终|最后)(?:交付|产出|输出|提交)|\b(?:into|finally deliver|final output:)\s+/i
    if (pivot.test(request)) {
      const target = request.split(pivot).at(-1)!.trim()
      if (artifact(target)) request = target
    }
  }
  if (
    /^(?:(?:不用|不必|不要|别|无需)(?:生成|制作|交付|准备|设计)|(?:do not|don['’]t) (?:create|make|produce|write|design|prepare)\b)/i.test(
      request,
    ) &&
    !request.includes(',')
  )
    return []
  if (
    onlySource.test(request) ||
    /关于|有关|用来|用于|以便|(?:和|与|、).{0,30}的(?:文章|文案|报告|课程|视频|海报|介绍|幻灯片)/.test(
      request,
    )
  )
    return [request]
  const head = request.split(
    /\s+(?:about|based on|using|with|for|explaining|on the topic of|from|that|which)\s+/i,
    1,
  )[0]
  const pieces = head
    .split(separator, 8)
    .map((s) => s.trim())
    .filter(Boolean)
  if (pieces.length < 2) return [main]
  const accepted = pieces.filter((s) => !excludedOutput.test(s))
  // An explanation following a request usually describes its subject.
  // "Compare the studies, explain the music effect" asks for one analysis.
  if (accepted.slice(1).some((s) => /^(?:请)?(?:解释|说明|阐明|探讨|讨论|explain\b|discuss\b)/i.test(s)))
    return [clause]
  if (
    !accepted.length ||
    accepted.some(
      (s) =>
        !artifact(s) && !/^(?:一[份段张篇套个]|an? |the )|\b(?:excel|csv)\b|表格|周会纪要|总结报告/i.test(s),
    )
  )
    return [clause]
  const requested =
    /(?:做|写|制作|准备|起草|整理|输出|提供|给出|交付|列出|画|设计|生成|完成|分别|需要|分析|创建|绘制|剪辑|同时|一[份段张篇套个])|\b(?:a|an|create|make|produce|design|prepare|draft|write|generate|deliver|give|need|want|build|both|list)\b/i
  if (!requested.test(head) && !pieces.every((s) => s.length <= 12 && !!artifact(s))) return [clause]
  const distinct = new Set(accepted.map(classify).filter(Boolean))
  return distinct.size > 1 || accepted.length !== pieces.length ? accepted : [clause]
}

/** Clause text is ephemeral: only canonical domain labels leave retrieval. */
export function taskParts(text: string): { domain: string; text: string }[] {
  const chunks = normalize(text.slice(0, 4000)).split(actions, 12)
  const parts = new Map<string, string>()
  let current: string | undefined
  for (const chunk of chunks) {
    const clause = chunk.replace(/^,|,$/g, '').trim()
    if (!clause) continue
    // A sentence boundary alone is not a new request. Topic, source and
    // example sentences often contain several unrelated artifact names.
    if (
      /^(?:素材|材料|背景|题材|案例|附录|参考资料|原文|样例|主题|数据来源|输入)(?:是|为|来自|包括|包含|[:\s])|^(?:source|materials?|background|context|examples?|topic)[:\s]/i.test(
        clause,
      )
    )
      continue
    if (
      current &&
      current !== '通用' &&
      !/^(?:(?:请|再|另|还|需要|帮我|顺便|也|先|最后|接着|另外|然后|第二份|第三份|第二项|第三项|单独|分别|同时|并|[,:\s])*(?:给|为|写|做|绘|画|撰写|输出|交付|设计|生成|整理|制作|提供|创建|开发|编|剪|录制|起草|分析|准备|安排|提交|翻译|列出|规划|一[份段张篇套个])|(?:please |also |then )*(?:make|write|create|build|draft|design|prepare|draw|produce|generate|analy[sz]e|compile|translate|edit|deliver|provide|record|summari[sz]e|an? |the )\b)/i.test(
        clause,
      )
    ) {
      if (/^(?:不要|避免|不用|禁止|必须|保持|不要用|全部|都要|do not|avoid|without|keep)/i.test(clause))
        parts.set(current, parts.get(current) + ' ' + clause)
      continue
    }
    for (const part of deliverables(clause)) {
      const domain = classify(part)
      if (domain) current = domain
      if (current) parts.set(current, ((parts.get(current) ?? '') + ' ' + part).trim())
    }
  }
  if (parts.size > 1) parts.delete('通用')
  return Array.from(parts, ([domain, text]) => ({ domain, text }))
}

export function tasks(text: string): string[] {
  return taskParts(text).map((part) => part.domain)
}

function containsPhrase(query: string, label: string) {
  // Literal comparison: a custom alias may include punctuation such as C++.
  const latin = /[\p{Script=Latin}\p{N}_]/u
  for (let i = query.indexOf(label); i !== -1; i = query.indexOf(label, i + 1)) {
    const end = i + label.length
    if (latin.test(label[0]) && i > 0 && latin.test(query[i - 1])) continue
    if (latin.test(label.at(-1)!) && end < query.length && latin.test(query[end])) continue
    if (!excluded.test(query.slice(0, i))) return true
  }
  return false
}

/** Declared domains are alternatives. Never use a generic word overlap to
 * bypass an explicit list. Pass precomputed labels in large candidate loops. */
export function applies(query: string, domains: string[], detected = tasks(query)): string[] {
  const clean = normalize(query)
  return domains.filter((original) => {
    const label = normalize(original)
    if (!label) return false
    return builtins.has(label) ? detected.includes(label) : containsPhrase(clean, label)
  })
}
