export type SourceType = 'official' | 'community_recall' | 'simulated';

export type Subject = 'english' | 'math' | 'longword' | 'aptitude' | 'interview';

export type MathSubtype =
  | 'capacity'
  | 'percentage'
  | 'defect_rate'
  | 'average'
  | 'speed'
  | 'timezone'
  | 'xy_coord'
  | 'chart_reading';

export type ThemeMode = 'dark' | 'light';
export type SpellMode = 'type' | 'choice';
export type SessionMode = 'daily' | 'timed' | 'free' | 'review' | 'fullmock';
export type VocabDirection = 'en2zh' | 'zh2en';

export interface ChartSeries {
  name: string;
  values: (number | null)[];
}

export interface ChartData {
  type: 'bar' | 'line' | 'pie' | 'table';
  title?: string;
  labels: string[];
  series?: ChartSeries[];
  values?: (number | string | null)[];
  unit?: string;
}

export interface VocabItem {
  id: string;
  word: string;
  zh: string;
  pos: string;
  category: string;
  exampleEn: string;
  exampleZh: string;
  difficulty: number;
  isLongWord: boolean;
  sourceType: SourceType;
  sourceNote: string;
  officialNo?: number;
  exampleSourceType?: SourceType;
  outOfOfficialList?: boolean;
  alt?: string;
  chunks?: string;
  letterCount?: number;
}

export interface StaticMathQuestion {
  id: string;
  subtype: MathSubtype;
  subtypeLabel: string;
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  difficulty: number;
  sourceType: SourceType;
  sourceNote: string;
  chartData?: ChartData;
}

export interface DynamicParamInt {
  type: 'int';
  min: number;
  max: number;
  step: number;
}

export interface DynamicParamChoice {
  type: 'choice';
  values: (number | string)[];
}

export interface DynamicRule {
  id: string;
  subtype: MathSubtype;
  subtypeLabel?: string;
  difficulty: number;
  title?: string;
  template: string;
  params: Record<string, DynamicParamInt | DynamicParamChoice>;
  derived?: [string, string][];
  constraint: string;
  answer: { expr: string; format: 'int' | 'clock' | 'text'; unit?: string; thousands?: boolean };
  distractors: string[];
  explanation: string;
  chart?: { type: 'bar' | 'line' | 'pie' | 'table'; labels: string[]; values: string[]; unit?: string };
  sourceType: SourceType;
  sourceNote?: string;
}

export interface GeneratedMath {
  ruleId: string;
  subtype: MathSubtype;
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  difficulty: number;
  sourceType: SourceType;
  chartData?: ChartData;
}

export interface AptitudeQuestion {
  id: string;
  category: 'aptitude' | 'semiconductor' | string;
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  keyConcept: string;
  sourceType: SourceType;
  sourceNote: string;
}

export interface InterviewQuestion {
  id: string;
  role: 'supervisor' | 'hr' | string;
  topic: string;
  question: string;
  followUps: string[];
  evaluatorFocus: string;
  redFlags: string[];
  goodPoints: string[];
  sampleAnswer: string;
  requiresPersonalization: boolean;
  sourceType: SourceType;
  sourceNote: string;
}

export interface Dataset {
  meta: {
    title: string;
    counts: Record<string, unknown>;
    limitations: string[];
    sourceTypeDefinitions: Record<string, string>;
  };
  vocabulary: VocabItem[];
  mathTemplates: {
    subtypes: { id: MathSubtype; label: string; focus: string }[];
    staticQuestions: StaticMathQuestion[];
    dynamicRules: DynamicRule[];
  };
  aptitudeAndSemi: AptitudeQuestion[];
  interviewQuestions: InterviewQuestion[];
}

export interface Sm2State {
  interval: number;
  easeFactor: number;
  repetitions: number;
  nextReviewAt: number;
}

export interface VocabProgress {
  familiarity: number;
  seen: boolean;
  correct: number;
  wrong: number;
  sm2: Sm2State;
  lastWrongDirection?: VocabDirection;
}

export interface ItemProgress {
  correct: number;
  wrong: number;
  totalMs: number;
  attempts: number;
  sm2: Sm2State;
  errorTags: Record<string, number>;
  lastCorrect?: boolean;
  label?: string;
}

