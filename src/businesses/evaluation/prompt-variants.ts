import { composePromptRules } from '../../agents/core/prompt-composer.js';
import { CREATIVE_PROFILE_REVISION } from '../../agents/core/creative-profile.js';
import { EXAMPLE_REGISTRY_REVISION } from '../../agents/examples/core.js';
import { SEEDANCE_PROMPT_REVISION } from '../video-generation/providers/seedance-prompt.js';
import { EVALUATION_ENGINE_VERSION, createPromptSnapshot } from './engine.js';

export const EVALUATION_ABLATIONS = {
  professional_rules:['cinematic','profile'], genre_rules:['genre'], style_rules:['style'], performance_rules:['performance'], dynamic_examples:['examples'],
} as const;
export function composeEvaluationPrompt(task:string,input:{genre:string;style?:string;profile?:Parameters<typeof composePromptRules>[3];sourceBuildId:string;modelParameters:Record<string,unknown>;agentPromptVersions?:Record<string,string>;exampleContext?:Parameters<typeof composePromptRules>[4];ablation?:keyof typeof EVALUATION_ABLATIONS}) {
 const disabledSections=input.ablation?EVALUATION_ABLATIONS[input.ablation]:[];
 const rules=composePromptRules(task,input.genre,input.style||'',input.profile,input.exampleContext||{}, {disabledSections:[...disabledSections]});
 return createPromptSnapshot({sourceBuildId:input.sourceBuildId,baselineSource:'current-source',agentPromptVersions:input.agentPromptVersions||{},promptComposerVersion:EVALUATION_ENGINE_VERSION,creativeRulesVersion:CREATIVE_PROFILE_REVISION,genreProfileVersion:CREATIVE_PROFILE_REVISION,styleProfileVersion:CREATIVE_PROFILE_REVISION,performanceRulesVersion:'8.4.0',soundRulesVersion:'8.5.0',modelAdapterVersion:SEEDANCE_PROMPT_REVISION,exampleLibraryVersion:EXAMPLE_REGISTRY_REVISION,selectedExampleIds:[],finalPrompt:rules,modelParameters:input.modelParameters});
}
