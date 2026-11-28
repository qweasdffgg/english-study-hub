/**
 * 长难句库。每条都给出：原句、参考译文、逐层拆解（主干 → 修饰）、
 * 语法点与标签。句子按真题风格改写，避免直接复制受版权保护的真题原文。
 */
export type SentenceLevel = 'cet6' | 'kaoyan'

export interface SentencePart {
  label: string
  text: string
}

export interface LongSentence {
  id: string
  level: SentenceLevel
  source: string
  en: string
  zh: string
  parts: SentencePart[]
  points: string[]
  tags: string[]
}

export const sentences: LongSentence[] = [
  {
    id: 'ls-01',
    level: 'kaoyan',
    source: '仿真长难句 · 教育研究',
    en: 'What the study makes clear is that the gap between what students are taught and what employers expect has widened rather than narrowed over the past decade.',
    zh: '这项研究清楚表明：在过去十年里，学生所学与雇主所需之间的差距扩大了，而非缩小了。',
    parts: [
      { label: '主语从句', text: 'What the study makes clear —— what 在从句中作 makes clear 的宾语' },
      { label: '系动词', text: 'is' },
      { label: '表语从句主干', text: 'that the gap ... has widened rather than narrowed' },
      {
        label: '后置定语',
        text: 'between what students are taught and what employers expect —— 两个 what 从句并列，修饰 the gap'
      },
      { label: '时间状语', text: 'over the past decade' }
    ],
    points: [
      '主语从句用 what 引导，整个从句作主语，谓语必须用单数 is。',
      '表语从句的主语 the gap 与谓语 has widened 被长长的后置定语隔开，阅读时要先跨过修饰抓主干。',
      'rather than 连接两个过去分词 widened / narrowed，前后形式必须一致，表示“而不是”。'
    ],
    tags: ['主语从句', '表语从句', '分隔结构']
  },
  {
    id: 'ls-02',
    level: 'cet6',
    source: '仿真长难句 · 科技与教育',
    en: 'Although the report acknowledges that digital tools can free teachers from routine tasks, it warns that without deliberate training such tools may simply relocate the burden rather than reduce it.',
    zh: '尽管报告承认数字工具能把教师从日常事务中解放出来，但它警告说，若缺乏有意识的培训，这些工具可能只是转移了负担，而非减轻负担。',
    parts: [
      { label: '让步状语从句', text: 'Although the report acknowledges that ...' },
      { label: '宾语从句', text: 'that digital tools can free teachers from routine tasks' },
      { label: '主句', text: 'it warns that ...' },
      { label: '条件状语', text: 'without deliberate training —— 插在宾语从句主语之前' },
      { label: '宾语从句主干', text: 'such tools may simply relocate the burden rather than reduce it' }
    ],
    points: [
      'Although 引导让步状语从句，主句前不能再出现 but。',
      'warns that 后面的宾语从句里，介词短语 without... 作条件状语，位置灵活，不影响主谓。',
      'relocate the burden rather than reduce it：rather than 连接两个动词原形，比较对象要对等。'
    ],
    tags: ['让步状语从句', '宾语从句', 'rather than']
  },
  {
    id: 'ls-03',
    level: 'cet6',
    source: '仿真长难句 · 自动化',
    en: 'The question is not whether automation will change the workplace — it clearly will — but whether the people affected have any realistic chance to prepare for the change.',
    zh: '问题不在于自动化是否会改变职场——它显然会——而在于受影响的人是否有现实的机会为这一变化做好准备。',
    parts: [
      { label: '主语 / 系动词', text: 'The question is' },
      { label: '并列表语从句', text: 'not whether ... but whether ...' },
      { label: '插入语', text: '— it clearly will — 补充说明，不参与句子主干' },
      { label: '后置定语', text: 'affected 修饰 the people（= who are affected）' },
      { label: '不定式定语', text: 'to prepare for the change 修饰 chance' }
    ],
    points: [
      'not ... but ... 连接两个 whether 引导的表语从句，形成对照。',
      '破折号之间的插入语可以整体跳过，先读 not whether ... but whether ... 的骨架。',
      'affected 是单个过去分词作后置定语；若换成从句则是 who are affected。'
    ],
    tags: ['表语从句', '插入语', '过去分词']
  },
  {
    id: 'ls-04',
    level: 'kaoyan',
    source: '仿真长难句 · 就业研究',
    en: 'Researchers who have spent years tracking the same group of workers argue that the skills most likely to survive automation are those that machines find hardest to imitate: judgment, persuasion and the ability to learn quickly.',
    zh: '多年追踪同一批工人的研究者认为，最有可能在自动化中存续的技能，是机器最难模仿的那些：判断力、说服力以及快速学习的能力。',
    parts: [
      { label: '主语 + 定语从句', text: 'Researchers who have spent years tracking ...' },
      { label: '谓语', text: 'argue' },
      { label: '宾语从句主干', text: 'that the skills ... are those ...' },
      { label: '后置定语', text: 'most likely to survive automation 修饰 the skills' },
      { label: '定语从句', text: 'that machines find hardest to imitate 修饰 those' },
      { label: '同位列举', text: 'judgment, persuasion and the ability to learn quickly' }
    ],
    points: [
      '三层嵌套：定语从句（Researchers）→ 宾语从句（argue that）→ 定语从句（those that）。',
      'most likely to survive 是形容词短语作后置定语，相当于 which are most likely to survive。',
      'those 指代 the skills，避免重复；冒号后的三项是对 those 的具体说明。'
    ],
    tags: ['定语从句', '宾语从句', '嵌套', '冒号列举']
  },
  {
    id: 'ls-05',
    level: 'cet6',
    source: '仿真长难句 · 信息社会',
    en: 'So accustomed have we become to instant answers that we rarely notice how much of our reasoning we have quietly handed over to search engines.',
    zh: '我们如此习惯于即时答案，以至于很少注意到自己已悄悄把多少推理交给了搜索引擎。',
    parts: [
      { label: '结果状语从句', text: 'So ... that ...' },
      { label: '倒装主句', text: 'So accustomed have we become —— 正常语序为 We have become so accustomed' },
      { label: '宾语从句', text: 'how much of our reasoning we have handed over to search engines' }
    ],
    points: [
      'so + 形容词置于句首时，主句要部分倒装：助动词 have 提到主语 we 之前。',
      'be accustomed to 中的 to 是介词，后面接名词或动名词。',
      'hand over sth to sb 表示“把……移交/交给”，此处是完成时的被动含义。'
    ],
    tags: ['倒装', '结果状语从句', '宾语从句']
  },
  {
    id: 'ls-06',
    level: 'kaoyan',
    source: '仿真长难句 · 学习方法',
    en: 'It is not the amount of time spent studying but the quality of attention brought to it that separates those who improve from those who merely repeat what they already know.',
    zh: '把进步者与只是重复已知内容的人区分开来的，不是学习时间的长短，而是投入其中的注意力质量。',
    parts: [
      { label: '强调句', text: 'It is ... that separates ...' },
      { label: '被强调部分', text: 'not the amount of time ... but the quality of attention ...' },
      { label: '后置定语', text: 'spent studying / brought to it 分别修饰 time 与 attention' },
      { label: '定语从句', text: 'who improve / who merely repeat ...' },
      { label: '宾语从句', text: 'what they already know 作 repeat 的宾语' }
    ],
    points: [
      '强调句 It is ... that ... 去掉后句子仍完整，可据此与主语从句区分。',
      'not A but B 并列两个名词短语，共同作被强调成分。',
      'separate A from B 表示“把 A 与 B 区分开”，A、B 分别是两个 those。'
    ],
    tags: ['强调句', 'not...but...', '定语从句']
  },
  {
    id: 'ls-07',
    level: 'cet6',
    source: '仿真长难句 · 政策影响',
    en: 'By the time the policy took effect, thousands of small businesses — many of them already operating on thin margins — had either cut staff or postponed the expansion they had planned for years.',
    zh: '到该政策生效时，数千家小企业——其中许多本就利润微薄——要么已经裁员，要么推迟了筹划多年的扩张计划。',
    parts: [
      { label: '时间状语从句', text: 'By the time the policy took effect' },
      { label: '主句', text: 'thousands of small businesses had either cut staff or postponed the expansion' },
      { label: '插入语（独立主格）', text: 'many of them already operating on thin margins' },
      { label: '定语从句', text: 'they had planned for years 修饰 the expansion，省略了关系词 that/which' }
    ],
    points: [
      'by the time 引导的从句用一般过去时，主句通常用过去完成时，表示“到那时已完成”。',
      'many of them operating ... 是独立主格结构：名词 + 现在分词，逻辑主语与主句不同。',
      'either ... or ... 连接两个过去分词短语，共用助动词 had。'
    ],
    tags: ['时间状语从句', '过去完成时', '独立主格']
  },
  {
    id: 'ls-08',
    level: 'kaoyan',
    source: '仿真长难句 · 行为研究',
    en: 'What makes the finding surprising is not that the participants lied, but that they lied in ways that were consistent with the image they wanted to project.',
    zh: '这一发现之所以令人惊讶，不在于参与者撒了谎，而在于他们撒谎的方式与自己想要塑造的形象相一致。',
    parts: [
      { label: '主语从句', text: 'What makes the finding surprising' },
      { label: '系动词', text: 'is' },
      { label: '并列表语从句', text: 'not that the participants lied, but that they lied in ways ...' },
      { label: '定语从句', text: 'that were consistent with the image 修饰 ways' },
      { label: '省略关系词的定语从句', text: 'they wanted to project 修饰 the image' }
    ],
    points: [
      'what 引导主语从句时，what 本身在从句中充当主语。',
      'in ways that ... 是方式状语，that 引导定语从句修饰 ways，不能换成 in which 以外的 what。',
      'be consistent with 表示“与……一致”，是态度题的高频短语。'
    ],
    tags: ['主语从句', '表语从句', '定语从句']
  },
  {
    id: 'ls-09',
    level: 'cet6',
    source: '仿真长难句 · 阅读评价',
    en: 'A book that claims to explain everything about a subject so complex is likely to be either superficial or dishonest, and in either case it deserves to be read with suspicion.',
    zh: '一本声称要把如此复杂学科的一切都解释清楚的书，很可能要么流于肤浅，要么并不诚实；无论哪种情况，它都值得带着怀疑去读。',
    parts: [
      { label: '主句', text: 'A book ... is likely to be either superficial or dishonest' },
      { label: '定语从句', text: 'that claims to explain everything about a subject so complex' },
      { label: '并列分句', text: 'and in either case it deserves to be read with suspicion' },
      { label: '状语', text: 'in either case 作条件/方式状语' }
    ],
    points: [
      'either ... or ... 连接两个形容词作表语，表示“要么……要么……”。',
      'so complex 是形容词短语后置修饰 a subject，相当于 which is so complex。',
      'deserve to be read 用不定式的被动式，主语 it 指 a book，逻辑上是被读。'
    ],
    tags: ['定语从句', 'either...or...', '被动不定式']
  },
  {
    id: 'ls-10',
    level: 'kaoyan',
    source: '仿真长难句 · 环境政策',
    en: 'Only when the costs of inaction become visible to ordinary people do governments find the political will to act on warnings scientists have issued for decades.',
    zh: '只有当不作为的代价对普通人变得显而易见时，政府才会拿出政治意愿，去落实科学家们数十年来发出的警告。',
    parts: [
      { label: '时间状语从句', text: 'Only when the costs of inaction become visible to ordinary people' },
      { label: '倒装主句', text: 'do governments find the political will' },
      { label: '不定式定语', text: 'to act on warnings 修饰 the will' },
      { label: '省略关系词的定语从句', text: 'scientists have issued for decades 修饰 warnings' }
    ],
    points: [
      'only + 状语（从句）置于句首时，主句部分倒装：do governments find。',
      'act on 表示“按照……行事、落实”，不要逐字译成“作用于”。',
      'the will to do sth 表示“做某事的意愿”，to do 作后置定语。'
    ],
    tags: ['倒装', '时间状语从句', '省略关系词']
  }
]

export const sentenceStats = {
  cet6: sentences.filter((s) => s.level === 'cet6').length,
  kaoyan: sentences.filter((s) => s.level === 'kaoyan').length,
  total: sentences.length
}