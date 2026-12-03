/** 本插件版本：所有渠道都保留，供插件界面、更新和诊断使用。 */
export const PLUGIN_VERSION = typeof __PLUGIN_VERSION__ === 'string'
  ? __PLUGIN_VERSION__.trim().replace(/^v/i, '')
  : '';

/** 构建渠道单独标记；本地包保留版本号，但不启用匿名统计。 */
export const PLUGIN_BUILD_CHANNEL = typeof __PLUGIN_BUILD_CHANNEL__ === 'string'
  ? __PLUGIN_BUILD_CHANNEL__.trim()
  : '';

/** Same content identity in host/client and the packaged build manifest. */
export const PLUGIN_BUILD_ID = typeof __PLUGIN_BUILD_ID__ === 'string' ? __PLUGIN_BUILD_ID__ : '';
