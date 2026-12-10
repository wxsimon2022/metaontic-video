/**
 * 插件在「插件」页里显示的标题与描述（中文）。
 *
 * 源码写在 TS 里，构建时由 `scripts/build.mjs` 生成 `dist/locale/zh.json`——
 * 组件元信息按导出路径读取；详情服务直接读取包内 locale/*.json。构建必须同步生成两处 JSON。
 */
export interface PluginLocale {
  meta: {
    title: string;
    description: string;
    detail?: string;
  };
}

export const locale: PluginLocale = {
  meta: {
    title: 'MetaOnticVideo',
    detail: 'plugin-detail.md',
    description: '帮助新手快速上手 AI 视频与图片创作：视频支持脚本分镜、文生视频、图生视频、分段续拍与本机合并；图片支持文生图、单图修改、7 种比例和 1K 预览/2K 高清。',
  },
};

export default locale;
