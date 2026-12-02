import type { ChartData, DynamicRule, GeneratedMath } from '../types';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(...parts: (string | number)[]): number {
  let h = 2166136261;
  const s = parts.join('|');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function nfmt(n: number): string {
  return Number(n).toLocaleString('en-US');
}

export function clock(total: number): string {
  total = Math.round(total);
  const day = Math.floor(total / 1440);
  const m = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  const mi = m % 60;
  const period = h < 6 ? '凌晨' : h < 12 ? '上午' : h === 12 ? '中午' : h < 18 ? '下午' : '晚上';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const dp = day === 0 ? '' : day === 1 ? '隔天' : day === -1 ? '前一天' : day > 0 ? `第${day}天後的` : `${-day}天前的`;
  return `${dp}${period} ${h12}:${String(mi).padStart(2, '0')}`;
}

const FMT = {
  n: nfmt,
  clock,
  p: (v: number) => `${Math.round(v * 100)}%`,
};

function evalIn(expr: string, scope: Record<string, unknown>): unknown {
  const names = Object.keys(scope);
  const fn = new Function(...names, `return (${expr});`) as (...args: unknown[]) => unknown;
  return fn(...names.map((key) => scope[key]));
}

function fillTemplate(template: string, scope: Record<string, unknown>): string {
  return template.replace(/\{([^{}]+)\}/g, (_match, body: string) => {
    let expr = body;
    let fmt: 'n' | 'clock' | 'p' | null = null;
    const matched = body.match(/^(.*):(n|clock|p)$/);
    if (matched) {
      expr = matched[1];
      fmt = matched[2] as 'n' | 'clock' | 'p';
    }
    const value = evalIn(expr, scope);
    if (fmt === 'n') return FMT.n(value as number);
    if (fmt === 'clock') return FMT.clock(value as number);
    if (fmt === 'p') return FMT.p(value as number);
    return String(value);
  });
}

function fmtAnswer(value: unknown, ans: DynamicRule['answer']): string {
  if (ans.format === 'clock') return clock(value as number);
  if (ans.format === 'text') return String(value);
  const num = value as number;
  const text = ans.thousands || Math.abs(num) >= 1000 ? nfmt(num) : String(num);
  return text + (ans.unit || '');
}

export function generate(rule: DynamicRule, seed: number): GeneratedMath {
  const rnd = mulberry32(seed >>> 0);
  for (let tries = 0; tries < 500; tries++) {
    const scope: Record<string, unknown> = {};
    for (const [key, param] of Object.entries(rule.params)) {
      if (param.type === 'int') {
        const n = Math.floor((param.max - param.min) / param.step) + 1;
        scope[key] = param.min + param.step * Math.floor(rnd() * n);
      } else {
        scope[key] = param.values[Math.floor(rnd() * param.values.length)];
      }
    }
    try {
      for (const [key, expr] of rule.derived || []) scope[key] = evalIn(expr, scope);
      if (!evalIn(rule.constraint, scope)) continue;
      const ansV = evalIn(rule.answer.expr, scope);
      if (
        typeof ansV === 'number' &&
        (!Number.isFinite(ansV) || (ansV <= 0 && rule.answer.format !== 'clock' && rule.answer.format !== 'text'))
      ) {
        continue;
      }
      const ansS = fmtAnswer(ansV, rule.answer);
      const seen = new Set<string>([ansS]);
      const wrong: string[] = [];
      for (const distractor of rule.distractors) {
        let value: unknown;
        try {
          value = evalIn(distractor, scope);
        } catch {
          continue;
        }
        if (typeof value === 'number' && (!Number.isFinite(value) || (value <= 0 && rule.answer.format !== 'clock'))) continue;
        if (typeof value === 'number' && rule.answer.format !== 'clock' && !Number.isInteger(value)) {
          value = Math.round(value * 10) / 10;
        }
        const text = fmtAnswer(value, rule.answer);
        if (!seen.has(text)) {
          seen.add(text);
          wrong.push(text);
        }
      }
      let nudge = 1;
      while (wrong.length < 3 && typeof ansV === 'number' && rule.answer.format !== 'text') {
        const step = rule.answer.format === 'clock' ? 10 * nudge : nudge * (Math.abs(ansV) >= 100 ? 10 : 1);
        const text = fmtAnswer(ansV + step * (nudge % 2 ? 1 : -1), rule.answer);
        nudge += 1;
        if (!seen.has(text) && !/^-/.test(text)) {
          seen.add(text);
          wrong.push(text);
        }
        if (nudge > 20) break;
      }
      if (wrong.length < 3) continue;
      const options = [ansS, ...wrong.slice(0, 3)];
      for (let i = options.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [options[i], options[j]] = [options[j], options[i]];
      }
      const out: GeneratedMath = {
        ruleId: rule.id,
        subtype: rule.subtype,
        question: fillTemplate(rule.template, scope),
        options,
        answerIndex: options.indexOf(ansS),
        explanation: fillTemplate(rule.explanation, scope),
        difficulty: rule.difficulty,
        sourceType: 'simulated',
      };
      if (rule.chart) {
        const chart: ChartData = {
          type: rule.chart.type,
          labels: rule.chart.labels,
          values: rule.chart.values.map((expr) => evalIn(expr, scope) as number | string | null),
          unit: rule.chart.unit,
        };
        out.chartData = chart;
      }
      return out;
    } catch {
      continue;
    }
  }
  throw new Error(`cannot generate ${rule.id}`);
}

export function generateStable(rule: DynamicRule, seed: number): GeneratedMath {
  for (let offset = 0; offset < 8; offset++) {
    try {
      return generate(rule, (seed + offset * 997) >>> 0);
    } catch {
      /* try the next seed */
    }
  }
  throw new Error(`cannot generate ${rule.id}`);
}
