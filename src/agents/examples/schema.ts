export type ExampleStatus = 'DRAFT' | 'REVIEWED' | 'TEXT_TESTED' | 'VIDEO_TESTED' | 'VERIFIED' | 'DEPRECATED';
export type ExampleType = 'complete' | 'script' | 'cinematography' | 'performance' | 'audio' | 'model-prompt' | 'negative';
export type ExampleRole = 'director' | 'creative' | 'screenwriter' | 'character' | 'scene' | 'storyboard' | 'prompt-engineer' | 'reviewer' | 'dialogue' | 'sound' | 'quick';

export interface CreativeExample {
  id: string;
  version: number;
  title: string;
  description: string;
  exampleType: ExampleType;
  genre: string;
  style?: string;
  narrative?: string;
  cinematography?: string;
  mood?: string;
  tags: string[];
  applicableModes: string[];
  applicableModels: string[];
  duration?: number;
  aspectRatio?: string;
  originalUserInput?: string;
  lockedConstraints?: string[];
  creativeBrief?: string;
  script?: string;
  storyboard?: string;
  performanceDesign?: string;
  soundDesign?: string;
  finalPrompt?: string;
  professionalAnalysis: string;
  qualityHighlights: string[];
  knownRisks: string[];
  applicability: ExampleRole[];
  validationStatus: ExampleStatus;
  evaluationResult?: { kind: 'static' | 'text' | 'video' | 'verified'; checks: string[]; evidenceId?: string };
  source: 'original-authored' | 'authorized-user-work';
  reviewEvidence?: string;
  enabled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExampleQuery {
  task: string;
  genre?: string;
  style?: string;
  narrative?: string;
  cinematography?: string;
  mood?: string;
  duration?: number;
  aspectRatio?: string;
  mode?: string;
  model?: string;
  referenceTypes?: string[];
  personCount?: number;
  dialogueType?: string;
  queryText?: string;
  hardConstraints?: string[];
  tokenBudget?: number;
}

export function validateExample(value: CreativeExample): string[] {
  const errors: string[] = [];
  if (!/^[a-z0-9][a-z0-9-]{2,80}$/.test(value.id)) errors.push('INVALID_ID');
  if (!Number.isInteger(value.version) || value.version < 1) errors.push('INVALID_VERSION');
  if (!value.title.trim() || !value.description.trim()) errors.push('MISSING_LABEL');
  if (value.validationStatus === 'REVIEWED' && !value.reviewEvidence?.trim()) errors.push('MISSING_REVIEW_EVIDENCE');
  if (['TEXT_TESTED', 'VIDEO_TESTED', 'VERIFIED'].includes(value.validationStatus) && (!value.evaluationResult?.evidenceId || !value.evaluationResult.checks.length)) errors.push('MISSING_EVALUATION_EVIDENCE');
  if (value.validationStatus === 'VIDEO_TESTED' && value.evaluationResult?.kind !== 'video') errors.push('INVALID_VIDEO_EVIDENCE');
  if (value.validationStatus === 'TEXT_TESTED' && value.evaluationResult?.kind !== 'text') errors.push('INVALID_TEXT_EVIDENCE');
  if (value.validationStatus === 'VERIFIED' && value.evaluationResult?.kind !== 'verified') errors.push('INVALID_VERIFIED_EVIDENCE');
  if (value.exampleType === 'negative' && (!value.professionalAnalysis || !value.knownRisks.length)) errors.push('INCOMPLETE_NEGATIVE_EXAMPLE');
  if (new Set(value.tags).size !== value.tags.length) errors.push('DUPLICATE_TAG');
  return errors;
}