export interface SubtypeProgress {
  correct: number;
  wrong: number;
  totalMs: number;
  attempts: number;
}

export interface InterviewProgress {
  attempts: number;
  lastOverall: number;
  bestOverall: number;
  dimensionAvg: number[];
  lowFlags: Record<string, number>;
}

export interface Tally {
  correct: number;
  total: number;
  totalMs: number;
  scoreSum: number;
  scoreN: number;
}

export interface SessionQuestion {
  uid: string;
  bankId: string;
  subject: Subject;
  subtype?: MathSubtype;
  sourceType: SourceType;
  sourceNote: string;
  prompt: string;
  hint?: string;
  options?: string[];
  answerIndex?: number;
  explanation?: string;
  chartData?: ChartData;
  longWord?: string;
  chunks?: string;
  memorizeMs?: number;
  interviewId?: string;
  direction?: VocabDirection;
  keyConcept?: string;
  accept?: string[];
}

export interface SessionAnswer {
  questionId: string;
  subject: Subject;
  subtype?: string;
  correct: boolean;
  selectedIndex?: number;
  typed?: string;
  ms: number;
  errorTag?: string;
  sourceType: SourceType;
  interviewOverall?: number;
  interviewDims?: number[];
  committed?: boolean;
}

export interface ActiveSession {
  id: string;
  mode: SessionMode;
  cycle: number;
  day?: number;
  startedAt: number;
  deadlineAt?: number;
  questions: SessionQuestion[];
  index: number;
  answers: (SessionAnswer | null)[];
  dwellMs: number[];
  focusAt: number;
  memoryUnlockAt?: number;
}

export interface SectionScore {
  id: string;
  label: string;
  correct: number;
  total: number;
  score: number;
}

export interface AnalysisReport {
  overall: number;
  sections: SectionScore[];
  avgMs: number;
  targetMs: number;
  paceNote: string;
  weakSubtypes: { id: string; label: string; accuracy: number }[];
  repeatMistakes: { id: string; label: string; count: number }[];
  tomorrowPlan: string[];
  totalMs: number;
  mode: SessionMode;
  finishedAt: number;
}

export interface DayProgress {
  cycle: number;
  day: number;
  status: 'in_progress' | 'completed';
  startedAt: number;
  completedAt?: number;
  score?: number;
  analysis?: AnalysisReport;
}

export interface SessionSummary {
  id: string;
  mode: SessionMode | 'interview';
  ts: number;
  date: string;
  score: number;
  durationMs: number;
}

export interface TranscriptEntry {
  questionId: string;
  role: string;
  topic: string;
  turns: { prompt: string; answer: string }[];
  at: number;
}

export interface AppState {
  version: 1;
  theme: ThemeMode;
  spellMode: SpellMode;
  createdAt: number;
  currentCycle: number;
  currentDay: number;
  streak: number;
  lastActiveDate: string;
  practicedDates: string[];
  days: Record<string, DayProgress>;
  vocab: Record<string, VocabProgress>;
  items: Record<string, ItemProgress>;
  subtypes: Record<string, SubtypeProgress>;
  interviews: Record<string, InterviewProgress>;
  tallies: Record<Subject, Tally>;
  sessions: SessionSummary[];
  activeSession: ActiveSession | null;
  lastAnalysis: AnalysisReport | null;
  transcripts: TranscriptEntry[];
}

export interface SharePayload {
  type: 'tsmc-share';
  v: 1;
  at: number;
  cycle: number;
  day: number;
  streak: number;
  practicedDays: number;
  cycleCompletion: number;
  subjects: { id: Subject; label: string; accuracy: number | null }[];
  radar: number[];
  radarLabels: string[];
  trend7: { date: string; score: number | null }[];
  weak: string[];
  strong: string[];
  readiness: number;
  readinessNote: string;
  math: { id: string; label: string; accuracy: number | null }[];
  tomorrow: string[];
}

export interface SyncEnvelope {
  type: 'tsmc-sync';
  v: 1;
  state: AppState;
}

export interface DailyPlan {
  cycle: number;
  day: number;
  mode: SessionMode;
  questions: SessionQuestion[];
  reasons: string[];
}
