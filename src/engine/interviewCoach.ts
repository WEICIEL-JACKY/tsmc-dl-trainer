import { TEMPLATE_NOTE } from '../data/constants';
import type { InterviewQuestion } from '../types';

export const DIMENSIONS = [
  { id: 'relevance', label: '切題度' },
  { id: 'logic', label: '邏輯表達' },
  { id: 'motivation', label: '轉職動機' },
  { id: 'stability', label: '穩定性' },
  { id: 'shift', label: '輪班意願' },
  { id: 'sop', label: 'SOP 與品質觀念' },
  { id: 'teamwork', label: '團隊合作' },
  { id: 'exception', label: '異常處理' },
  { id: 'evidence', label: '真實案例說服力' },
] as const;

export type DimensionId = (typeof DIMENSIONS)[number]['id'];

export interface DimensionScore {
  id: DimensionId;
  label: string;
  score: number;
  comment: string;
}

export interface InterviewFlag {
  id: string;
  label: string;
  detail: string;
}

export interface InterviewStrength {
  id: string;
  label: string;
  detail: string;
}

export interface InterviewEvaluation {
  dimensions: DimensionScore[];
  overall: number;
  flags: InterviewFlag[];
  strengths: InterviewStrength[];
  suggestions: string[];
  template: string;
  templateNote: string;
  followUps: string[];
  summary: string;
}

const FLAG_RULES: { id: string; re: RegExp; label: string; detail: string }[] = [
  {
    id: 'badmouth',
    re: /很爛|很差|受不了|被虧待|不公平|討厭|都是他|垃圾|排擠|亂搞|壓榨|抱怨|黑心|受氣/,
    label: '抱怨前雇主或他人',
    detail: '把「誰對不起我」改成「當時的困難、我做了什麼、我學到什麼」。責怪前公司會讓主管擔心你進團隊後的態度。',
  },
  {
    id: 'shift_hesitation',
    re: /不(太)?想.{0,8}(輪班|夜班|大夜)|(輪班|夜班|大夜).{0,10}不(太)?想|沒辦法.{0,8}(夜班|輪班)|只想上日班|家人.{0,4}反對|再考慮|夜班太累/,
    label: '輪班意願猶豫',
    detail: '請直接說明你接不接受含夜班的輪班。若已和家人談過，就講結論與臨時有事時怎麼請假，不要停在「再看看」。',
  },
  {
    id: 'salary',
    re: /薪水最重要|只在乎錢|只為了錢|分紅多少|加班費才|看錢決定/,
    label: '過度強調薪資',
    detail: '薪資可以理解，但不要把它講成唯一理由。先講長期穩定、願意守規矩學技術，待遇留給 HR 的薪水題再談。',
  },
  {
    id: 'leave_soon',
    re: /做幾個月|先做做看|有更好的就|騎驢找馬|暫時過渡|隨時離開|做不久/,
    label: '穩定性不足',
    detail: '主管最在意你會不會做一做就走。若你打算長期留，就明講；還沒想清楚就不要用「先做做看」。',
  },
  {
    id: 'refuse_sop',
    re: /SOP\s*太麻煩|不一定照規定|看心情做|自己覺得比較快就|規定可以跳過/,
    label: 'SOP 觀念薄弱',
    detail: '技術員的工作就是照步驟做。遇到規定不合理，先照做、再反映，不要在面試說自己會跳過流程。',
  },
  {
    id: 'invented_fab',
    re: /我(曾經|之前)?在(晶圓廠|無塵室|台積|半導體廠)(工作|做過|任職)|我有.{0,8}(晶圓廠|fab|無塵室)經驗/,
    label: '可能把沒做過的廠務說成做過',
    detail: '你的背景是會計與行政，沒有廠務經驗。請直接說願意從零學，不要把沒做過的事說成做過。',
  },
];

