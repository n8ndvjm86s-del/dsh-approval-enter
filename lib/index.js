/**
 * dsh-approval-enter — Host 半边。
 *
 * 不做任何宿主侧工作：功能全部在 `lib/client.js` 的浏览器脚本里。加载器仍需
 * 要这一行插件存在，宿主才会应用 bundle patch、并把 `dsh.client` 声明的浏览器
 * 产物编进 `window.__DSH_BOOT__`。
 */

/** 稳定的 Cordis 插件名（加载器行 id 仍是 `approval-enter`）。 */
export const name = 'approval-enter'

/**
 * 在宿主上下文中注册插件。
 * @param _ctx - 宿主上下文（未使用）。
 */
export function apply(_ctx) {}