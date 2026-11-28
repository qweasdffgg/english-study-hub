/**
 * 内置词库。字段设计得比较"重"，是为了让背单词卡片能一次展示
 * 音标、词性、释义、例句与例句翻译。
 *
 * 示例词与例句均聚焦学术与商务语境，保持中性、正向的表达。
 *
 * 想扩充词库：往数组里追加对象即可，id 必须唯一（会写进 localStorage）。
 */
export type WordLevel = 'cet6' | 'kaoyan'

export interface Word {
  id: string
  word: string
  phonetic: string
  pos: string
  meaning: string
  example: string
  exampleZh: string
  level: WordLevel
  tags: string[]
}

export const words: Word[] = [
  // ---------- 六级核心词 ----------
  {
    id: 'cet6-sustainable',
    word: 'sustainable',
    phonetic: '/səˈsteɪnəbl/',
    pos: 'adj.',
    meaning: '可持续的；能长期维持的',
    example: 'The company adopted a sustainable packaging strategy to reduce waste and lower costs.',
    exampleZh: '公司采用了可持续的包装策略，以减少浪费并降低成本。',
    level: 'cet6',
    tags: ['高频', '写作']
  },
  {
    id: 'cet6-efficient',
    word: 'efficient',
    phonetic: '/ɪˈfɪʃnt/',
    pos: 'adj.',
    meaning: '高效的；有效率的',
    example: 'A clear schedule helps the team work in a more efficient way.',
    exampleZh: '清晰的日程安排有助于团队以更高效的方式工作。',
    level: 'cet6',
    tags: ['高频', '写作']
  },
  {
    id: 'cet6-analyze',
    word: 'analyze',
    phonetic: '/ˈænəlaɪz/',
    pos: 'v.',
    meaning: '分析；解析',
    example: 'Researchers analyze the survey data before drawing any conclusions.',
    exampleZh: '研究人员在得出任何结论之前会分析调查数据。',
    level: 'cet6',
    tags: ['学术', '高频']
  },
  {
    id: 'cet6-implement',
    word: 'implement',
    phonetic: '/ˈɪmplɪment/',
    pos: 'v.',
    meaning: '实施；执行',
    example: 'The school plans to implement the new curriculum next semester.',
    exampleZh: '学校计划在下学期实施新课程。',
    level: 'cet6',
    tags: ['高频', '写作']
  },
  {
    id: 'cet6-innovation',
    word: 'innovation',
    phonetic: '/ˌɪnəˈveɪʃn/',
    pos: 'n.',
    meaning: '创新；革新',
    example: 'Continuous innovation keeps the company competitive in a changing market.',
    exampleZh: '持续创新使公司在不断变化的市场中保持竞争力。',
    level: 'cet6',
    tags: ['高频', '商务']
  },
  {
    id: 'cet6-perspective',
    word: 'perspective',
    phonetic: '/pəˈspektɪv/',
    pos: 'n.',
    meaning: '视角；观点',
    example: 'The report offers a fresh perspective on urban planning.',
    exampleZh: '这份报告为城市规划提供了新的视角。',
    level: 'cet6',
    tags: ['写作', '阅读']
  },
  {
    id: 'cet6-collaborate',
    word: 'collaborate',
    phonetic: '/kəˈlæbəreɪt/',
    pos: 'v.',
    meaning: '合作；协作',
    example: 'The two universities collaborate on a long-term climate project.',
    exampleZh: '两所大学在一个长期气候项目上开展合作。',
    level: 'cet6',
    tags: ['高频', '商务']
  },
  {
    id: 'cet6-strategy',
    word: 'strategy',
    phonetic: '/ˈstrætədʒi/',
    pos: 'n.',
    meaning: '策略；战略',
    example: 'The team developed a clear strategy for the next quarter.',
    exampleZh: '团队为下一季度制定了清晰的策略。',
    level: 'cet6',
    tags: ['商务', '写作']
  },
  {
    id: 'cet6-significant',
    word: 'significant',
    phonetic: '/sɪɡˈnɪfɪkənt/',
    pos: 'adj.',
    meaning: '显著的；重要的',
    example: 'The survey found a significant improvement in customer satisfaction.',
    exampleZh: '调查发现客户满意度有了显著提升。',
    level: 'cet6',
    tags: ['高频', '图表作文']
  },
  {
    id: 'cet6-resilient',
    word: 'resilient',
    phonetic: '/rɪˈzɪliənt/',
    pos: 'adj.',
    meaning: '有韧性的；适应力强的',
    example: 'A resilient team adapts quickly when plans change.',
    exampleZh: '有韧性的团队在计划变化时能迅速适应。',
    level: 'cet6',
    tags: ['写作', '阅读']
  },
  {
    id: 'cet6-optimize',
    word: 'optimize',
    phonetic: '/ˈɒptɪmaɪz/',
    pos: 'v.',
    meaning: '优化；使最优',
    example: 'We can optimize the workflow without adding extra staff.',
    exampleZh: '我们可以在不增加额外人员的情况下优化工作流程。',
    level: 'cet6',
    tags: ['商务', '科技']
  },
  {
    id: 'cet6-transparent',
    word: 'transparent',
    phonetic: '/trænsˈpærənt/',
    pos: 'adj.',
    meaning: '透明的；清晰易懂的',
    example: 'Transparent communication builds trust across the team.',
    exampleZh: '透明的沟通能在团队中建立信任。',
    level: 'cet6',
    tags: ['商务', '写作']
  },
  {
    id: 'cet6-consistent',
    word: 'consistent',
    phonetic: '/kənˈsɪstənt/',
    pos: 'adj.',
    meaning: '一致的；持续的',
    example: 'Consistent practice leads to steady progress.',
    exampleZh: '持续的练习会带来稳定的进步。',
    level: 'cet6',
    tags: ['写作', '高频']
  },
  {
    id: 'cet6-evaluate',
    word: 'evaluate',
    phonetic: '/ɪˈvæljueɪt/',
    pos: 'v.',
    meaning: '评估；评价',
    example: 'The committee will evaluate each proposal on its merits.',
    exampleZh: '委员会将根据每项提案的优缺点进行评估。',
    level: 'cet6',
    tags: ['学术', '写作']
  },
  {
    id: 'cet6-initiative',
    word: 'initiative',
    phonetic: '/ɪˈnɪʃətɪv/',
    pos: 'n.',
    meaning: '主动性；倡议',
    example: 'She took the initiative to organize a weekly study group.',
    exampleZh: '她主动组织了一个每周学习小组。',
    level: 'cet6',
    tags: ['高频', '写作']
  },
  {
    id: 'cet6-objective',
    word: 'objective',
    phonetic: '/əbˈdʒektɪv/',
    pos: 'n. / adj.',
    meaning: '目标；客观的',
    example: 'The project has a clear objective and a realistic timeline.',
    exampleZh: '该项目有明确的目标和切实可行的时间表。',
    level: 'cet6',
    tags: ['写作', '阅读']
  },
  {
    id: 'cet6-competent',
    word: 'competent',
    phonetic: '/ˈkɒmpɪtənt/',
    pos: 'adj.',
    meaning: '有能力的；胜任的',
    example: 'A competent manager listens carefully before making decisions.',
    exampleZh: '有能力的管理者在决策前会认真倾听。',
    level: 'cet6',
    tags: ['商务', '写作']
  },
  {
    id: 'cet6-productivity',
    word: 'productivity',
    phonetic: '/ˌprɒdʌkˈtɪvəti/',
    pos: 'n.',
    meaning: '生产力；生产率',
    example: 'Better tools can raise productivity without longer working hours.',
    exampleZh: '更好的工具能在不延长工作时间的情况下提高生产率。',
    level: 'cet6',
    tags: ['经济', '图表作文']
  },
  {
    id: 'cet6-adapt',
    word: 'adapt',
    phonetic: '/əˈdæpt/',
    pos: 'v.',
    meaning: '适应；调整',
    example: 'Successful teams adapt their plans as new information arrives.',
    exampleZh: '成功的团队会随着新信息的到来调整计划。',
    level: 'cet6',
    tags: ['高频', '写作']
  },
  {
    id: 'cet6-clarify',
    word: 'clarify',
    phonetic: '/ˈklærəfaɪ/',
    pos: 'v.',
    meaning: '澄清；阐明',
    example: 'The memo helps clarify the goals for the new semester.',
    exampleZh: '这份备忘录有助于阐明新学期的目标。',
    level: 'cet6',
    tags: ['写作', '阅读']
  },
  {
    id: 'cet6-enhance',
    word: 'enhance',
    phonetic: '/ɪnˈhɑːns/',
    pos: 'v.',
    meaning: '提高；增强',
    example: 'Regular feedback can enhance both learning and teaching.',
    exampleZh: '定期反馈可以同时提升学习与教学效果。',
    level: 'cet6',
    tags: ['高频', '写作']
  },
  {
    id: 'cet6-diverse',
    word: 'diverse',
    phonetic: '/daɪˈvɜːs/',
    pos: 'adj.',
    meaning: '多样的；不同的',
    example: 'A diverse team brings more ideas to the table.',
    exampleZh: '多元化的团队能带来更多想法。',
    level: 'cet6',
    tags: ['写作', '阅读']
  },
  {
    id: 'cet6-resource',
    word: 'resource',
    phonetic: '/rɪˈsɔːs/',
    pos: 'n.',
    meaning: '资源；资料',
    example: 'The library offers useful resources for independent study.',
    exampleZh: '图书馆为自主学习提供了有用的资源。',
    level: 'cet6',
    tags: ['学术', '阅读']
  },
  {
    id: 'cet6-achieve',
    word: 'achieve',
    phonetic: '/əˈtʃiːv/',
    pos: 'v.',
    meaning: '实现；达到',
    example: 'With a steady plan, students can achieve their goals.',
    exampleZh: '有了稳定的计划，学生就能实现自己的目标。',
    level: 'cet6',
    tags: ['写作', '高频']
  },

  // ---------- 考研核心词 ----------
  {
    id: 'kaoyan-coherent',
    word: 'coherent',
    phonetic: '/kəʊˈhɪərənt/',
    pos: 'adj.',
    meaning: '连贯的；条理清晰的',
    example: 'A coherent plan makes it easier for everyone to follow.',
    exampleZh: '一份连贯的计划让每个人更容易跟进。',
    level: 'kaoyan',
    tags: ['写作', '学术']
  },
  {
    id: 'kaoyan-allocate',
    word: 'allocate',
    phonetic: '/ˈæləkeɪt/',
    pos: 'v.',
    meaning: '分配；划拨',
    example: 'The manager will allocate time for both planning and review.',
    exampleZh: '管理者会为规划和复盘分配时间。',
    level: 'kaoyan',
    tags: ['经济', '商务']
  },
  {
    id: 'kaoyan-facilitate',
    word: 'facilitate',
    phonetic: '/fəˈsɪlɪteɪt/',
    pos: 'v.',
    meaning: '促进；使便利',
    example: 'Digital tools facilitate collaboration across departments.',
    exampleZh: '数字工具促进了跨部门协作。',
    level: 'kaoyan',
    tags: ['高频', '写作']
  },
  {
    id: 'kaoyan-incentive',
    word: 'incentive',
    phonetic: '/ɪnˈsentɪv/',
    pos: 'n.',
    meaning: '激励；动机',
    example: 'A clear incentive encourages teams to share ideas.',
    exampleZh: '明确的激励会鼓励团队分享想法。',
    level: 'kaoyan',
    tags: ['经济', '写作']
  },
  {
    id: 'kaoyan-legitimate',
    word: 'legitimate',
    phonetic: '/lɪˈdʒɪtɪmət/',
    pos: 'adj.',
    meaning: '合理的；正当的',
    example: 'Every stakeholder has a legitimate interest in the outcome.',
    exampleZh: '每位利益相关者都对结果有正当的关切。',
    level: 'kaoyan',
    tags: ['商务', '写作']
  },
  {
    id: 'kaoyan-derive',
    word: 'derive',
    phonetic: '/dɪˈraɪv/',
    pos: 'v.',
    meaning: '源自；获得',
    example: 'Many academic terms derive from Greek and Latin roots.',
    exampleZh: '许多学术术语源自希腊语和拉丁语词根。',
    level: 'kaoyan',
    tags: ['词根词缀', '高频']
  },
  {
    id: 'kaoyan-notion',
    word: 'notion',
    phonetic: '/ˈnəʊʃn/',
    pos: 'n.',
    meaning: '观念；概念',
    example: 'The notion of lifelong learning is widely accepted today.',
    exampleZh: '终身学习的观念如今已被广泛接受。',
    level: 'kaoyan',
    tags: ['写作', '阅读']
  },
  {
    id: 'kaoyan-perceive',
    word: 'perceive',
    phonetic: '/pəˈsiːv/',
    pos: 'v.',
    meaning: '察觉；理解',
    example: 'Readers perceive the tone of an article in different ways.',
    exampleZh: '读者会以不同方式理解一篇文章的语气。',
    level: 'kaoyan',
    tags: ['高频', '阅读']
  },
  {
    id: 'kaoyan-reinforce',
    word: 'reinforce',
    phonetic: '/ˌriːɪnˈfɔːs/',
    pos: 'v.',
    meaning: '加强；巩固',
    example: 'Weekly review reinforces what you have learned.',
    exampleZh: '每周复习能巩固你已经学到的内容。',
    level: 'kaoyan',
    tags: ['写作', '学术']
  },
  {
    id: 'kaoyan-unprecedented',
    word: 'unprecedented',
    phonetic: '/ʌnˈpresɪdentɪd/',
    pos: 'adj.',
    meaning: '前所未有的',
    example: 'The team recorded unprecedented growth in user engagement.',
    exampleZh: '团队的用户参与度出现了前所未有的增长。',
    level: 'kaoyan',
    tags: ['写作', '图表作文']
  },
  {
    id: 'kaoyan-empirical',
    word: 'empirical',
    phonetic: '/ɪmˈpɪrɪkl/',
    pos: 'adj.',
    meaning: '实证的；经验的',
    example: 'The conclusion is supported by empirical evidence from the survey.',
    exampleZh: '该结论得到了调查实证证据的支持。',
    level: 'kaoyan',
    tags: ['学术', '阅读']
  },
  {
    id: 'kaoyan-feasible',
    word: 'feasible',
    phonetic: '/ˈfiːzəbl/',
    pos: 'adj.',
    meaning: '可行的',
    example: 'The proposal is feasible within the current budget.',
    exampleZh: '该提案在当前预算内是可行的。',
    level: 'kaoyan',
    tags: ['写作', '高频']
  },
  {
    id: 'kaoyan-plausible',
    word: 'plausible',
    phonetic: '/ˈplɔːzəbl/',
    pos: 'adj.',
    meaning: '貌似合理的；可信的',
    example: 'The designer offered a plausible solution that the team could test.',
    exampleZh: '设计师提出了一个团队可以验证的合理方案。',
    level: 'kaoyan',
    tags: ['阅读', '写作']
  },
  {
    id: 'kaoyan-subtle',
    word: 'subtle',
    phonetic: '/ˈsʌtl/',
    pos: 'adj.',
    meaning: '微妙的；细微的',
    example: 'The design improves the experience in subtle but useful ways.',
    exampleZh: '该设计以细微但实用的方式改善了体验。',
    level: 'kaoyan',
    tags: ['阅读', '写作']
  },
  {
    id: 'kaoyan-integrate',
    word: 'integrate',
    phonetic: '/ˈɪntɪɡreɪt/',
    pos: 'v.',
    meaning: '整合；融入',
    example: 'The program integrates theory with practical training.',
    exampleZh: '该课程将理论与实践训练相结合。',
    level: 'kaoyan',
    tags: ['高频', '学术']
  },
  {
    id: 'kaoyan-justify',
    word: 'justify',
    phonetic: '/ˈdʒʌstɪfaɪ/',
    pos: 'v.',
    meaning: '证明……合理；说明……有道理',
    example: 'The results justify the time invested in the project.',
    exampleZh: '这些结果证明投入项目的时间是值得的。',
    level: 'kaoyan',
    tags: ['写作', '阅读']
  },
  {
    id: 'kaoyan-sustain',
    word: 'sustain',
    phonetic: '/səˈsteɪn/',
    pos: 'v.',
    meaning: '维持；支持',
    example: 'The program needs steady support to sustain its momentum.',
    exampleZh: '该项目需要持续的支持来保持发展势头。',
    level: 'kaoyan',
    tags: ['学术', '写作']
  },
  {
    id: 'kaoyan-framework',
    word: 'framework',
    phonetic: '/ˈfreɪmwɜːk/',
    pos: 'n.',
    meaning: '框架；体系',
    example: 'The course provides a useful framework for close reading.',
    exampleZh: '这门课程为细读提供了有用的框架。',
    level: 'kaoyan',
    tags: ['学术', '写作']
  },
  {
    id: 'kaoyan-insight',
    word: 'insight',
    phonetic: '/ˈɪnsaɪt/',
    pos: 'n.',
    meaning: '洞察；见解',
    example: 'The survey offers insight into student preferences.',
    exampleZh: '这项调查为了解学生偏好提供了见解。',
    level: 'kaoyan',
    tags: ['阅读', '学术']
  },
  {
    id: 'kaoyan-potential',
    word: 'potential',
    phonetic: '/pəˈtenʃl/',
    pos: 'n. / adj.',
    meaning: '潜力；潜在的',
    example: 'The plan has the potential to improve efficiency across the team.',
    exampleZh: '该计划有潜力提升整个团队的效率。',
    level: 'kaoyan',
    tags: ['写作', '高频']
  },
  {
    id: 'kaoyan-contribute',
    word: 'contribute',
    phonetic: '/kənˈtrɪbjuːt/',
    pos: 'v.',
    meaning: '贡献；促成',
    example: 'Every member can contribute ideas to the discussion.',
    exampleZh: '每位成员都可以为讨论贡献想法。',
    level: 'kaoyan',
    tags: ['写作', '高频']
  },
  {
    id: 'kaoyan-approach',
    word: 'approach',
    phonetic: '/əˈprəʊtʃ/',
    pos: 'n. / v.',
    meaning: '方法；接近',
    example: 'The report proposes a practical approach to curriculum design.',
    exampleZh: '该报告提出了一种实用的课程设计方法。',
    level: 'kaoyan',
    tags: ['写作', '阅读']
  },
  {
    id: 'kaoyan-effective',
    word: 'effective',
    phonetic: '/ɪˈfektɪv/',
    pos: 'adj.',
    meaning: '有效的；起作用的',
    example: 'Clear goals and regular review are effective study habits.',
    exampleZh: '清晰的目标和定期复盘是有效的学习习惯。',
    level: 'kaoyan',
    tags: ['写作', '高频']
  },
  {
    id: 'kaoyan-comprehensive',
    word: 'comprehensive',
    phonetic: '/ˌkɒmprɪˈhensɪv/',
    pos: 'adj.',
    meaning: '全面的；综合的',
    example: 'The report gives a comprehensive overview of the market.',
    exampleZh: '这份报告对市场作了全面的概述。',
    level: 'kaoyan',
    tags: ['写作', '阅读']
  }
]

export const wordStats = {
  cet6: words.filter((w) => w.level === 'cet6').length,
  kaoyan: words.filter((w) => w.level === 'kaoyan').length,
  total: words.length
}