const STRENGTH_RULES: { id: string; re: RegExp; label: string; detail: string }[] = [
  {
    id: 'careful',
    re: /核對|對帳|明細|單據|小數點|數字|帳務|覆核|檢查/,
    label: '細心核對／數字敏感',
    detail: '這是會計與行政轉現場最有用的能力，記得配上一件你真的抓出差異的事。',
  },
  {
    id: 'sop',
    re: /SOP|sop|標準作業|流程|照步驟|依規定|照規定|品質/,
    label: 'SOP 紀律',
    detail: '你有把規定放在習慣裡。面試時講「先停、再確認、照步驟」會很加分。',
  },
  {
    id: 'stress',
    re: /壓力|趕工|結帳|月底|期限|同時處理|尖峰/,
    label: '抗壓',
    detail: '結帳與趕件的壓力，可以對應產線趕出貨，但要用你自己的真實時程，不要編數字。',
  },
  {
    id: 'cross',
    re: /跨部門|溝通|協調|同事|配合|現場人員|窗口/,
    label: '跨部門溝通',
    detail: '技術員天天要跟同班、上一班和工程窗口對訊息，這段經驗可以直接連過去。',
  },
  {
    id: 'shift_yes',
    re: /接受輪班|可以輪班|願意輪班|配合輪班|夜班沒問題|包含夜班|可以上夜班|四班二輪|家人支持/,
    label: '輪班意願明確',
    detail: '你已經把輪班講成決定，而不是還在考慮。這是製造現場很在意的一句話。',
  },
  {
    id: 'honest_zero',
    re: /沒有(廠務|晶圓|半導體|無塵室).{0,6}經驗/,
    label: '誠實說明沒有廠務經驗',
    detail: '轉職者沒有廠務經驗是正常的。重點是你接得下輪班、守得住 SOP、待得久。',
  },
];

function clampScore(n: number): number {
  return Math.max(0, Math.min(10, Math.round(n)));
}

function commentFor(label: string, score: number): string {
  if (score >= 8) return `${label}講得清楚，主管聽得懂你的立場。`;
  if (score >= 6) return `${label}有帶到，若再補一件自己的真實例子會更穩。`;
  if (score >= 4) return `${label}還偏弱，請用「一句結論、一件真事、以後怎麼做」重講。`;
  return `${label}幾乎沒有回答到，下一輪請正面回答這個點。`;
}

