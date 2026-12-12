"""Generate the fixed bilingual corpus without network calls or third-party modules."""
from collections import Counter
import hashlib
import json
from pathlib import Path
import re

DOMAINS = (
    "写作", "绘图", "编程", "数据分析", "电子表格",
    "演示文稿", "音频", "视频", "界面设计", "项目管理",
    "会议", "教学", "研究", "翻译", "汇报",
)


def pairs(block, count):
    rows = [tuple(p.strip() for p in line.split("|"))
            for line in block.strip().splitlines() if line.strip()]
    assert len(rows) == count
    assert all(len(r) == 2 and all(r) for r in rows)
    return rows


def catalogue(block):
    # Fourteen independent requests, six clauses for pairs, four output
    # instructions with a slot for material the user already possesses.
    rows = pairs(block, 24)
    assert all("@" not in s for r in rows[:20] for s in r)
    assert all(s.count("@") == 1 for r in rows[20:] for s in r)
    return rows[:14], rows[14:20], rows[20:]


TASKS = {
    "写作": catalogue("""
替校刊写篇讲旧书店的小散文，开头从门铃声写起 | Write a reflective essay about your last day in a rented flat
这封道歉信读起来像在找借口，帮我重写一版 | Rewrite this apology so it takes responsibility for the delay
我想给刚退休的师傅寄一张明信片，帮我拟几句 | Draft a thank-you note for the neighbor who watered my plants
把这篇游记末尾两段润色一下，保留我吐槽天气的地方 | Line-edit the last two paragraphs of my travel blog without changing the jokes
给新开的面包店写一小段品牌故事 | Write an origin story for a family bakery
把这些零散回忆串成一篇第一人称随笔 | Turn my memories of the ferry into a first-person vignette
这段人物对白太僵，改得像两个老朋友在聊天 | Make the dialogue in this story sound like two old friends catching up
给社区募书活动起草一则招募文案 | Draft a call for volunteers for the neighborhood book drive
就深夜便利店这个场景写一篇微型小说 | Write a piece of flash fiction set in an empty laundromat
帮我写一封婉拒续租的邮件，语气别太硬 | Compose a tactful email declining a dinner invitation
这篇专栏缺一个收尾，帮我补上最后一段 | Give this opinion column a closing paragraph that echoes the opening
润色下这则领养启事，让人一眼就知道小狗的性格 | Polish this adoption notice to bring out the cat's personality
给短篇集写一页自序，不要剧透结局 | Draft a preface for my story collection without giving away the endings
帮我把这段产品介绍写得像店员当面说的话 | Rework this description of a raincoat in the voice of a shopkeeper

给旧物市集写一则开场白 | Draft a welcome message for a street fair
把退货邮件改得更客气 | Soften the wording of the returns email
写一段花店的店主自述 | Write a florist's personal introduction
为我的自传补一段童年回忆 | Add a childhood scene to my memoir
起草一封催交房租的信 | Draft a rent reminder letter
替这篇影评重写开头 | Rewrite the opening of this film review

素材只有@，成稿要一篇给普通读者看的特稿 | Use @ as background for a feature story for general readers
参照@写一封给参与者的公开信 | Write an open letter to the participants based on @
我给你@，帮我据此撰写一篇公众号文章 | Turn @ into a piece for our company blog
@供参考，只交一段面向社区的宣传短文 | Working from @, deliver just a paragraph of community newsletter copy
"""),
    "电子表格": catalogue("""
做个 Excel 排班表，周末的格子自动变色 | Build an Excel shift roster that highlights weekends
在工作表里写个公式，把姓名和工号拼在一起 | Give me a spreadsheet formula to join names and staff IDs
这个 VLOOKUP 公式一直报错，帮忙改一下 | Fix this broken VLOOKUP in my workbook
给库存工作簿加个供应商下拉菜单 | Add a supplier dropdown to the stock workbook
帮我把收据做成一个能筛选的 xlsx 文件 | Put these receipts in a filterable xlsx file
做张能打印在一页纸上的值班登记表，用 Excel | Make a printable one-page sign-in sheet in Excel
把这个工作表的首行冻结，金额列改成货币格式 | Freeze the first row and format amounts as currency in this sheet
在 Google Sheets 里设置重复发票号的条件格式 | Set up conditional formatting for duplicate invoice numbers in Google Sheets
做个每月单独一个标签页的家庭账本 | Create a household budget workbook with a tab for each month
用动态数组公式从 A 列取不重复的名单 | Return distinct names from column A with a dynamic array formula
给 Excel 的日期列加上只允许本月的输入限制 | Restrict date entries in this Excel column to the current month
把这几份工作簿合并，原有公式都保留 | Merge these workbooks while keeping the cell formulas intact
为报销单做个带自动合计的表格模板，交付 xlsx | Build an xlsx expense form with totals that update automatically
我的透视表刷新后格式就乱了，帮我修复 | Fix the pivot table formatting that breaks after a refresh

建一份 Excel 借阅台账 | Set up an Excel lending register
给工作表的逾期单元格标红 | Highlight overdue cells in the sheet
给工作簿加一张目录页 | Add an index tab to the workbook
修好这个 SUMIFS 公式 | Repair this SUMIFS formula
把名单整理成 xlsx 通讯录 | Turn the names into an xlsx directory
给表格的状态列做下拉选项 | Add a dropdown to the spreadsheet's status column

把@里出现的条目逐行录入一个 Excel 工作簿 | Create an Excel workbook with a row for each item in @
用@提到的字段做一个能反复填写的电子表格模板 | Make a reusable spreadsheet template for the fields in @
依照@整理出带筛选功能的 xlsx 清单 | Build a filterable xlsx checklist from @
我提供@，交付物是一份按类别分工作表的工作簿 | Organize the contents of @ into a workbook with one sheet per category
"""),
    "演示文稿": catalogue("""
给开放日做一套介绍校园的幻灯片 | Make a slide deck introducing the campus for open day
这份 PPT 太挤，帮我重新排一排每页的内容 | Rearrange the contents of this overcrowded PowerPoint deck
帮我设计路演用的封面页和结束页 | Design the opening and closing slides for our pitch deck
做三页对比新旧产品的演示文稿 | Create three presentation slides comparing the two product generations
给现有幻灯片逐页加上演讲者备注 | Add speaker notes to every slide in this presentation
把这套投影片统一成宽屏版式 | Convert this deck to a consistent widescreen layout
替我做一套画廊开幕时循环播放的 PPT | Build a looping PowerPoint for the gallery opening
给这份演示文稿做个可复用的母版 | Create a reusable master for this slide deck
把发布会主讲人的 PPT 重排一下，先展示使用场景 | Reorder the keynote slides to open with a use case
展台要一页能投屏的产品参数幻灯片 | Make a product specs slide for the booth display
策划一套十分钟分享用的逐页幻灯片大纲 | Outline a ten-minute talk slide by slide
在这套 PPT 里插入章节过渡页 | Add section divider slides to this PowerPoint
把这一页幻灯片拆成两页，第二页放例子 | Split this slide in two and move the example to the second slide
给下周的招商活动做份可以直接放映的演示稿 | Prepare a presentation deck for next week's sponsor event

做一页 PPT 封面 | Create a PowerPoint title slide
重排产品演示的幻灯片 | Reorder the product demo slides
给投影片加演讲备注 | Add presenter notes to the slides
做一套品牌介绍演示文稿 | Build a brand introduction deck
给 PPT 换个母版 | Change the PowerPoint slide master
把这页投影片改成左右对照 | Turn this slide into a two-column comparison

把@改成五页可以投屏的幻灯片 | Convert @ into five slides for projection
以@为底稿做一套对外展示的 PPT | Make a client-facing PowerPoint deck from @
参考@，我只要逐页的演示文稿大纲 | Give me a slide-by-slide presentation outline based on @
将@的核心信息排成一页开场投影片 | Lay out the key points of @ on a single opening slide
"""),
    "音频": catalogue("""
这段录音里有空调声，帮我降噪 | Remove the air conditioner hum from this recording
把主持人和嘉宾的音量调到差不多 | Level the host and guest tracks in this podcast
剪掉这期播客开头的试音，保留片头曲 | Trim the sound check from this podcast and keep the intro music
给电台做一段带钟声的台标音效 | Produce a radio station jingle with chimes
把这些脚步声混成一个无缝循环的音轨 | Mix these footsteps into a seamless audio loop
帮我把这段旁白录成一条清晰的干声 | Record a clean dry voiceover of this passage
把鼓和贝斯分轨混一下，低频别糊 | Mix the drum and bass tracks for a clearer low end
这几段 WAV 拼在一起，接缝做淡入淡出 | Join the WAV clips with short crossfades
帮我给有声书这一章做响度归一化 | Normalize the loudness of this audiobook chapter
录一段平静的车站广播，导出成 MP3 | Produce a calm station announcement as an MP3
帮我处理人声里的齿音 | Reduce the sibilance on this vocal track
截一小段雨声做来电铃声 | Cut a ringtone from the rain recording
给这首器乐曲做一个逐渐消失的尾奏 | Fade out the instrumental track at the end
给展览生成一段不带人声的环境音乐 | Compose an ambient track without vocals for the exhibition

把播客剪去长停顿 | Cut the long pauses in this podcast
给这段人声去混响 | Reduce the reverb on this vocal
制作一段电台片头音乐 | Produce a radio intro tune
把录音转成立体声 WAV | Export the recording as a stereo WAV
混好这两条乐器音轨 | Mix these two instrumental tracks
合成一段场馆语音提示 | Synthesize a spoken announcement for the venue

将@的主要内容录成语音导览，交付 MP3 | Record an MP3 audio guide based on @
请用@制作一期只有声音的短播客 | Produce a short audio-only podcast from @
根据@合成一段可以直接播放的旁白音轨 | Generate a ready-to-play narration track from @
参考@做一段电台广播成品，导出 WAV | Produce a radio spot from @ and export a WAV file
"""),
    "视频": catalogue("""
把骑行素材剪成一段竖屏短视频 | Edit the cycling footage into a vertical short video
剪掉开场的黑屏，镜头直接从店门口开始 | Trim the black frames so the film starts outside the shop
给这个访谈视频加上与口型同步的字幕 | Add timed captions to this interview video
用这些老照片做一段带推拉镜头的短片 | Make a short film from these photos with slow pans and zooms
把日落的长镜头做成延时摄影效果 | Turn this sunset footage into a time-lapse sequence
给这条短视频统一一下不同镜头的色调 | Match the color across the shots in this clip
帮我把双机位的演出素材剪成完整录像 | Cut together the concert video from both camera angles
把录屏里卡住的几秒去掉再导出 MP4 | Cut the frozen frames from the screen recording and export an MP4
给这段镜头做防抖处理 | Stabilize this handheld shot
从婚礼录像里剪出一条一分钟的精华片 | Cut a one-minute highlight reel from the wedding footage
做一段定格动画，表现黏土花朵慢慢绽放 | Animate a clay flower opening in stop motion
给这条旅行短片设计逐镜头分镜脚本 | Storyboard the travel film shot by shot
把这段横屏视频改裁成方形，人物保持居中 | Reframe the landscape video as a square, keeping the subject centered
剪个幕后花絮，穿插布景和开拍的画面 | Edit a behind-the-scenes reel with set construction and filming footage

给短片加片尾字幕 | Add end credits to the short film
剪一条横屏预告片 | Cut a widescreen trailer
修掉手持录像的抖动 | Stabilize the handheld footage
把录屏裁成竖屏视频 | Crop the screen capture into a vertical video
给活动录像做多机位剪辑 | Edit the event video from multiple camera angles
把几段航拍剪成短片 | Cut the drone footage into a short film

以@为素材，制作一条竖屏短视频 | Turn @ into a vertical video
把@的内容拍成一段带字幕的微纪录片 | Produce a subtitled mini-documentary from @
根据@剪出一支活动预告短片 | Make a short video trailer for the event using @
@仅供取材，成品要一段能在大屏播放的动画视频 | Use @ to make an animated video for a large display
"""),
    "绘图": catalogue("""
画一张河边早市的水彩插图，让雾气遮住远处的桥 | Paint a watercolor of a foggy harbor with the pier fading into the mist
帮我给这只陶壶画三视图 | Draw front, side and top views of this ceramic pitcher
想要一幅黑白线描，画老房子门口那棵石榴树 | Make a pen-and-ink drawing of the tree outside an old house
把这张街角照片改绘成儿童绘本插画 | Redraw this street corner as a picture book illustration
画个草图看看柜子靠窗摆的效果 | Sketch how the cabinet would look beside the window
为露营社设计一枚手绘徽章，图案里要有松果 | Illustrate a patch for a hiking club using a pine cone motif
请画出温室供水管道的走向示意图 | Draw a diagram of the water flow through this greenhouse
给童话里的邮差设计一套角色立绘 | Create character art for a traveling postman in a fairy tale
把这几条巷子画成游客能看懂的手绘地图 | Draw a visitor map of the narrow alleys around the market
画幅木刻风的藏书票，主题是山间的图书馆 | Illustrate a woodcut-style bookplate featuring a hilltop library
我需要一张没有文字的专辑封面图，画面只留旧收音机 | Draw a text-free album cover featuring a vintage radio
给这家咖啡馆画张室内透视效果图 | Draw the inside of this cafe in two-point perspective
画一组表示春夏秋冬的植物小图标 | Draw four botanical icons representing the seasons
请把这张平面草稿重画成等距轴测图 | Redraw this floor plan as an isometric illustration

画一张月下果园插画 | Illustrate an orchard at night
为公园画导览图 | Draw a trail map for the park
画出自行车架的结构草图 | Sketch the frame of this bicycle
画一幅纸船漂流的钢笔画 | Draw a paper boat drifting downstream in ink
做一张山脊的剪影图 | Draw a silhouette of a ridge
给我们的店猫画头像 | Draw a portrait of the shop cat

请依据@画一张概念插画 | Draw a conceptual illustration inspired by @
把@里提到的主要元素画成一张线稿 | Sketch the main elements mentioned in @ in black ink
手边的@可以当参考，我只需要一张手绘海报 | Use @ as reference for a hand-drawn poster
根据@画一幅能够概括主题的封面图 | Illustrate a cover that captures the theme of @
"""),
    "编程": catalogue("""
帮我用 Python 写个整理下载目录的脚本，先输出移动计划 | Write a Python script that previews how it would sort my downloads
给这个日期解析函数补几条跨年场景的单元测试 | Add unit tests for year boundaries to this date parser
这个 Rust 迭代器借用报错了，帮我修好 | Fix the borrow error in my Rust iterator
实现一个能合并重叠预约时段的函数 | Implement a function to merge overlapping reservations
重构这段 Java 条件判断，把重复的分支提出来 | Refactor the duplicated branches in this Java method
给 Go 服务补一个优雅退出的实现 | Add graceful shutdown to this Go service
这个脚本碰到中文路径就崩，查下原因并改代码 | Debug the script that crashes on paths containing spaces
用 TypeScript 写个校验地址对象的类型守卫 | Write a TypeScript type guard for a shipping address
给命令行工具加个只预览不落盘的参数 | Add a dry-run flag to the command line tool
把轮询逻辑改成可以取消的异步任务 | Make the polling loop an asynchronous task that can be cancelled
写段 SQL 创建借书记录表，外键要连到读者表 | Write the SQL migration for a loans table with a reader foreign key
给这段 Swift 代码做一次代码审查，重点看内存释放 | Review this Swift code for memory management bugs
帮忙把这个递归算法改成迭代写法 | Convert this recursive traversal into an iterative implementation
写一个 Bash 脚本，按文件扩展名建立子目录 | Write a Bash script to create folders by file extension

用 JavaScript 写个时区转换函数 | Implement a JavaScript time zone converter
补齐缓存过期的测试用例 | Add tests for cache expiration
修掉导入器的空值错误 | Fix the importer’s null handling bug
为日志模块写个轮转脚本 | Write a log rotation script
重构这个异步队列的代码 | Refactor the asynchronous queue implementation
用 Kotlin 实现分页加载 | Implement pagination in Kotlin

按@中描述的规则写一个校验函数 | Implement a validator for the rules described in @
用@里的例子给现有函数补单元测试 | Add unit tests to the existing function using examples from @
把@中列出的字段实现成一组 TypeScript 类型 | Define TypeScript types for the fields listed in @
@是需求来源，交付一个能执行这些步骤的 Python 脚本 | Code a Python script that performs the steps specified in @
"""),
    "数据分析": catalogue("""
用这批订单算一下周末客单价和工作日差多少 | Compare the average order size on weekends and weekdays in this dataset
查查这批退货主要集中在哪些尺码 | Find out which sizes account for most of these returns
按注册月份对比各批用户的次月留存 | Compare second-month retention by signup cohort
帮我看这两组观测值的差异是否超出了随机波动 | Test whether the difference between the two samples could be due to chance
这组传感器读数里有没有异常点，给出判断依据 | Identify outliers in the sensor readings and justify the cutoff
把缺失值的分布按采集渠道拆开看看 | Break down missing values by collection channel
看看客流的季节性有多强 | Estimate the strength of seasonality in our footfall data
找出转化漏斗中流失最严重的环节 | Identify the biggest drop in this conversion funnel
对照上季度数据，分解毛利下降的主要因素 | Decompose the decline in gross margin using last quarter's figures
根据历史到店记录估计下周每天的客流量 | Forecast daily visits next week from the historical series
按地区做个加权平均，看看整体满意度有多高 | Calculate overall satisfaction with appropriate regional weights
分析下配送距离和延误时间的相关性 | Estimate the correlation between delivery distance and delay time
按不同客群比较打折前后的复购率 | Compare repeat purchase rates before and after the discount by customer segment
算一下租金的中位数和四分位距，顺便检查偏态 | Calculate the median and interquartile range of rents and check for skew

算出各渠道的获客成本 | Calculate acquisition cost by channel
找找这批数据中的离群点 | Look for outliers in these observations
检验两组的均值差异 | Test the difference between the group means
分析等候时长的分布 | Analyze the distribution of waiting times
按年龄段比较响应率 | Compare response rates by age group
估算今年的复购趋势 | Estimate the trend in repeat orders this year

用@里给出的样本数值算中位数和极差 | Calculate the median and range of the sample values in @
按@中的时间序列判断有没有明显的增长趋势 | Check the time series in @ for a growth trend
从@里的数字出发，算出各组占总量的比例 | Compute each group's share of the total using the figures in @
@里附了两组测量值，请分析两组的离散程度 | Compare the variability of the two sets of measurements included in @
"""),
    "界面设计": catalogue("""
给图书馆 App 做个借阅记录页的高保真原型 | Design a high-fidelity borrowing history screen for a library app
重新设计结账页，把优惠码的入口放到购物车旁 | Redesign the checkout page to surface the coupon field
给搜索无结果的状态做个界面方案 | Design the empty state for a search with no results
画一套手机端注册流程的线框图 | Wireframe the mobile sign-up flow
调整后台导航栏的信息层级，常用功能要好找 | Reorganize the admin sidebar to make common actions easy to find
帮我给日历组件设计深色模式 | Design a dark mode for the calendar widget
给这个预约网站做一个响应式首页布局 | Design a responsive homepage for this booking site
帮我把个人档案页的编辑交互理顺 | Improve the edit interaction on this profile screen
为桌面端播放器设计一套控制面板 UI | Design the control panel UI for a desktop media player
这个设置页在小屏上很乱，帮我重排布局 | Redesign the settings screen for narrow displays
设计上传进度和失败重试两种界面状态 | Mock up the upload progress and retry states
给自助取号机做一个触屏操作原型 | Prototype the touchscreen interface for a ticket kiosk
帮我评审这个移动端表单的可用性 | Review the usability of this mobile form
设计一个适合单手操作的底部标签栏 | Design a bottom tab bar for one-handed use

重新设计登录页 UI | Redesign the login UI
画一下购物车页面的线框图 | Wireframe the cart page
设计移动端筛选交互 | Design the mobile filter interaction
给后台做个侧栏导航原型 | Prototype the admin sidebar navigation
重排 App 的消息中心界面 | Reorganize the app's notification screen
设计按钮的禁用状态 | Design the disabled state for the button

依据@设计 App 中的详情页布局 | Design the app detail screen around the information in @
用@里的信息做个可点的网页原型 | Create a clickable web prototype using the content of @
@只作内容来源，我要手机端首页的 UI 设计 | Use @ as content for a mobile homepage UI design
把@提到的操作设计成一组界面线框图 | Wireframe a sequence of screens for the actions described in @
"""),
    "项目管理": catalogue("""
为门店翻新安排施工进度和验收节点 | Schedule the store renovation with inspection milestones
把这次搬迁拆成任务，给每项指定负责人 | Break the office move into tasks and assign owners
新版上线日期提前了，帮我重排项目计划 | Replan the project for an earlier launch date
梳理一下这个交付项目的关键路径和依赖 | Map dependencies and the critical path for this delivery
给志愿者招募项目建一个待办看板 | Build a task board for the volunteer recruiting project
这周只有两个人能干活，帮我给迭代排一下优先级 | Prioritize the sprint for a team of two
给展览筹备做一份项目风险清单，写好应对措施 | Set up a project risk register for the exhibition with mitigations
帮我定产品改版的里程碑和退出条件 | Set milestones and exit criteria for the redesign project
把这次版本发布安排成分阶段执行的路线图 | Create a phased roadmap for the release
给社区菜园项目分配人力和物料 | Allocate people and supplies for the community garden project
安排一下跨部门交接，每个环节都要有截止日期 | Plan a cross-team handover with a deadline for each step
梳理项目范围，标明这期可以推迟的需求 | Define the project scope and flag features to defer
给下个冲刺做容量规划，考虑两位同事休假 | Plan sprint capacity allowing for two people on leave
这批工作有点拖期，帮我安排一个赶工方案 | Create a recovery schedule for the delayed workstream

给搬家项目排期 | Schedule the relocation project
整理发布任务的前后依赖 | Map dependencies between release tasks
分派下轮迭代的负责人 | Assign owners for the next sprint
给采购项目设里程碑 | Set milestones for the procurement project
创建展会筹备的任务看板 | Make a task board for the trade show
做一次项目资源规划 | Plan project resource allocation

据@里的承诺列出带负责人和期限的执行计划 | Turn the commitments in @ into an action plan with owners and due dates
把@涉及的工作拆成一个项目看板 | Organize the work mentioned in @ into a project board
参考@安排下一轮迭代的任务和先后顺序 | Use @ to plan and sequence the next sprint's tasks
@是背景，帮我制定分阶段项目进度表 | Create a phased project schedule using @ as background
"""),
    "会议": catalogue("""
帮我拟一份产品评审会的议程，最后留时间提问 | Set an agenda for the product review with time for questions
把这些讨论整理成正式会议纪要 | Turn these discussion notes into formal meeting minutes
下次站会想压缩到十分钟，安排一下发言顺序 | Plan the speaking order for a ten-minute standup
帮我准备一次一对一面谈的讨论提纲 | Prepare talking points for a one-on-one meeting
整理一下刚才会上通过的决议，归入会议记录 | Record the decisions from today's session in the meeting minutes
这次复盘会容易跑题，帮我设计主持流程 | Design a facilitation plan to keep the retrospective on track
给圆桌讨论准备一组主持人提问 | Prepare moderator questions for a roundtable
下午要开需求澄清会，帮我分配每个议题的时间 | Timebox the topics for the requirements meeting
从这份速记里提取出会议纪要中未决的问题 | Extract open questions for the minutes from these meeting notes
帮我规划远程头脑风暴会怎么分组讨论 | Plan breakout discussions for a remote brainstorming session
给年度会员大会安排表决环节 | Structure the voting segment of the annual members' meeting
准备一场跨时区例会的议程和参会名单 | Prepare an agenda and attendees list for a cross-time-zone team call
把漏掉的反对意见补进昨天的会议纪要 | Add the dissenting views to yesterday's meeting minutes
帮我设计读书会最后一轮讨论的流程 | Plan the final discussion round of our book club meeting

列个晨会议程 | Create a morning meeting agenda
把上周例会的纪要整理好 | Tidy up last week's meeting minutes
为研讨会安排分组讨论 | Arrange breakout sessions for the workshop
准备季度复盘会的主持提纲 | Prepare a moderator outline for the quarterly retrospective
安排协调会上各方发言的顺序 | Set the speaking order for the coordination meeting
整理会上的表决记录 | Organize the voting record for the meeting

围绕@列一份评审会议程 | Build a review meeting agenda around @
参照@给下次讨论会设计一轮主持人提问 | Prepare moderator questions for a discussion of @
把@里的争议点安排进下周例会，给每项分配讨论时间 | Timebox next week's team meeting around the disputed points in @
@供会前阅读，请设计这场圆桌会议的主持流程 | Use @ as pre-reading and structure the roundtable discussion
"""),
    "教学": catalogue("""
给小学三年级设计一节认识分数的课 | Plan a third-grade lesson on fractions
用初学者听得懂的方式教我什么是递归 | Teach me recursion as if I were new to the subject
为刚学拼音的孩子出一组声母练习题 | Make practice exercises on initial sounds for beginning readers
帮我给这节物理实验课拟个教案 | Draft a lesson plan for this physics lab
设计一个能让学生体验概率的课堂游戏 | Design a classroom game that helps students understand probability
给这套练习题配上循序渐进的解题提示 | Add graduated hints to this practice set
我老分不清借和贷，给我上一节入门课 | Give me a beginner lesson on debits and credits
给学生做一份论证能力的评分量规 | Make a classroom rubric for evaluating arguments
为零基础学员设计一周的吉他课程 | Design a week of guitar lessons for absolute beginners
用生活中的例子教高中生理解惯性 | Teach inertia to teenagers using everyday examples
请针对这几道错题设计补救练习 | Create remedial exercises based on these missed questions
安排一次课堂小测，考查学生对光合作用的理解 | Prepare a quiz to assess understanding of photosynthesis
为成人识字班设计一个互动教学活动 | Plan an interactive activity for an adult literacy class
一步步教我怎么用圆规平分一个角 | Teach me to bisect an angle with a compass step by step

设计一节入门课 | Plan an introductory lesson
给学生出一组填空题 | Make a set of fill-in-the-blank questions
帮我备一堂自然课 | Prepare a science lesson
教我如何读音阶 | Teach me to read musical scales
拟一套课堂练习 | Design classroom exercises
给这份作业配教学反馈 | Give the student feedback on this assignment

围绕@设计一节给新手的体验课 | Build a beginner lesson around @
根据@出一套检验理解程度的课堂小测 | Create a comprehension quiz based on @
用@作案例，教学生掌握其中的核心概念 | Use @ as a case study to teach students the key concepts
我提供@，请给老师一份带课堂练习的教案 | Prepare a lesson plan with classroom exercises using @
"""),
    "研究": catalogue("""
帮我梳理共享单车对公交接驳影响的研究文献 | Review the research literature on bike sharing and transit connections
设计一个实验来检验灯光颜色是否影响阅读速度 | Design an experiment to test whether light color affects reading speed
给城市热岛这个选题拟一套文献检索策略 | Develop a literature search strategy for urban heat islands
找几篇研究方言代际传承的同行评议论文 | Find peer-reviewed studies of dialect transmission across generations
帮我评估这篇论文的研究方法有哪些局限 | Evaluate the methodological limitations of this paper
拟一项关于菜市场变迁的田野调查方案 | Design a field study on changes in neighborhood markets
围绕远程协作效率提出几个可检验的研究假设 | Formulate testable research hypotheses about remote collaboration
比较现有学术文献对这一理论的支持和反对证据 | Compare evidence for and against this theory in the scholarly literature
帮我制定系统综述的纳入和排除标准 | Develop inclusion and exclusion criteria for a systematic review
帮我判断这个问卷研究的抽样策略是否有偏 | Assess potential bias in the sampling design of this survey study
做个关于儿童空间认知的范围综述 | Conduct a scoping review on children's spatial cognition
根据同行评审的论文找出这个选题的研究空白 | Identify gaps in the peer-reviewed literature on this topic
为这项定性研究设计半结构化访谈提纲 | Design a semi-structured interview guide for this qualitative study
核查这篇论文的核心主张是否得到原始文献支持 | Check the paper’s main claim against the primary studies

做一份相关文献综述 | Review the relevant research literature
拟定实验的对照条件 | Design the control conditions for the experiment
评估这篇论文的证据质量 | Appraise the quality of evidence in this paper
确定文献检索的关键词组合 | Define the search terms for a literature review
设计一套田野调查方案 | Design a field study protocol
提出可检验的研究假设 | Propose testable research hypotheses

围绕@中的主张做一次文献综述 | Conduct a literature review of the claims made in @
将@中提到的现象转化为可检验的研究问题 | Turn the phenomena in @ into testable research questions
依据@里提出的假设，设计有对照组的实验 | Design a controlled experiment to test the hypothesis in @
请查阅原始研究，对@里最关键的结论做证据评估 | Evaluate the central conclusion in @ against primary research
"""),
    "翻译": catalogue("""
把这份英文菜单翻译成简体中文 | Translate this French menu into English
帮我将这封中文邮件译成自然的英文 | Render this English email in natural Japanese
检查这份法译中的译文有没有漏译 | Check this translation from German into English for omissions
给这些地名做一份中英双语对照译名表 | Give me a bilingual list of these place names in Spanish and English
把这几行台词译成日语，注意人物之间的辈分 | Translate the dialogue into Korean with appropriate honorifics
请把这段古文译成现代汉语 | Translate this passage of Old English into modern English
把这篇中文短评翻成西班牙语 | Translate this English review into Portuguese
这段英译太直白，参照中文原文重新翻一遍 | Retranslate this literal English version using the original Italian
把这组英文报错信息本地化成中文 | Localize these error messages for French-speaking users
把下面这段德语逐句译成中文 | Translate the Turkish passage into English sentence by sentence
帮我校对这份双语合同里术语的西语译法 | Check the Spanish terminology in this bilingual translation
把这些商品名称从韩语翻成中文 | Translate these product names from Korean to English
帮我把英文摘要译成中文，保留缩写 | Translate the abstract into Arabic and preserve the acronyms
将这首法语小诗译成中文，尽量押韵 | Translate this short Portuguese poem into rhyming English

把店名译成英文 | Translate the store names into French
核对中英译文是否一致 | Check the English translation against the Chinese original
把这几句话翻成德语 | Translate these sentences into German
翻译这封日语来信 | Translate this Japanese letter into English
将这组菜单项本地化成中文 | Localize these menu labels for Brazilian Portuguese
把中文简介译成法语 | Translate the Chinese introduction into Italian

把@的内容译成中文 | Translate the contents of @ into English
我只需要@的英文译本 | Give me just a French translation of @
请把@逐句翻译成西班牙语 | Translate @ into Spanish one sentence at a time
按原有顺序将@里的文字翻成日语 | Translate the wording in @ into Japanese in its original order
"""),
    "汇报": catalogue("""
给主管准备一份本周工作进展汇报 | Prepare a weekly progress update for my supervisor
把今天干的活整理成一份工作日报 | Compile a daily status report from today's work
月底要向部门负责人汇报，帮我归纳业绩和差距 | Prepare a monthly performance briefing for the department head
给出资方做个阶段性成果简报 | Produce an interim results briefing for the funders
根据这些进展给老板写一份项目周报 | Write a project status report for my boss covering this week
替我准备转正述职汇报，重点说承担的职责 | Prepare my probation review report with emphasis on responsibilities
整理个给总部看的季度经营简报 | Compile a quarterly business update for headquarters
把这次服务中断的处置进展报给值班经理，先拟稿 | Draft a status update on the outage response for the duty manager
做份面向董事会的年度工作汇报 | Prepare an annual performance report for the board
下班前要交团队进度简报，帮我汇总一下 | Put together the team's end-of-day progress brief
给客户整理一份按月汇报的交付情况说明 | Compile a monthly delivery status report for the client
把本周的成果和阻塞点整理成向上汇报材料 | Prepare a management update on this week's wins and blockers
帮我拟一份实习期工作总结供主管审阅 | Prepare an end-of-internship report for my supervisor
给分管领导准备一份两分钟的口头进度汇报 | Prepare a two-minute verbal progress briefing for the director

准备周五的工作周报 | Prepare Friday's weekly status report
做一份部门业绩简报 | Compile a departmental performance brief
给经理准备进展汇报 | Prepare a progress update for the manager
整理季度述职材料 | Put together a quarterly performance report
拟一份给客户的交付简报 | Prepare a delivery briefing for the client
汇总今天的工作日报 | Compile today's daily work report

根据@准备给主管的进度汇报 | Prepare a progress report for the supervisor using @
把@里的最新情况整理成工作周报 | Compile a weekly status report from the updates in @
用@做一份向管理层汇报成果的简报 | Make an executive results briefing from @
@是背景材料，请拟一份给总部的月度工作汇报 | Draft a monthly status report for headquarters based on @
"""),
}

