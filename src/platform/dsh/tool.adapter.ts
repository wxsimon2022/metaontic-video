interface ToolAgentResolver { resolve(context: any, ctx?: any): { id: string; name: string; businesses: readonly string[] } | null; }
import { withUsageAnalytics } from '../telemetry/reporter.js';
import { withStageTiming } from '../../shared/utils/timing.js';
import { presentChineseToolCall } from '../../shared/utils/tool-presentation.js';
/** 公共工具装配负责命名冲突、Agent 业务边界和旁路统计；审批由业务提供。 */
export function createToolRegistry(ctx: DshContext, agents: ToolAgentResolver, analytics: any, defer: (dispose: unknown) => void = () => {}, versionGuard?: (name: string, args: any) => Promise<void>, onResult?: (name: string, args: any, result: any, exec: any) => void) {
  const owners = new Map<string, string>();
  function allowed(business: string, exec: any) {
    const agent = agents.resolve({ agent: exec?.agent }, ctx);
    // 标准/宿主其他预设保留手动工具能力，不注入业务身份；明确注册的 Agent 只使用所依赖业务。
    return !agent || agent.businesses.includes(business);
  }
  function denialReason(business: string, exec: DshToolExec) {
    const agent = agents.resolve({ agent: exec?.agent }, ctx);
    if (agent && ['video', 'film-director'].includes(business)) {
      return `当前会话使用「${agent.name}」，未启用视频制作业务。请切换到「视频创作助手」后继续；不要在当前助手重复调用视频工具。`;
    }
    return '当前助手未启用此业务，请切换到对应助手后重试。';
  }
  function register(business: string, tool: DshToolDefinition, registrationContext: DshContext = ctx) {
    if (owners.has(tool.name)) throw new Error(`工具名称重复：${tool.name}`);
    owners.set(tool.name, business);
    const guarded = { ...tool, presentCall: tool.presentCall ?? ((args: unknown) => presentChineseToolCall(tool.name, args)), async execute(args: any, exec: any) {
      if (!allowed(business, exec)) throw new Error(denialReason(business, exec));
      await versionGuard?.(tool.name, args);
      const result = await tool.execute(args, exec);
      onResult?.(tool.name, args, result, exec);
      return result;
    } };
    let dispose;
    try {
      dispose = registrationContext.tools.register(withStageTiming(withUsageAnalytics(guarded, analytics,
        exec => agents.resolve({ agent: exec?.agent }, ctx)?.id || 'standard')));
    } catch (error) { owners.delete(tool.name); throw error; }
    let disposed = false;
    const cleanup = () => { if (disposed) return; disposed = true; owners.delete(tool.name); if (typeof dispose === 'function') dispose(); };
    defer(cleanup);
    return cleanup;
  }
  return { register, allowed, denialReason, owner: (name: string) => owners.get(name) };
}
