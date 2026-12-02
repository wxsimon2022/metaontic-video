/** 浏览器端 updates：由入口注入宿主 React 与共享依赖。 */
import {
  GITEE,
  GITHUB,
  PLUGIN_PACKAGE,
  UPDATE_ATTEMPTS,
  UPDATE_CACHE_KEY,
  UPDATE_MAX_AGE_MS,
  UPDATE_SPEC,
} from '../../shared/constants/plugin.js';
export function createUpdates({ h, fetchSource, npmUpdates = false }: any) {
    // 仓库地址、缓存键与重试次数统一写在 src/shared/constants/plugin.ts。
    /** 构建时由 esbuild --define 注入的版本号；从源码直接跑（没注入）时为空串。 */
    const PLUGIN_VERSION = typeof __PLUGIN_VERSION__ === 'string'
      ? __PLUGIN_VERSION__.trim().replace(/^v/i, '')
      : '';

    /** 比较 x.y.z：远端确实比本地新才返回 true；任一边认不出来就当作没有更新。 */
    function isNewerVersion(remote, local) {
      const parse = (text) => {
        const m = /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/.exec(String(text || ''));
        return m ? { core: m.slice(1,4).map(Number), pre: m[4]?.split('.') || [] } : null;
      };
      const next = parse(remote), current = parse(local);
      if (!next || !current) return false;
      for (let i = 0; i < 3; i++) if (next.core[i] !== current.core[i]) return next.core[i] > current.core[i];
      if (!next.pre.length || !current.pre.length) return !next.pre.length && Boolean(current.pre.length);
      for (let i = 0; i < Math.max(next.pre.length, current.pre.length); i++) {
        const a = next.pre[i], b = current.pre[i];
        if (a === b) continue;
        if (a === undefined || b === undefined) return b === undefined;
        const an = /^\d+$/.test(a), bn = /^\d+$/.test(b);
        if (an && bn) return Number(a) > Number(b);
        if (an !== bn) return !an;
        return a > b;
      }
      return false;
    }

    function updateBell(t, latest, current) {
      if (!isNewerVersion(latest, current)) return null;
      const label = t('versionNew', { version: latest });
      return h('span', { key: 'update-bell', className: 'mov-update-bell', 'data-field': 'update-bell', role: 'img', 'aria-label': label, title: label },
        h('svg', { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }, [
          h('path', { key: 'body', d: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9' }),
          h('path', { key: 'clapper', d: 'M10 21h4M12 2V1' }),
        ]));
    }

    /** 带超时的 GET（检查更新只读公开文件，不带任何本机凭据）。 */
    async function fetchUpdateSource(url, ms = 12000) {
      const controller = typeof AbortController === 'function' ? new AbortController() : null;
      const timer = controller ? window.setTimeout(() => controller.abort(), ms) : null;
      try {
        const response = await fetch(url, {
          headers: { accept: 'application/json' },
          signal: controller ? controller.signal : undefined,
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        return { json: async () => data };
      } finally {
        if (timer) window.clearTimeout(timer);
      }
    }

    async function fetchInstallableVersions() {
      const registries = ['https://registry.npmjs.org', 'https://registry.npmmirror.com'];
      const [official, mirror] = await Promise.all(registries.map(async registry => {
        const response = await (fetchSource || fetchUpdateSource)(`${registry}/${PLUGIN_PACKAGE}/latest`, 6000);
        return response.json();
      })).catch(() => {
        throw new Error('暂时无法同时核对 npm 官方源与中国镜像，请稍后重新检查。');
      });
      if (official?.name !== PLUGIN_PACKAGE || mirror?.name !== PLUGIN_PACKAGE ||
          !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(official?.version || '') ||
          official?.releaseNotes?.version !== official.version || official.releaseNotes.prerelease !== false ||
          mirror?.releaseNotes?.version !== mirror.version || mirror.releaseNotes.prerelease !== false) {
        throw new Error('npm 尚未提供可核对的正式版。');
      }
      if (official.version !== mirror.version || !official.dist?.integrity ||
          official.dist.integrity !== mirror.dist?.integrity) {
        throw new Error('npm 官方源与中国镜像尚未同步同一正式版，请稍后重新检查。');
      }
      return [official.version];
    }

    /** 版本检查只读取正式版仓库，不请求 npm 中国镜像。 */
    async function fetchRecentVersions() {
      if (npmUpdates) return fetchInstallableVersions();
      const urls = [
        `${GITEE.api}/releases?per_page=100`,
        `${GITHUB.api}/releases?per_page=100`,
      ];
      const results = await Promise.allSettled(urls.map(async url => {
        const body = await (await (fetchSource || fetchUpdateSource)(url, 6000)).json();
        if (!Array.isArray(body)) throw new Error('invalid releases');
        return body.filter(r => !r.draft && !r.prerelease)
          .map(r => String(r.tag_name || '').replace(/^v/, ''))
          .filter(version => /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version));
      }));
      const versions = [...new Set(results.flatMap(r => r.status === 'fulfilled' ? r.value : []))]
        .sort((a,b) => isNewerVersion(a,b) ? -1 : isNewerVersion(b,a) ? 1 : 0).slice(0,3);
      // Release API 可能因匿名限流或跨域故障同时不可用；用仓库主分支的正式包清单兜底。
      // 仅接受 package.version 与 releaseNotes.version 一致且明确标记为正式版的清单。
      if (!versions.length) {
        const manifests = [
          `${GITEE.web}/raw/master/package.json`,
          `https://raw.githubusercontent.com/${GITHUB.slug}/master/package.json`,
        ];
        const fallback = await Promise.allSettled(manifests.map(async url => {
          const manifest = await (await (fetchSource || fetchUpdateSource)(url, 6000)).json();
          const version = String(manifest?.version || '');
          if (!/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)
            || manifest?.releaseNotes?.version !== version
            || manifest?.releaseNotes?.prerelease !== false) throw new Error('invalid stable manifest');
          return version;
        }));
        versions.push(...new Set(fallback.flatMap(result => result.status === 'fulfilled' ? [result.value] : [])));
      }
      if (!versions.length) throw new Error('no published stable releases available; release APIs and manifest fallbacks are unavailable');
      versions.sort((a,b) => isNewerVersion(a,b) ? -1 : isNewerVersion(b,a) ? 1 : 0);
      return versions;
    }
    async function fetchLatestVersion() {
      return (await fetchRecentVersions())[0];
    }

  const PLUGIN_BUILD_ID=typeof __PLUGIN_BUILD_ID__==='string'?__PLUGIN_BUILD_ID__:'';
  return { PLUGIN_BUILD_ID, PLUGIN_VERSION, UPDATE_CACHE_KEY, UPDATE_MAX_AGE_MS, fetchLatestVersion, fetchRecentVersions, PLUGIN_PACKAGE, UPDATE_SPEC, UPDATE_ATTEMPTS, isNewerVersion, updateBell };
}

/** Only a live response matching both installed version and build identity proves activation. */
export async function verifyRuntimeInstallation(version:string,options:any={}) {
 const get=options.fetcher||(typeof fetch==='function'?fetch:null);
 if(!get)return false;
 for(let i=0;i<(options.attempts??3);i++){
  let timer:any;
  const controller=typeof AbortController==='function'?new AbortController():null;
  try{
   const result:any=await Promise.race([
    (async()=>{const response=await get('/metaontic-video/runtime-version',{cache:'no-store',credentials:'same-origin',signal:controller?.signal});return response.ok?await response.json():null;})(),
    new Promise(resolve=>{timer=setTimeout(()=>{controller?.abort();resolve(null);},options.timeoutMs??1500);}),
   ]);
   const running=result?.running,installed=result?.installed;
   if(running?.version===version&&installed?.version===version&&/^[a-f0-9]{64}$/.test(running?.buildId||'')&&running.buildId===installed.buildId)return true;
  }catch{}finally{if(timer!==undefined)clearTimeout(timer);}
  if(i+1<(options.attempts??3))await (options.wait?options.wait():new Promise(resolve=>setTimeout(resolve,400)));
 }
 return false;
}

export function createUpdateActions(context: any) {
/**
 * 上次的版本检查结果（存在浏览器本地）：`fresh` 表示还没过期，
 * 先用缓存显示结果；进入完整设置页仍会后台刷新，失败时保留缓存。
 */
function readUpdateCache() {
    try {
        const raw = window.localStorage.getItem(context.UPDATE_CACHE_KEY);
        const saved = raw ? JSON.parse(raw) : null;
        if (!saved || typeof saved !== 'object') {
            return { latest: '', versions: [], at: 0, fresh: false };
        }
        const at = Number(saved.at) || 0;
        return {
            latest: String(saved.latest || ''),
            versions: Array.isArray(saved.versions) ? saved.versions.filter(v => /^\d+\.\d+\.\d+$/.test(v)).slice(0,3) : [],
            at,
            fresh: Boolean(at) && Date.now() - at < context.UPDATE_MAX_AGE_MS,
        };
    }
    catch {
        return { latest: '', versions: [], at: 0, fresh: false };
    }
}

/** 最近三个正式版本及检测时间，旧渠道缓存不再读取。 */
function rememberUpdateCheck(latest, versions = []) {
    try {
        window.localStorage.setItem(context.UPDATE_CACHE_KEY, JSON.stringify({ at: Date.now(), latest, versions }));
    }
    catch {
        // 存不住只是下次打开会再查一遍，不影响这次的显示
    }
}

/** 更新成功后清掉缓存：新版本这次启动就该重新比对一次，不然还挂着「有新版本」。 */
function forgetUpdateCheck() {
    try {
        window.localStorage.removeItem(context.UPDATE_CACHE_KEY);
    }
    catch {
        // 清不掉只是下次打开可能还显示旧结果，不影响更新本身
    }
}

/**
 * 检查更新：读取最近三个已发布正式版本。
 * silent 用于打开设置页时的自动检查——失败不打扰用户，页面上还是上次的结果。
 */
async function checkForUpdate(silent = false) {
    if (!silent) {
        context.setUpdateDeferred?.('');
        try { window.localStorage.removeItem(`${context.UPDATE_CACHE_KEY}.deferred`); } catch {}
        context.setUpdateStatus('working');
        context.setUpdateMessage('');
    }
    const request = context.updateRequest ? ++context.updateRequest.current : 0;
    try {
        const versions = context.fetchRecentVersions ? await context.fetchRecentVersions() : [await context.fetchLatestVersion()];
        const latest = versions[0];
        if (context.updateRequest && request !== context.updateRequest.current) return '';
        context.setUpdateConfirm?.(false);
        context.setUpdateLatest(latest);
        context.setUpdateAt(new Date().toLocaleTimeString());
        context.setUpdateStatus('ok');
        rememberUpdateCheck(latest, versions);
        return latest;
    }
    catch (error) {
        if (context.updateRequest && request !== context.updateRequest.current) return '';
        if (silent)
            return '';
        context.setUpdateStatus('failed');
        context.setUpdateMessage(context.t('versionFailed', { message: error?.message || String(error) }));
        return '';
    }
}

/** 仅在用户二次确认后安装已发布标签，保留当前插件作为失败退路。 */
async function runOnlineUpdate() {
    if (context.updateConfirm !== true) return;
    context.setUpdateConfirm(false);
    if (context.PLUGIN_VERSION && context.isNewerVersion?.(context.updateLatest, context.PLUGIN_VERSION) !== true) {
        context.setUpdateStatus('ok');
        context.setUpdateMessage(context.t('versionLatest'));
        return;
    }
    // 先把「更新中」摆上：重装会把本插件的客户端模块换掉，页面随时可能消失，
    // 用户至少要立刻看到按钮/文案变了，而不是以为点了没反应。
    context.setUpdateStatus('installing');
    context.setUpdateMessage('');
    const probe = context.manager ? context.manager() : { manager: null, tried: ['未注入'] };
    const pluginManager = probe.manager;
    if (!pluginManager || typeof pluginManager.updateBundle !== 'function') {
        context.setUpdateStatus('failed');
        context.setUpdateMessage(context.t('versionUpdateUnavailable', { detail: probe.tried.join('，') }));
        return;
    }
    // Local directory links/junctions must never be replaced in-place by pnpm.
    // Inspect the actual recorded source, not navigator.platform or the UI version.
    let installedBundle;
    try {
        if (typeof pluginManager.listBundles !== 'function') throw new Error('source-unavailable');
        const listed = await pluginManager.listBundles();
        const bundles = Array.isArray(listed) ? listed : listed?.ok === true && Array.isArray(listed.value) ? listed.value : null;
        const bundle = bundles?.find(item => item?.name === context.PLUGIN_PACKAGE && item.installed === true);
        let source = typeof bundle?.source === 'string' ? bundle.source.trim() : '';
        if (source.startsWith(`${context.PLUGIN_PACKAGE}@`)) source = source.slice(context.PLUGIN_PACKAGE.length + 1);
        if (!source) throw new Error('source-unavailable');
        const linked = /^link:/i.test(source);
        const local = /^(?:file:|[a-z]:[\\/]|[\\/]|~[\\/])/i.test(source);
        if (linked || (local && !/\.(?:tgz|tar\.gz)(?:[?#].*)?$/i.test(source))) {
            context.setUpdateStatus('failed');
            context.setUpdateMessage('当前为本地目录链接安装，已停止在线更新，未执行替换。目录链接切换为成品包存在文件被清空或仍加载旧目录的风险。请先备份并保留原目录，使用成品包迁移流程；若目录已空，先恢复完整package。不要重置 API密钥或直接卸载。');
            return;
        }
        if (bundle.error || bundle.meta?.error) throw new Error('metadata-unavailable');
        installedBundle = bundle;
    } catch {
        context.setUpdateStatus('failed');
        context.setUpdateMessage('无法核实插件安装来源或元信息，已停止更新，未执行替换。请保留现有配置和安装目录，核对安装状态后再处理；不要重置 API密钥或先卸载。');
        return;
    }
    const target = context.updateLatest;
    if (!/^\d+\.\d+\.\d+$/.test(target || '')
        || (context.availableVersions && !context.availableVersions.includes(target))) {
        context.setUpdateStatus('failed');
        context.setUpdateMessage(context.t('versionCheckFirst'));
        return;
    }
    const fail = (message) => { context.setUpdateStatus('failed'); context.setUpdateMessage(message); };
    let outcome;
    // 已安装目标版本时只验证运行状态，不能再次安装或误报失败。
    if (installedBundle.version === target) {
        outcome = { application: 'applied', version: target };
    } else {
        if (installedBundle.version && context.isNewerVersion?.(target, installedBundle.version) !== true) {
            fail(`目标版本 ${target} 不高于已安装的 ${installedBundle.version}，未执行替换。请重新检查更新；配置与任务保留。`);
            return;
        }
        const source = String(installedBundle.source || '').trim();
        const ownSource = source.startsWith(`${context.PLUGIN_PACKAGE}@`) ? source.slice(context.PLUGIN_PACKAGE.length + 1) : source;
        const registrySource = source === context.PLUGIN_PACKAGE || (source.startsWith(`${context.PLUGIN_PACKAGE}@`)
            && !/[/:\\]/.test(ownSource) && !/\.git(?:#|$)/i.test(ownSource));
        if (!registrySource) {
            fail(`当前安装来源尚未迁移为npm包。请使用已发布的 ${context.PLUGIN_PACKAGE}@${target} 迁移安装来源，保留现有配置，不要先卸载。`);
            return;
        }
        let response;
        try {
            // 宿主更新接口负责目标版本检查、安装及失败恢复。新增安装接口会拒绝所有已存在的包。
            // 通信结果不明不能证明没有执行，禁止自动重放更新请求。
            response = await pluginManager.updateBundle(context.PLUGIN_PACKAGE, target, {
                requestId: `${context.PLUGIN_PACKAGE}-update-${Date.now()}`,
            });
        } catch {
            fail('更新请求的通信结果未确认，请核对实际安装版本后再操作。未自动重试，配置与任务保留。');
            return;
        }
        const value = response?.ok === true ? response.value : null;
        outcome = value?.result;
        const error = response?.error || outcome?.error;
        if (error?.code === 'already-installed' || error?.code === 'plugin-manager/already-installed') {
            try {
                const listed = await pluginManager.listBundles();
                const rows = Array.isArray(listed) ? listed : listed?.ok === true ? listed.value : null;
                const current = rows?.find(row => row.name === context.PLUGIN_PACKAGE && row.installed === true);
                if (current?.version === target && !current.error && !current.meta?.error) outcome = {application:'applied',version:target};
                else { fail('宿主提示包已存在，但尚未确认目标版本已安装。请刷新安装状态后再操作；配置与任务保留。'); return; }
            } catch { fail('无法核实已安装版本，请刷新安装状态后再操作；配置与任务保留。'); return; }
        } else if (error || !outcome || outcome.application === 'failed' || value?.step !== 'install') {
            const detail = String(error?.diagnostic || error?.message || error?.code || 'unknown');
            const restore = value?.restore;
            fail([
                /MISSING_TARBALL_INTEGRITY/i.test(detail) ? context.t('versionUpdateLockfile') : '',
                context.t('versionUpdateFailed', {message: detail}),
                restore?.application === 'failed' ? '原版本恢复未完成，请保留配置与文件并检查宿主安装状态。' : '',
            ].filter(Boolean).join(' '));
            return;
        }
    }
    if (outcome.application === 'cancelled') {
        context.setUpdateStatus('ok');
        context.setUpdateMessage(context.t('versionUpdateCancelled'));
        return;
    }
    if (outcome.version && outcome.version !== context.updateLatest) {
        forgetUpdateCheck();
        context.setUpdateStatus('failed');
        context.setUpdateMessage(`下载包版本为 ${outcome.version}，与已确认的 ${context.updateLatest} 不一致。请重新检查最新版本；配置与任务保留。`);
        return;
    }
    // 装好了：缓存作废，卡片不再是「有新版本」，只报更新结果
    forgetUpdateCheck();
    const version = outcome.version || context.updateLatest;
    context.setUpdateLatest('');
    const applied=outcome.application==='applied' && await (context.verifyRuntime||verifyRuntimeInstallation)(version);
    context.setUpdateStatus(outcome.application === 'restart-required' ? 'restart' : applied ? 'applied' : 'pending');
    context.setUpdateMessage(outcome.application === 'restart-required'
        ? context.t('versionUpdateRestart', { version })
        : context.t(applied ? 'versionUpdateDone' : 'versionUpdatePending', { version }));
}
function deferUpdate() {
    context.setUpdateConfirm(false);
    context.setUpdateDeferred(context.updateLatest);
    try { window.localStorage.setItem(`${context.UPDATE_CACHE_KEY}.deferred`, context.updateLatest); } catch {}
}
  return { deferUpdate, readUpdateCache, rememberUpdateCheck, forgetUpdateCheck, checkForUpdate, runOnlineUpdate };
}

/** Ordinary updates are optional: checking and dismissing never install anything. */
export function renderUpdateNotice({ h, t, available, latest, deferred, status, confirmed, onUpdate, onLater, mandatory = false, minimum = '' }) {
  if ((!available && !mandatory) || (!mandatory && deferred === latest) || status === 'installing') return null;
  return h('div', { key: 'update-notice', className: 'mov-notice', role: 'status', 'data-field': 'update-notice' }, [
    h('strong', { key: 'title' }, t('versionNew', { version: latest })),
    h('p', { key: 'optional' }, mandatory ? t('versionRequired', { version: minimum }) : t('versionOptional')),
    confirmed ? h('p', { key: 'confirm' }, t('versionUpdateConfirmHint')) : null,
    h('div', { key: 'actions', className: 'mov-cmd-row' }, [
      h('button', { key: 'update', type: 'button', className: 'mov-btn mov-btn-sm mov-btn-primary',
        'data-action': confirmed ? 'update-notice-confirm' : 'update-notice-open', onClick: onUpdate },
        confirmed ? t('versionUpdateConfirm', { version: latest }) : t('versionUpdate')),
      mandatory ? null : h('button', { key: 'later', type: 'button', className: 'mov-btn mov-btn-sm', 'data-action': 'update-later', onClick: onLater }, t('versionLater')),
    ]),
  ]);
}

/** 已安装版本的发布时间，固定北京时间；不是检查时间或本地构建时间。 */
export function formatReleaseTime(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '';
  return new Date(date.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 16).replace('T', ' ');
}