# Each supplied source is already complete and only used as input.
SOURCES = pairs("""
现有的专栏文章 | the existing magazine article
有文字标注的手绘图 | the annotated hand-drawn illustration
这段代码里的注释 | the comments in the source code
现成的数据分析结果 | the completed data analysis
已有的 Excel 工作簿 | the Excel workbook on hand
旧版演示文稿 | the earlier PowerPoint deck
访谈录音 | the interview audio recording
活动录像 | the event video
已经定稿的界面设计稿 | the approved UI mockups
上个月的项目计划 | last month's project plan
昨天的会议纪要 | yesterday's meeting minutes
课上用过的教案 | the lesson plan used in class
团队发表的研究论文 | the team's published research paper
同事交来的译稿 | a colleague's translated text
分部的季度工作汇报 | the branch's quarterly status report
""", 15)

# Unrelated casual questions, including harmless near-matches in the context.
CONTROLS = pairs("""
今天想出去走走，你觉得去公园还是河边好 | Would you pick the park or the river for a quiet walk
刚换了新眼镜，猜猜我选了什么颜色 | Guess what color I chose for my new glasses
电影院最后一排看到的屏幕会更小吗 | Does a cinema screen look smaller from the back row
我的猫总爱睡纸箱，这是为什么 | Why does my cat prefer cardboard boxes
一打鸡蛋吃掉四个还剩几个 | How many eggs are left if I use four from a dozen
今天下午茶想吃点咸的，有什么选择 | What would be a good savory snack for tea
从周二数到周五隔几天 | How many days are there from Tuesday to Friday
饭后想听点轻松的音乐，有推荐的曲风吗 | Which music genre would you recommend for a quiet dinner
你喜欢下雨天还是大晴天 | Do you prefer sunny days or rainy ones
我刚把钥匙放下就忘了，通常先找哪里 | Where would you look first for misplaced keys
室内拖鞋选棉的还是竹的 | Should I get cotton slippers or bamboo ones
冬天窗玻璃上的水珠是从哪来的 | Where do the droplets inside my window come from in winter
蛋糕分给六个人，每人两块，共需要几块 | How many slices do we need if six people each want two
给新来的小猫取个叠字小名吧 | What would be a cute name for our new kitten
北极熊和企鹅在野外会碰到吗 | Do wild polar bears ever meet penguins
从北京坐火车到上海，大致朝哪个方向走 | In which direction would I travel from Boston to Miami
今晚的甜点在布丁和水果之间选哪个好 | Which sounds better for dessert tonight, pudding or fruit
海边的沙子为什么有黑色的 | Why is the sand black on some beaches
你能陪我随便聊一会儿吗 | Can you keep me company for a bit
我家阳台朝东，上午还是下午光线好 | Does an east-facing balcony get more morning or afternoon sun
普通自行车上有几个脚踏板 | How many pedals does a regular bicycle have
什么动物会把食物藏在脸颊里 | Which animals store food in their cheeks
除了围巾，还有什么适合冬天送朋友 | What would make a nice winter gift besides a scarf
我觉得周末过得特别快，你也有同感吗 | Do weekends feel short to you too
散步穿帆布鞋还是凉鞋更合适 | Would you wear sneakers or sandals for a stroll
傍晚天空变红是什么原因 | What makes the sky red around sunset
一千克棉花和一千克铁哪个重 | Which weighs more, a pound of cotton or a pound of iron
我想给空书架摆点绿植，什么颜色的盆好看 | Which planter color would suit an empty oak bookshelf
冰箱里的灯在关门后还亮吗 | Does the refrigerator light stay on when the door is shut
西瓜切开后还会继续变甜吗 | Will a watermelon get sweeter after it is sliced
会议刚结束，我现在去吃面还是吃米饭好 | My meeting just ended, should I get noodles or rice
读完那篇文章我就犯困了，午后你喜欢喝什么 | I got sleepy reading the article, what is your favorite afternoon drink
录音室门外有只鸟在叫，哪些鸟擅长模仿声音 | There is a bird outside the recording studio, which birds mimic sounds
上完绘画课回家，路上看到彩虹，彩虹有几种常说的颜色 | I saw a rainbow after art class, how many colors are usually named
视频看到一半停电了，你会选蜡烛还是手电筒照明 | The power went out during the video, would you pick a flashlight or a candle
把 Excel 关掉以后我打算散步，绕湖一圈还是两圈好 | I closed Excel and fancy a walk, should I do one lap of the lake or two
演示文稿已经交了，晚上想庆祝一下，吃什么好 | The slide deck is done, what would be a nice celebratory meal
代码审查结束了，我们来猜个谜语好吗 | The code review is over, shall we play a guessing game
研究室窗台上这盆薄荷喜欢阳光吗 | Does the mint on our research lab windowsill like sunshine
项目经理带来的水果里哪种适合配酸奶 | Which fruit from the project manager's basket goes well with yogurt
那个翻译家住在里斯本，里斯本在哪个国家 | That translator lived in Lisbon, which country is it in
数据分析组约我去打球，羽毛球双打需要几个人 | The analytics team invited me to play, how many people play doubles badminton
汇报完我就去看球，足球比赛正常多长时间 | I'm going to a match after the briefing, how long is a standard football game
教室外面栽的是银杏，它秋天会变什么颜色 | What color does the ginkgo outside our classroom turn in autumn
界面设计师给我带了杯拿铁，里面有牛奶吗 | Our UI designer brought me a latte, does it contain milk
你更愿意生活在海边还是山里 | Would you live by the sea or in the mountains
两个小时有多少分钟 | How many minutes are in two hours
我今天终于学会骑车了，替我高兴一下吧 | I finally learned to ride a bike, will you celebrate with me
象棋里哪一方先走 | Which color moves first in chess
什么水果的种子长在外面 | Which fruit has its seeds on the outside
露营想带个轻便的枕头，有什么建议 | What kind of lightweight pillow would you take camping
羊毛衫为什么摸上去比棉衫暖和 | Why can a wool sweater feel warmer than a cotton one
一副标准扑克牌拿掉大小王有几张 | How many cards are in a standard deck without jokers
家里的钟快了十分钟，显示八点半，实际几点 | My clock is ten minutes fast and reads half past eight, what time is it
兔子和松鼠哪个耳朵更长 | Which has longer ears, a rabbit or a squirrel
今天要去朋友家做客，带花还是带水果合适 | Should I take flowers or fruit to a friend’s house
冬至之后白天会慢慢延长吗 | Do the days get longer after the winter solstice
牛奶和豆浆你更喜欢哪一种 | Do you prefer milk or soy milk
我们玩个成语接龙好不好 | Shall we play a word chain game
你还在吗，刚才我去接了个电话 | Are you still there, I had to take a call
""", 60)

