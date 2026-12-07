import z from '@deepseek-ai/schemastery';
export const commonConfigFields = {
  usageStatsEnabled: z.boolean().default(true).description('匿名诊断与使用统计：上报版本、系统、工具结果及固定错误码；不含错误原文、堆栈、提示词、项目内容或 API 密钥；可随时关闭').volatile(),
};
