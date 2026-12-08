/** Build and install a content-addressed archive; CLI success alone never proves live activation. */
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {verifyBuild,BUILD_OUTPUTS,digest} from './build-identity.mjs';
const profile=process.argv[2]||'desktop';
if(!/^[a-zA-Z0-9_-]+$/.test(profile))throw Error('Invalid profile name');
// Keep the package semver for DSH/update compatibility, but mark this locally installed
// artifact so telemetry is compiled out at runtime.
process.env.METAONTIC_VIDEO_BUILD_CHANNEL='local';
function run(command,args,capture=false){
 const win=process.platform==='win32'&&['npm','dsh'].includes(command);
 // cmd.exe requires quoting; reject metacharacters rather than accepting shell syntax.
 if(win&&[command,...args].some(value=>/["%\r\n&|<>^!]/.test(value)))throw Error('Windows command contains unsupported shell characters');
 const result=spawnSync(win?process.env.ComSpec||'cmd.exe':command,win?['/d','/s','/c',`"${[command+'.cmd',...args].map(value=>'"'+value+'"').join(' ')}"`]:args,{encoding:'utf8',stdio:capture?'pipe':'inherit',maxBuffer:10*1024*1024});
 if(result.error||result.status!==0)throw Error(result.error?.message||result.stderr||`${command} exited ${result.status}`);
 return result.stdout;
}
run(process.execPath,['scripts/check-active-video.mjs']);
run('npm',['run','build']);
const info=await verifyBuild();
const pkg=JSON.parse(await readFile('package.json','utf8'));
// Give each install a fresh file specifier so pnpm cannot treat an earlier
// same-version archive at this build ID as already installed.
const directory=path.resolve('.local','install',`${info.version}-${info.buildId}-${randomUUID()}`);
await mkdir(directory,{recursive:true});
// npm pack runs prepack scripts. Keep its cache inside this build's writable
// directory instead of depending on a possibly root-owned global ~/.npm cache.
process.env.npm_config_cache=path.join(directory,'npm-cache');
const output=run('npm',['pack','--json','--pack-destination',directory],true);
// npm lifecycle output may precede the JSON array.
const match=output.match(/\[\s*\{[\s\S]*\}\s*\]\s*$/);
if(!match)throw Error('npm pack did not return an archive manifest');
const filename=JSON.parse(match[0])[0]?.filename;
if(!filename||path.basename(filename)!==filename)throw Error('Invalid packed filename');
const archive=path.join(directory,filename);
// A different archive can still have the same semver. pnpm otherwise updates the
// dependency specifier but may keep the existing extracted files for that version.
run('dsh',['plugin','--profile',profile,'add','--force',archive]);
const installed=path.join(process.env.DSH_HOME||path.join(os.homedir(),'.dsh'),'profiles',profile,'node_modules',pkg.name);
let metadata;
try { metadata=JSON.parse(await readFile(path.join(installed,'dist','build-info.json'),'utf8')); }
catch(error) { throw new Error(`本地安装未替换为本次成品（托管目录缺少构建清单）：${error?.message||error}`); }
const installedPackage=JSON.parse(await readFile(path.join(installed,'package.json'),'utf8'));
if(metadata.buildId!==info.buildId||metadata.version!==info.version||installedPackage.version!==info.version)throw Error('安装内容与本次构建不一致，未确认成功。');
if(metadata.channel!=='local'||metadata.analyticsEnabled!==false)throw Error('本地安装包未关闭匿名统计，拒绝确认安装。');
for(const file of BUILD_OUTPUTS)if(digest(await readFile(path.join(installed,file)))!==info.files[file])throw Error('安装文件校验失败：'+file);
console.log(`文件已安装并校验：${info.version}（${info.buildId.slice(0,12)}）。运行中的版本尚未确认；不能将磁盘校验当作热加载成功。`);