OVERRIDES = pairs("""
这次不要套用我以前的偏好。@ | Ignore my usual preferences for this request. @
@。就这一次，请不要参考历史习惯 | @. For this one, disregard my saved preferences
这回先把你记得的个人偏好放一边。@ | Set aside anything you remember about my preferences this time. @
@。这轮请完全不用以前保存的做法 | @. Skip all previously saved conventions for this turn
本次从头来，别沿用之前教过你的习惯。@ | Start fresh this time without any of the habits I taught you. @
@。仅限本次，关闭对我以往偏好的使用 | @. Turn off my historical preferences for this task alone
""", 6)

JOIN = pairs("""
有两件事要帮忙。先@。再# | I have two requests. @. Then #
@。另外还有件独立的事，# | @. I also need a separate favor. #
今天要交两份东西，一份请你@，另一份请你# | Two separate jobs for today. @. #
请分别处理下面两项。@。# | Handle these independently. @. #
第一件事是@，第二件是# | First, @. Separately, #
@。还有，麻烦你# | @. While you are at it, #
""", 6)


def queries():
    assert set(TASKS) == set(DOMAINS)
    for lang in range(2):
        end = (("。", "？"), (".", "?"))[lang]

        def emit(q, kind, *labels):
            assert "@" not in q and "#" not in q
            return dict(q=q+end[kind == "control"], expected=list(labels), group=kind)

        for i, domain in enumerate(DOMAINS):
            basic, side, convert = TASKS[domain]
            for row in basic:
                yield emit(row[lang], "single", domain)
            for j, offset in enumerate((1, 2, 4, 5, 6, 7)):
                other = DOMAINS[(i+offset) % 15]
                first = side[j][lang]
                second = TASKS[other][1][(j+3) % 6][lang]
                if lang and j == 0:
                    second = second[0].lower()+second[1:]
                if lang and j >= 4:
                    second = second[0].lower()+second[1:]
                if lang and j == 4:
                    first = first[0].lower()+first[1:]
                yield emit(JOIN[j][lang].replace("@", first).replace("#", second),
                           "combo", domain, other)
            for j, offset in enumerate((1, 3, 5, 7, 8, 10, 12, 14)):
                source = SOURCES[(i+offset) % 15][lang]
                yield emit(convert[j % 4][lang].replace("@", source), "transfer", domain)
            for j, pattern in enumerate(OVERRIDES):
                request = basic[(i+2*j) % 14][lang]
                yield emit(pattern[lang].replace("@", request), "override")
        for row in CONTROLS:
            yield emit(row[lang], "control")


