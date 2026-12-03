/** Opt-in only. Candidate records remain caller-owned and are never inserted into the prompt library. */
export interface ExampleCandidateInput {
  userAuthorized: boolean;
  projectId: string;
  originalIdea: string;
  approvedPlan: string;
  finalPrompt: string;
  model?: string;
  generationParameters?: Record<string, unknown>;
  evaluation?: string;
}
export function createExampleCandidate(input: ExampleCandidateInput) {
  if (input.userAuthorized !== true) throw Error('EXAMPLE_CANDIDATE_REQUIRES_USER_AUTHORIZATION');
  if (![input.projectId,input.originalIdea,input.approvedPlan,input.finalPrompt].every(value=>typeof value==='string'&&value.trim()))
    throw Error('EXAMPLE_CANDIDATE_MISSING_SOURCE');
  return Object.freeze({
    id: `candidate-${globalThis.crypto?.randomUUID?.() || Date.now().toString(36)}`,
    status: 'DRAFT' as const, sourceProjectId: input.projectId,
    originalIdea: input.originalIdea, approvedPlan: input.approvedPlan, finalPrompt: input.finalPrompt,
    model: input.model, generationParameters: input.generationParameters ? structuredClone(input.generationParameters) : undefined,
    evaluation: input.evaluation, userAuthorized: true as const,
    note: '私人候选内容不自动加入公共案例库；须人工审查并明确升级。',
  });
}
