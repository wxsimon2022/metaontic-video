import { PLUGIN_PACKAGE, UPDATE_REGISTRY_PATH } from '../../shared/constants/plugin.js';

const REGISTRY = 'https://registry.npmmirror.com';

export async function readInstallableRelease(fetcher = fetch) {
  try {
    const url = `${REGISTRY}/${PLUGIN_PACKAGE}/latest`;
    const response = await fetcher(url, { headers:{ accept:'application/json' }, signal:AbortSignal.timeout(6000) });
    if (!response.ok) return { status:'unavailable' };
    const manifest = await response.json();
    if (manifest?.name !== PLUGIN_PACKAGE ||
        !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(manifest.version || '') ||
        manifest.releaseNotes?.version !== manifest.version ||
        manifest.releaseNotes.prerelease !== false ||
        !manifest.dist?.integrity) return { status:'unavailable' };
    return { status:'ready', version:manifest.version };
  } catch {
    return { status:'unavailable' };
  }
}

/** Harness Connection serves this exact path to the owner peer. Registry URLs are fixed. */
export function registerUpdateRegistry(ctx: any) {
  const router = ctx.get?.('connection')?.fetch;
  if (typeof router?.register !== 'function') return;
  let pending: ReturnType<typeof readInstallableRelease> | undefined;
  return router.register({
    path:UPDATE_REGISTRY_PATH,
    methods:['GET'],
    requestBody:'buffered',
    async fetch() {
      const request = pending ??= readInstallableRelease().finally(() => { pending = undefined; });
      return Response.json(await request, { headers:{ 'Cache-Control':'no-store' } });
    },
  });
}