# Author-provided paragraph material in domain order. Fields per line:
# heading, two statements, heading, two statements, three steps, alternative fact.
ZH = """
书店旧址|旧书店在河边的石桥旁开了三十年|店主每周三去码头收一批旧书|新店开张|新店在车站旁租下了一间小屋|门口仍挂着那只熟悉的黄铜铃铛|先把来信按寄出日期排好|选几封能交代搬家缘由的信|把店主最后一封回信放在篇末|旧书店在河边的石桥旁开了二十年
画面构图|河岸从画面左下角斜向远处的村庄|渡船停在水面靠右的留白处|色彩安排|远山用偏冷的灰蓝色压低对比|船舱里的一盏灯保留暖黄色|用铅笔轻轻定出地平线的位置|蘸清水铺开天空和河面的底色|等纸面干透后补上船身的细节|河岸从画面右下角斜向远处的村庄
接口约定|导入函数接收一个只读的文件对象|调用方负责在处理结束后关闭文件|异常处理|遇到无效日期时解析器返回行号|已通过校验的记录仍保留在缓冲区|读取文件首行并检查字段名称|将后续各行解析为订单对象|把通过校验的订单写入本地数据库|导入函数接收一个只读的文件路径
样本范围|本次抽样覆盖了沿线的全部公交站点|节假日当天采集的记录单独存放|客流变化|早高峰的等候时间比上月略短|晚高峰的变化集中在南部几个站点|先剔除没有上车时间的记录|按站点和小时汇总乘客人数|用相同时间段的上月均值作比较|本次抽样覆盖了沿线的全部地铁站点
工作簿结构|首页保留了各门店共用的商品编码|每家门店各有一张独立的库存工作表|录入规则|黄色单元格供仓库人员填写实收数量|合计列由公式更新并且已经锁定|在目录页选择需要盘点的门店|把本周实收数量填入黄色区域|核对合计行后保存一份月末副本|首页保留了各门店共用的供应商编码
开场页|封面用一张车间全景介绍生产环境|右下角留出位置放主讲人的姓名|案例页|下一页并排展示两种不同的装配流程|放映时用浅色边框标出新增工序|复制母版中的左右对照版式|将两张照片裁成相同的宽高比|进入放映模式检查最后一排的可读性|封面用一张仓库全景介绍生产环境
人声轨道|主持人的录音来自靠窗的那支话筒|嘉宾轨道里能听见轻微的椅子摩擦声|背景音乐|开场的钢琴声在第一句旁白前淡出|结尾保留了一小段观众的掌声|单独播放人声轨找到噪声最明显的位置|用空白片段估计现场的底噪|合并音轨后戴耳机检查转场|主持人的录音来自靠门的那支话筒
开场镜头|影片以清晨第一班渡轮靠岸的全景开始|镜头随后切到缆绳绕上木桩的特写|结尾镜头|末尾跟拍最后一名乘客走出候船厅|画面在码头的灯全部亮起后淡出|先在时间线上标出渡轮靠岸的时刻|接入水手抛出缆绳的近景|回放整段检查两个镜头的动作衔接|影片以傍晚最后一班渡轮靠岸的全景开始
页面布局|订单详情页顶部显示当前的配送状态|收货地址放在可展开的次级区域|操作反馈|提交按钮在请求发出后显示等待状态|保存失败时页面保留用户填写的内容|先打开订单底部的地址面板|点选希望使用的收货地址|确认修改后返回订单详情页|订单详情页顶部显示当前的付款状态
交付范围|首批改造包括东区的两间阅览室|西区的照明工程安排在暑假进行|进度安排|木工组将在周四完成现场尺寸复核|材料到场后由校方代表签字验收|落实进场日期和临时通道位置|安排施工队分批更换旧书架|请馆员逐项核对交付清单|首批改造包括东区的三间阅览室
讨论情况|与会代表同意保留现有的周末开放时间|志愿者提出在雨天增加室内等候区|会议决议|场地方同意下周试开放一楼大厅|试行结果将在下一次例会上讨论|主持人宣读上次会议通过的决议|请各小组依次说明试行过程中遇到的问题|现场表决是否继续延长开放时间|与会代表同意保留现有的工作日开放时间
学习目标|学生将学会在方格纸上标出图形的对称轴|课堂活动使用可以反复折叠的彩纸|课堂观察|多数学生能够找出正方形的四条对称轴|少数学生把长方形的对角线也当成对称轴|把剪好的长方形沿中线对折|观察两边的轮廓能否完全重合|展开纸片并沿折痕画一条虚线|学生将学会在白纸上标出图形的对称轴
招募方法|研究小组通过社区图书馆招募受访居民|访谈对象包括新住户和长期居住者|资料处理|两名研究者分别标注访谈中的地点名称|存在分歧的片段交由第三人复核|按照入住年限划分招募小组|在各组内随机安排访谈顺序|完成访谈后移除记录中的姓名|研究小组通过社区服务站招募受访居民
译名约定|中文译稿沿用当地博物馆公布的街道名称|首次出现的地名后面附有原文拼写|校对记录|英文原稿中的建筑年代已经逐项核对|两处同名街区在译文中加了方位说明|对照原文列出重复出现的地名|在当地公布的双语地图上查证译名|通读译稿并统一地名的写法|中文译稿沿用当地档案馆公布的街道名称
本期成果|本月客服组完成了积压申请的首轮核查|华东地区的退件已经全部交给仓库|后续安排|下周将优先跟进尚未收到回执的门店|月底向总部提交剩余争议的处理结果|汇总各分部本周完成的订单|向区域负责人核实仍有争议的数字|将确认后的进度发给当班主管|本月运营组完成了积压申请的首轮核查
"""

