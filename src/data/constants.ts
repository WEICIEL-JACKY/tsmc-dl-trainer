import type { MathSubtype, SourceType, Subject } from '../types';

export const SOURCE_LABEL: Record<SourceType, string> = {
  official: '官方參考資料',
  community_recall: '公開面試回憶',
  simulated: '系統自編模擬',
};

export const SUBJECT_LABEL: Record<Subject, string> = {
  english: '英文選擇',
  math: '數學應用',
  longword: '長字記憶',
  aptitude: '適性與半導體',
  interview: '面試表達',
};

export const MATH_SUBTYPES: { id: MathSubtype; label: string }[] = [
  { id: 'capacity', label: '產能計算' },
  { id: 'percentage', label: '百分比' },
  { id: 'defect_rate', label: '不良率' },
  { id: 'average', label: '平均數' },
  { id: 'speed', label: '速率' },
  { id: 'timezone', label: '時差' },
  { id: 'xy_coord', label: 'XY座標' },
  { id: 'chart_reading', label: '圖表判讀' },
];

export const SUBTYPE_LABEL: Record<MathSubtype, string> = MATH_SUBTYPES.reduce(
  (acc, item) => {
    acc[item.id] = item.label;
    return acc;
  },
  {} as Record<MathSubtype, string>,
);

export const CATEGORY_LABEL: Record<string, string> = {
  workplace: '職場',
  process: '製程',
  it: '資訊',
  general: '一般',
  equipment: '設備',
  quality: '品質',
  safety: '安全',
  long_word: '超長單字',
};

export const DISCLAIMER = '本系統為個人應徵練習與學習追蹤工具，非台積電官方網站或官方測驗。';

export const READINESS_DISCLAIMER = '本指標為系統內部練習評估，非官方錄取機率。';

export const TEMPLATE_NOTE = '範本參考，請換成自己的真實經歷';

export const STORAGE_KEY = 'tsmc-dl-trainer-v1';
export const THEME_KEY = 'tsmc-dl-trainer-theme';

export const SUBJECTS: Subject[] = ['english', 'math', 'longword', 'aptitude', 'interview'];

export function sourceLabel(source: SourceType): string {
  return SOURCE_LABEL[source];
}

export function itemKey(subject: string, id: string): string {
  return `${subject}:${id}`;
}

export function dayKey(cycle: number, day: number): string {
  return `${cycle}-${day}`;
}
