/**
 * 目标考试日期。所有时间都写成带 +08:00 偏移的 ISO 字符串，
 * 这样无论构建机处于哪个时区，倒计时都按北京时间计算。
 *
 * 官方日期公布后，只需要改这里的 target / startedAt 两行。
 */
export interface ExamTarget {
  id: string
  name: string
  short: string
  /** 考试开始时间（ISO 8601，含时区偏移） */
  target: string
  /** 备考周期起点，用于计算进度条 */
  startedAt: string
  note: string
}

export const exams: ExamTarget[] = [
  {
    id: 'cet6',
    name: '大学英语六级考试（CET-6）',
    short: '六级',
    target: '2026-12-12T09:00:00+08:00',
    startedAt: '2026-09-01T00:00:00+08:00',
    note: '2026 年下半年笔试，具体时间以准考证为准'
  },
  {
    id: 'kaoyan',
    name: '全国硕士研究生招生考试（初试）',
    short: '考研',
    target: '2026-12-19T08:30:00+08:00',
    startedAt: '2026-03-01T00:00:00+08:00',
    note: '2027 届考研初试，具体安排以研招网公告为准'
  }
]