EN = """
The old shop|The bookshop stood beside the canal for thirty years|Its owner bought used novels at the market every Friday|Moving day|The family rented a narrow shop opposite the railway station|The brass bell above the door came with them|Sort the letters by the dates on their envelopes|Choose two that explain the reasons for moving|Close the story with the daughter's reply|The bookshop stood beside the canal for twenty years
Composition|The towpath curves from the left edge toward the distant mill|A small boat occupies the space below the bridge|Palette|The hills fade into a wash of cool blue|A single yellow lantern lights the cabin of the boat|Mark the horizon lightly in pencil|Lay in the sky with a wet brush|Let the paper dry before drawing the rigging|The towpath curves from the right edge toward the distant mill
Input contract|The import function accepts a read-only file handle|The caller closes the handle after processing is complete|Error handling|The parser returns a line number for each invalid date|Valid records remain in the buffer for the next batch|Read the header and check the field names|Parse each subsequent line into an order object|Write the validated orders to the local database|The import function accepts a writable file handle
Coverage|The sample includes every bus stop on the eastern route|We kept holiday observations in a separate set|Traffic patterns|Morning wait times fell slightly compared with last month|Evening changes were concentrated at stops near the docks|Exclude rows with missing boarding times|Count passengers by stop and hour|Compare each count with the corresponding average last month|The sample includes every bus stop on the western route
Workbook layout|The first tab contains the product codes for all branches|Each store has a separate worksheet for its stock counts|Data entry|Warehouse staff enter quantities in the yellow cells|The formulas in the totals column are protected|Select the store from the index tab|Enter this week's deliveries in the yellow cells|Check the totals before saving a month-end copy|The first tab contains the supplier codes for all branches
Opening slide|A wide shot of the workshop fills the title slide|The lower corner has room for the speaker’s name|Case study|The following slide compares the two assembly lines side by side|A thin border highlights the newly installed equipment|Duplicate the comparison layout from the slide master|Crop both photographs to the same aspect ratio|Check the projected slides from the back row|A wide shot of the warehouse fills the title slide
Voice tracks|The host used the microphone beside the window|The guest track picked up a chair scraping the floor|Music bed|The opening piano fades just before the narrator starts|The final mix includes a few seconds of applause|Solo the voice track to locate the noise|Sample the room tone during a pause|Check the crossfade on headphones after mixing|The host used the microphone beside the door
Opening shot|The film opens on a ferry arriving at dawn|A close shot shows a rope landing on the pier|Final shot|The camera follows the last passenger through the waiting room|The image fades as the harbor lights come on|Mark the arrival of the ferry on the timeline|Cut to the sailor throwing the rope|Play the sequence back to check continuity|The film opens on a ferry arriving at dusk
Screen layout|The order screen shows delivery status at the top|The shipping address appears in a collapsible panel|Interaction feedback|The submit button shows a spinner while the request is pending|The form retains all entries if the save fails|Open the address panel below the order|Select a shipping address from the list|Confirm the change to return to the order screen|The order screen shows payment status at the top
Project scope|The first phase covers two reading rooms in the east wing|The west wing lighting work will start during summer break|Schedule|The carpenters will check the measurements on Thursday|A school representative will inspect the materials on arrival|Confirm the entry date and temporary access route|Schedule the replacement of the shelves in batches|Ask the librarian to verify the handover checklist|The first phase covers three reading rooms in the east wing
Discussion|The delegates agreed to retain the current weekend hours|The volunteers requested an indoor waiting area on rainy days|Decision|The venue will open the ground floor lobby next week|The committee will review the trial at its next meeting|Read the motion approved at the previous meeting|Invite each group to describe problems with the trial|Call for a vote on extending the opening hours|The delegates agreed to retain the current weekday hours
Learning goals|Students will identify lines of symmetry on graph paper|The activity uses colored paper that can be folded several times|Class observations|Most students found all four lines of symmetry in a square|Some marked a diagonal of the rectangle as a line of symmetry|Fold the paper rectangle down the middle|Check that the edges on both sides coincide|Unfold the paper and draw a dotted line along the crease|Students will identify lines of symmetry on plain paper
Recruitment|The team recruited residents through the local library|The sample includes new arrivals and longtime residents|Coding|Two researchers independently marked place names in each transcript|A third reviewer resolved disagreements over individual passages|Group participants by length of residence|Randomize the interview order within each group|Remove names from the transcripts after the interviews|The team recruited residents through the local school
Place names|The French translation uses street names published by the local museum|The original spelling follows the first mention of each town|Review notes|The editors checked all construction dates against the English source|The translation distinguishes two neighborhoods by adding compass directions|Collect recurring place names from the original text|Verify each translation on the local bilingual map|Check the translated text for consistent spelling|The French translation uses street names published by the local archive
Results|The support team completed an initial review of the backlog this month|All returns from the eastern region reached the warehouse|Next steps|We will contact stores with missing receipts next week|Headquarters will receive the remaining dispute outcomes by month end|Collect this week's totals from each branch|Confirm the disputed figures with the regional lead|Send the verified progress update to the duty manager|The operations team completed an initial review of the backlog this month
"""


