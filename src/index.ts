import { registerUpdateRegistry } from './platform/installation/update-registry.js';
import { registerWorkbenchReader } from './app/workbench/project-reader.js';
import { registerVideoWorkflow } from './businesses/video-workflow/host.js';
import { filmDirectorBusiness } from './businesses/film-production/index.js';
/** Harness 稳定入口：只组合公共框架、业务模块与 Agent 清单。 */
import { mountBundleAwareHost } from './platform/migration/bundle-host.js';
import { createPluginRuntime } from './app/bootstrap.js';
import { agents } from './agents/index.js';
import { videoBusiness } from './businesses/video-generation/index.js';
export { Config } from './app/config/config-composer.js';
export const inject = ['tools'];
const mount = createPluginRuntime({
  agents, businesses: [videoBusiness, filmDirectorBusiness],
  setup: ({ ctx, config }) => ctx.inject(['connection'], host => {
    const disposeUpdates = registerUpdateRegistry(host);
    const disposeWorkbench = registerWorkbenchReader(host, config);
    const disposeWorkflow = registerVideoWorkflow(host, config);
    return () => {
      if (typeof disposeUpdates === 'function') disposeUpdates();
      if (typeof disposeWorkbench === 'function') disposeWorkbench();
      disposeWorkflow?.();
    };
  }),
});
export const apply = (ctx: DshContext, config: any = {}) => mountBundleAwareHost(ctx, () => mount(ctx, config));
