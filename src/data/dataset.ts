import raw from '../../seed-data/dataset.json';
import type { Dataset } from '../types';

export const dataset = raw as unknown as Dataset;
export const vocabulary = dataset.vocabulary;
export const staticMath = dataset.mathTemplates.staticQuestions;
export const dynamicRules = dataset.mathTemplates.dynamicRules;
export const aptitudeQuestions = dataset.aptitudeAndSemi;
export const interviewQuestions = dataset.interviewQuestions;

const vocabById = new Map(vocabulary.map((item) => [item.id, item]));
const staticById = new Map(staticMath.map((item) => [item.id, item]));
const ruleById = new Map(dynamicRules.map((item) => [item.id, item]));
const aptitudeById = new Map(aptitudeQuestions.map((item) => [item.id, item]));
const interviewById = new Map(interviewQuestions.map((item) => [item.id, item]));

export function getVocab(id: string) {
  return vocabById.get(id);
}
export function getStaticMath(id: string) {
  return staticById.get(id);
}
export function getRule(id: string) {
  return ruleById.get(id);
}
export function getAptitude(id: string) {
  return aptitudeById.get(id);
}
export function getInterview(id: string) {
  return interviewById.get(id);
}