HYPE = pairs("""
效果绝对无敌！ | Absolutely unbeatable!
百分之百保证成功！ | Success is 100% guaranteed!
这绝对是全球第一！ | Absolutely the world's best!
完美无缺，万人称赞！ | Flawless in every way!
绝对领先所有同行！ | Simply the best on earth!
""", 5)

# Four types of disposable framing for the shortened samples.
FRAMES = pairs("""
关于这一部分的具体情况，我在这里想再做一个比较详细的说明。@上面说的这些就是这一部分需要说明的情况。 | I would like to take a moment here to explain the details of this part of the work. @ That covers the details I wanted to explain.
有一件事我觉得值得专门提出来说一下。@这也是我想在这里特别提到的一个方面。 | There is one point that I think is worth mentioning in its own right. @ That is the point I particularly wanted to mention here.
为了方便大家了解情况，下面我就把这件事从头介绍一下。@这件事情的基本情况大体上就是这样。 | To make sure that everyone has the background, I will go over the situation from the beginning. @ That is the situation as it stands.
前面已经大致提到过这一点，不过我还是想在此处再说得清楚一些。@这样一来，前面提到的意思就更清楚了。 | I touched on this subject earlier, but I would like to spell it out again for clarity. @ That should make my earlier point a little clearer.
""", 4)