function countHits(text: string, pattern: RegExp): number {
  const flags = pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`;
  const re = new RegExp(pattern.source, flags);
  return text.match(re)?.length ?? 0;
}

export function pickFollowUps(question: InterviewQuestion, flags: InterviewFlag[]): string[] {
  const extra: string[] = [];
  if (flags.some((flag) => flag.id === 'badmouth')) {
    extra.push('如果主管追問前一份工作的不愉快，你會怎麼把回答拉回自己的處理方式，而不是責怪別人？請用真實經歷。');
  }
  if (flags.some((flag) => flag.id === 'shift_hesitation')) {
    extra.push('若班表包含夜班，你是否接受？請說明你和家人討論後的安排，不要只說再看看。');
  }
  if (flags.some((flag) => flag.id === 'vague')) {
    extra.push('請補一個你親自處理過的例子：當時的情況、你做的動作、最後的結果。用真實經歷，不要編造。');
  }
  const merged = [...extra, ...question.followUps];
  const unique: string[] = [];
  for (const item of merged) {
    if (!unique.includes(item)) unique.push(item);
    if (unique.length >= 3) break;
  }
  return unique.slice(0, 3);
}

export function evaluateInterview(question: InterviewQuestion, answer: string): InterviewEvaluation {
  const text = answer.trim();
  const length = text.length;
  const flags: InterviewFlag[] = [];

  for (const rule of FLAG_RULES) {
    if (rule.re.test(text)) flags.push({ id: rule.id, label: rule.label, detail: rule.detail });
  }
  const vague =
    length < 18 ||
    /^(還好|不知道|沒意見|都可以|看情況|嗯+|好|無|沒有)[。.!！]?$/.test(text) ||
    (length < 36 && /還好|不知道|看情況|都可以/.test(text));
  if (vague) {
    flags.push({
      id: 'vague',
      label: '回答過短或空泛',
      detail: '少於具體內容時，主管無法判斷你是不是適合現場。請講一件真事，並說出你的決定。',
    });
  }

  let base = 1;
  if (length >= 120) base = 7;
  else if (length >= 70) base = 6;
  else if (length >= 36) base = 5;
  else if (length >= 18) base = 3;

  const scores: Record<DimensionId, number> = {
    relevance: base,
    logic: base,
    motivation: base,
    stability: base,
    shift: base,
    sop: base,
    teamwork: base,
    exception: base,
    evidence: base,
  };

  const topicBlob = `${question.topic} ${question.question} ${question.evaluatorFocus}`;
  const topicTokens = Array.from(
    new Set(
      (topicBlob.match(/[\u4e00-\u9fff]{2,}/g) ?? []).filter(
        (token) => !['請問', '可以', '什麼', '怎麼', '一個', '我們', '你們', '自己', '這個', '是否'].includes(token),
      ),
    ),
  ).slice(0, 12);
  const topicHits = topicTokens.filter((token) => text.includes(token)).length;
  if (topicHits >= 1) scores.relevance += 2;
  else if (length < 40) scores.relevance -= 2;

  const structureHits = countHits(text, /因為|所以|首先|接著|最後|第一|第二|再來|如果|會先|然後/);
  scores.logic += Math.min(3, structureHits);
  const sentences = text.split(/[。！？]/).filter((part) => part.trim().length > 0);
  if (sentences.length >= 2) scores.logic += 1;

  if (/長期|穩定|學習|從零|技術員|製造|制度|成長|想轉/.test(text)) scores.motivation += 2;
  if (/薪水最重要|只為了錢|只在乎錢/.test(text)) scores.motivation -= 3;

  if (/長期|穩定|不會馬上離|持續|做下去|留在/.test(text)) scores.stability += 2;
  if (/做幾個月|先做做看|有更好的就|過渡|隨時離開/.test(text)) scores.stability -= 4;
  if (/家人支持|已和家人|跟家人討論/.test(text)) scores.stability += 1;

  if (/接受輪班|可以輪班|願意輪班|配合輪班|夜班沒問題|包含夜班|可以上夜班|四班/.test(text)) scores.shift += 3;
  if (FLAG_RULES[1].re.test(text)) scores.shift -= 4;

  if (/SOP|sop|流程|步驟|標準|照規定|依規定|品質|核對/.test(text)) scores.sop += 2;
  if (/異常|回報|停下|停下來|先停|確認|組長|處理|檢查/.test(text)) scores.exception += 2;
  if (/跨部門|同事|配合|溝通|協調|團隊|一起/.test(text)) scores.teamwork += 2;

  if (/有一次|例如|當時|結果|後來|核對|單據|\d/.test(text)) scores.evidence += 2;
  if (length >= 80 && /我/.test(text)) scores.evidence += 1;
  if (vague) {
    scores.evidence -= 3;
    scores.logic -= 2;
    scores.relevance -= 1;
  }
  if (flags.some((flag) => flag.id === 'badmouth')) {
    scores.stability -= 3;
    scores.teamwork -= 2;
    scores.relevance -= 1;
  }
  if (flags.some((flag) => flag.id === 'salary')) scores.motivation -= 2;
  if (flags.some((flag) => flag.id === 'leave_soon')) scores.stability -= 2;
  if (flags.some((flag) => flag.id === 'invented_fab')) {
    scores.evidence -= 4;
    scores.relevance -= 2;
  }
  if (/沒有(廠務|晶圓|半導體|無塵室).{0,8}經驗/.test(text) && /願意|從零|可以學|想學|會學/.test(text)) {
    scores.motivation += 1;
    scores.evidence += 1;
  }

  const strengths = STRENGTH_RULES.filter((rule) => rule.re.test(text)).map((rule) => ({
    id: rule.id,
    label: rule.label,
    detail: rule.detail,
  }));

  const dimensions: DimensionScore[] = DIMENSIONS.map((dim) => {
    const score = clampScore(scores[dim.id]);
    return { id: dim.id, label: dim.label, score, comment: commentFor(dim.label, score) };
  });
  const overall = Math.round((dimensions.reduce((sum, dim) => sum + dim.score, 0) / dimensions.length) * 10) / 10;
  const lowest = [...dimensions].sort((a, b) => a.score - b.score)[0];

  const suggestions = [
    '結構先固定：一句話回答問題，再講一件你自己的真實經歷，最後說進現場你會怎麼做。',
    strengths[0]
      ? `你已經帶到「${strengths[0].label}」。下一句補上當時的單據、數字或你實際採取的步驟，讓主管知道這是你的習慣，不要另編故事。`
      : '把會計與行政做過的事連到技術員：細心核對、對數字敏感、照流程、扛結帳壓力、跨部門溝通。只用你真的做過的事。',
    flags[0]
      ? `先處理「${flags[0].label}」：${flags[0].detail}`
      : `這則回答最弱的是「${lowest.label}」。${lowest.comment}`,
  ];

  let summary = '這則回答還不能直接用在面試。先看紅旗，再用自己的話重答一次。';
  if (overall >= 8) summary = '這則回答已經有面試的樣子。把例子收短、收具體，正式面試時就按這個結構講。';
  else if (overall >= 6) summary = '方向對了，但還不夠讓主管放心。把立場講死，並補一件真實例子。';
  else if (overall >= 4) summary = '回答還太含糊。主管多半會繼續追問，請先給結論再補過程。';

  return {
    dimensions,
    overall,
    flags,
    strengths,
    suggestions,
    template: question.sampleAnswer,
    templateNote: TEMPLATE_NOTE,
    followUps: pickFollowUps(question, flags),
    summary,
  };
}
