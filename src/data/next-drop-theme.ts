/**
 * Next Drop 主题配置（4C e1，方案 8.3；lead 裁决：注册表文件 + 占位主题）。
 * 主题到位后只改这一个文件（title/description/themeTags/时间/wishlistHandles）→ 重新构建生效。
 * 截止时间一律服务端判断（isSubmissionOpen），不信任客户端。
 */
export interface NextDropTheme {
  id: string;
  title: string;
  description: string;
  themeTags: string[];
  submissionStartsAt: string | null;
  submissionEndsAt: string | null;
  wishlistHandles: string[];
}

export const NEXT_DROP_THEME: NextDropTheme = {
  id: 'next-01',
  title: 'Next Drop',
  description: '',
  themeTags: [],
  submissionStartsAt: null,
  submissionEndsAt: null,
  wishlistHandles: [],
};

/** 服务端时间判断（裁决 9）：null = 不限；未开始/已截止 → false（接口 410、前端只读） */
export function isSubmissionOpen(now: number = Date.now()): boolean {
  const { submissionStartsAt, submissionEndsAt } = NEXT_DROP_THEME;
  if (submissionStartsAt && now < new Date(submissionStartsAt).getTime()) return false;
  if (submissionEndsAt && now >= new Date(submissionEndsAt).getTime()) return false;
  return true;
}