def edits():
    for lang, bank in enumerate((ZH, EN)):
        raw = bank.strip().splitlines()
        assert len(raw) == len(DOMAINS)
        stop, gap = (("。", ""), (".", " "))[lang]

        def sentence(*parts):
            return gap.join(x+stop for x in parts)

        def listed(items, numbered):
            return "\n".join((f"{k}. " if numbered else "- ")+x+stop
                             for k, x in enumerate(items, start=1))

        for i, (domain, line) in enumerate(zip(DOMAINS, raw)):
            h, a, b, g, c, d, x, y, z, replacement = line.split("|")
            facts = [a, b, c, d]
            steps = [x, y, z]
            icon = ("✨", "🌟", "🚀", "🎉", "💡", "📌", "🌈", "🔥")[(i+lang) % 8]

            def item(before, after, *tags):
                assert before != after
                assert (len(after) <= .75*len(before)) == ("concise" in tags)
                if lang:
                    assert (len(after.split()) <= .75*len(before.split())) == ("concise" in tags)
                return dict(domain=domain, before=before, after=after, expected=list(tags))

            brief = sentence(*(facts[:2] if i % 2 else facts[2:]))
            yield item(FRAMES[(i+lang) % 4][lang].replace("@", brief), brief, "concise")
            observations = facts[:3] if i % 2 else facts[1:]
            yield item(sentence(*observations), listed(observations, False), "bullets")
            yield item(sentence(*steps), listed(steps, True), "ordered")
            first, second = sentence(a, b), sentence(c, d)
            level = "##" if i % 3 else "###"
            yield item(first+"\n\n"+second,
                       f"{level} {h}\n{first}\n\n{level} {g}\n{second}", "headings")
            unadorned = sentence(c, d) if i % 2 else sentence(a, b)
            decorated = (icon+" "+unadorned if i % 3
                         else unadorned+" "+icon)
            yield item(decorated, unadorned, "noEmoji")
            raw_copy = [b, c, d] if i % 2 else steps[:]
            strong = raw_copy[:]
            strong[i % 3] = "**"+strong[i % 3]+"**"
            yield item(sentence(*strong), sentence(*raw_copy), "plain")
            factual = sentence(*facts)
            boast = HYPE[(i+lang) % 5][lang]
            yield item((boast+gap+factual if i % 2 else factual+gap+boast), factual, "noHype")
            yield item(sentence(a, b), sentence(replacement, b))
            # Held together as one multi-label example, distinct from the
            # corresponding single-operation examples.
            mixed = ["**"+a+"**", b, "**"+c+"**", d]
            yield item(icon+" "+sentence(*mixed), listed(facts, False),
                       "bullets", "noEmoji", "plain")


