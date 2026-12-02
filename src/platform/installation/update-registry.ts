import { PLUGIN_PACKAGE, UPDATE_REGISTRY_PATH } from '../../shared/constants/plugin.js';

const REGISTRIES = ['https://registry.npmjs.org', 'https://registry.npmmirror.com'];

export async function readInstallableRelease(fetcher = fetch) {
  const manifests = await Promise.all(REGISTRIES.map(async registry => {
    const url = `${registry}/${PLUGIN_PACKAGE}/latest`;
    const response = await fetcher(url, { headers:{ accept:'application/json' }, signal:AbortSignal.timeout(6000) });
    if (!response.ok) throw new Error('registry-unavailable');
    return response.json();
  })).catch(() => null);
  if (!manifests) return { status:'unavailable' };
  const [official, mirror] = manifests;
  if (!manifests.every(manifest => manifest?.name === PLUGIN_PACKAGE &&
      /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(manifest.version || '') &&
      manifest.releaseNotes?.version === manifest.version && manifest.releaseNotes.prerelease === false)) {
    return { status:'unavailable' };
  }
  if (official.version !== mirror.version || !official.dist?.integrity ||
      official.dist.integrity !== mirror.dist?.integrity) return { status:'syncing' };
  return { status:'ready', version:official.version };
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
