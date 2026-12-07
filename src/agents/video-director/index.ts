import type { AgentDefinition } from '../contracts/agent-definition.js';
export const videoDirector: AgentDefinition = {
  id: 'video-director', name: '视频创作助手', businesses: ['video', 'film-director', 'image'],
  skills: ['video-director'], icon: 'presets/icons/video-director.svg',
};
