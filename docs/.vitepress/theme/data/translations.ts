/**
 * 双向翻译练习库。zh-en 用于汉译英，en-zh 用于英译汉。
 * reference 是参考译文而非唯一答案，页面会按词/字对比给出相似度。
 */
export type Direction = 'zh-en' | 'en-zh'

export interface TranslationItem {
  id: string
  direction: Direction
  level: 'cet6' | 'kaoyan'
  source: string
  reference: string
  notes: string[]
}

export const translations: TranslationItem[] = [
  // ---------- 汉译英 ----------
  {
    id: 'zh-en-01',
    direction: 'zh-en',
    level: 'cet6',
    source: '春节是中国最重要的传统节日，家人无论相隔多远，都会设法在这一天团聚。',
    reference:
      'The Spring Festival is the most important traditional festival in China; no matter how far apart they are, family members will find a way to reunite on this day.',
    notes: [
      '“无论相隔多远”可译为 no matter how far apart they are，也可用 however far apart。',
      '“设法”用 find a way to，比 try to 更贴近“想尽办法”的语气。',
      '两个分句之间用分号连接，避免 run-on sentence。'
    ]
  },
  {
    id: 'zh-en-02',
    direction: 'zh-en',
    level: 'kaoyan',
    source: '随着人工智能的普及，如何在提高效率的同时保护个人隐私，已成为社会关注的焦点。',
    reference:
      'With the spread of artificial intelligence, how to protect personal privacy while improving efficiency has become a focus of public concern.',
    notes: [
      '“随着……”用 With + 名词短语作伴随状语，比 as 从句更简洁。',
      '“如何……”是疑问词 + 不定式，整体作主语，谓语用单数 has。',
      'while 表示“与此同时”，连接两个动名词短语，前后结构需对称。'
    ]
  },
  {
    id: 'zh-en-03',
    direction: 'zh-en',
    level: 'cet6',
    source: '这座古镇已有八百多年历史，青石板街道和木质民居至今保存完好。',
    reference:
      'The ancient town, with a history of more than 800 years, still retains its well-preserved flagstone streets and wooden houses.',
    notes: [
      '中文的“有……历史”可处理为 with a history of 作插入语，避免两个并列谓语。',
      '“保存完好”可用 well-preserved 作前置定语，比从句更紧凑。',
      '“青石板”译为 flagstone，属于文化负载词，平时可积累。'
    ]
  },
  {
    id: 'zh-en-04',
    direction: 'zh-en',
    level: 'kaoyan',
    source: '读书的意义不仅在于获取知识，更在于学会独立思考、明辨是非。',
    reference:
      'The value of reading lies not only in acquiring knowledge, but also in learning to think independently and to tell right from wrong.',
    notes: [
      'not only ... but also ... 连接两个 in 短语，保持结构对称。',
      '“明辨是非”是固定表达 tell right from wrong，不宜逐字翻译。',
      '“意义”在此处用 value 比 meaning 更自然。'
    ]
  },
  {
    id: 'zh-en-05',
    direction: 'zh-en',
    level: 'kaoyan',
    source: '面对气候变化，任何国家都无法独善其身，只有加强合作才能实现可持续发展。',
    reference:
      'In the face of climate change, no country can manage on its own; only through closer cooperation can sustainable development be achieved.',
    notes: [
      '“独善其身”意译为 manage on its own，直译会让人费解。',
      'only + 介词短语置于句首，主句用部分倒装 can sustainable development be achieved。',
      '“实现可持续发展”也可写成 achieve sustainable development，注意主被动一致。'
    ]
  },
  {
    id: 'zh-en-06',
    direction: 'zh-en',
    level: 'cet6',
    source: '许多年轻人在选择职业时，越来越看重工作与个人兴趣是否契合。',
    reference:
      'When choosing a career, many young people increasingly value whether the job matches their personal interests.',
    notes: [
      'When choosing a career 是“连词 + 现在分词”，逻辑主语须与主句一致。',
      '“是否契合”用 whether 引导的宾语从句作 value 的宾语。',
      'increasingly 位置放在实义动词之前，助动词之后。'
    ]
  },

  // ---------- 英译汉 ----------
  {
    id: 'en-zh-01',
    direction: 'en-zh',
    level: 'kaoyan',
    source: 'The value of a liberal education lies not in the facts it supplies, but in the habits of mind it cultivates.',
    reference:
      '通识教育的价值不在于它提供了多少事实，而在于它培养了多少思维习惯。',
    notes: [
      'not in ... but in ... 要译出“不在于……而在于……”的对照。',
      'it supplies / it cultivates 是省略关系词的定语从句，翻译时前置成“它所提供的”。',
      'the habits of mind 译为“思维习惯”，比“心灵的习惯”更符合汉语表达。'
    ]
  },
  {
    id: 'en-zh-02',
    direction: 'en-zh',
    level: 'cet6',
    source: 'What we call luck is often the moment when preparation meets an opportunity that others failed to notice.',
    reference:
      '我们所谓的运气，往往只是准备与机会相遇的那一刻——而那个机会，别人并没有注意到。',
    notes: [
      'What we call luck 是主语从句，可译为“我们所谓的运气”。',
      'when 引导定语从句修饰 moment，翻译时拆成“……的那一刻”。',
      'that others failed to notice 修饰 opportunity，汉语习惯后置说明，可用破折号衔接。'
    ]
  },
  {
    id: 'en-zh-03',
    direction: 'en-zh',
    level: 'kaoyan',
    source: 'A society that measures success only by income will eventually find that it has priced curiosity out of existence.',
    reference:
      '一个只用收入衡量成功的社会，最终会发现：好奇心已经被它标上了过高的价格，以至于无处容身。',
    notes: [
      'measure ... by ... 表示“以……衡量”，是常见搭配。',
      'price sth out of existence 字面是“定价过高使其消失”，需意译出因果。',
      'that it has priced ... 是 find 的宾语从句，翻译时可加冒号引出结论。'
    ]
  },
  {
    id: 'en-zh-04',
    direction: 'en-zh',
    level: 'cet6',
    source: 'The most effective way to learn a language is not to memorize rules but to use it, badly at first, until it becomes a tool rather than a subject.',
    reference:
      '学一门语言最有效的方法不是背规则，而是去使用它——一开始用得很糟也没关系——直到它变成工具，而不是一门科目。',
    notes: [
      'not to ... but to ... 连接两个不定式作表语，保持对称。',
      'badly at first 是插入状语，翻译时单独成句更自然。',
      'rather than 在此表示“而不是”，前后同为名词，注意译文的对照关系。'
    ]
  },
  {
    id: 'en-zh-05',
    direction: 'en-zh',
    level: 'kaoyan',
    source: 'Technology has changed the speed at which information travels, but not the patience required to understand it.',
    reference:
      '技术改变了信息传播的速度，却没有改变理解信息所需的耐心。',
    notes: [
      'at which information travels 是“介词 + which”引导的定语从句，修饰 speed。',
      'required to understand it 是过去分词短语后置定语，修饰 patience。',
      'but not 后省略了 has changed，翻译时补出“没有改变”。'
    ]
  },
  {
    id: 'en-zh-06',
    direction: 'en-zh',
    level: 'kaoyan',
    source: 'Institutions survive not because they never make mistakes, but because they are able to correct them before they become fatal.',
    reference:
      '机构之所以能够存续，不是因为它们从不犯错，而是因为它们能在错误变得致命之前纠正它。',
    notes: [
      'not because ... but because ... 是原因状语的并列，译为“不是因为……而是因为……”。',
      'survive 在这里是不及物动词，意为“存续、存活”。',
      'before they become fatal 中的 they 指 mistakes，翻译时需还原指代。'
    ]
  }
]

export const translationStats = {
  'zh-en': translations.filter((t) => t.direction === 'zh-en').length,
  'en-zh': translations.filter((t) => t.direction === 'en-zh').length,
  total: translations.length
}