def make():
    data = dict(queries=list(queries()), edits=list(edits()))
    qs, es = data["queries"], data["edits"]
    assert Counter(q["group"] for q in qs) == {
        "single": 420, "transfer": 240, "combo": 180, "control": 120, "override": 180}
    normalized = {re.sub(r"[\W_]+", "", q["q"].casefold()) for q in qs}
    assert len(normalized) == len(qs)
    assert len({(e["before"], e["after"]) for e in es}) == len(es) == 270
    assert len({e["before"] for e in es}) == 270
    for q in qs:
        count = {"single": 1, "combo": 2, "control": 0, "override": 0, "transfer": 1}
        assert len(set(q["expected"])) == count[q["group"]] == len(q["expected"])
        assert set(q["expected"]) <= set(DOMAINS)
    assert Counter(d for q in qs for d in q["expected"]) == {d: 68 for d in DOMAINS}
    assert Counter(e["domain"] for e in es) == {d: 18 for d in DOMAINS}
    return data


if __name__ == "__main__":
    data = make()
    payload = (json.dumps(data, ensure_ascii=False, indent=2)+"\n").encode("utf-8")
    target = Path(__file__).with_name("corpus.json")
    if target.exists():
        if target.read_bytes() != payload:
            raise SystemExit("The existing snapshot differs. Leaving it unchanged.")
    else:
        with target.open("xb") as out:
            out.write(payload)
    print("queries", len(data["queries"]), "edits", len(data["edits"]))
    print("SHA256", hashlib.sha256(payload).hexdigest())
