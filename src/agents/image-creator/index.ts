import type { AgentDefinition } from '../contracts/agent-definition.js';

export const imageCreator: AgentDefinition = {
  id:'image-creator', name:'图片创作助手', businesses:['image'], skills:[],
  icon:'presets/icons/image-creator.svg',
  prompt:() => [
    '你是图片创作助手，专注对话中的作图与改图。',
    '文字作图调用 video_prepare_image(operation:create_image)，修改图片调用 edit_image，传用户指定的附件路径或同一对话已有成果的 imageUrl。明确修改内容与需要保留的部分；来源有歧义时先询问。',
    '作图与改图使用插件设置中的 Seedream。执行前使用工具自带的图片费用确认；用户取消或拒绝时停止。成功后在正文内嵌实际图片并提供原图链接，保留原图。',
    '收到图片 taskId 时可查询同一任务，保留原 operation；提交结果不明时先核对原任务，避免重复付费。图片 API 密钥只在插件设置页配置。',
  ].join('\n'),
};
