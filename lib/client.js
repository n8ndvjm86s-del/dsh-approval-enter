/**
 * dsh-approval-enter — 浏览器半边（手写 web 模块加载器 bundle 格式，无需构建）。
 *
 * 目标：每个审批询问（`conversation.composer` 的审批接管卡片）里，**直接按
 * Enter 就等于点「允许一次」**，不需要先用鼠标或 Tab 把焦点移进卡片。
 *
 * 为什么需要这个插件：DSH 自带的审批卡片只在「焦点已经位于卡片内部」时
 * 才把 Enter 解释成「允许一次」（ApprovalCard 的 keydown 判断了
 * `event.currentTarget.contains(document.activeElement)`）。审批出现时输入框
 * 被卡片接管，原先的焦点随 textarea 一起消失，焦点落回 `document.body`，
 * 于是按 Enter 没有任何反应——这正是用户反馈的体验。
 *
 * 做法：在 document 捕获阶段监听 keydown，只在下列条件全部成立时接管 Enter：
 *   - 页面上确实存在可见的审批卡片（`[data-approval-key]`，DSH 卡片根节点）；
 *   - 焦点不在卡片内部（在卡片内部时沿用 DSH 自己的逻辑，避免双重应答）；
 *   - 焦点/事件目标不在输入框、可编辑区域、弹窗、菜单里（不能抢别的输入）；
 *   - 无修饰键、非重复、非输入法组合中。
 * 接管后调用卡片动作行里的第二个按钮（[拒绝][允许一次][始终允许]），即
 * 「允许一次」，它与鼠标点击走同一条 `answer('allowed-once')` 通道。
 *
 * 失效保护：DSH 未来若改动卡片标记（去掉 `data-approval-key` 或调整动作行
 * 顺序），选择器/索引取不到按钮时本插件静默不动作，退回原生行为。
 */

window.__ModuleLoader__.load({
  id: 'dsh-approval-enter',
  factory: () => {
    /** DSH 审批卡片根节点标记（ApprovalCard 的 `data-approval-key`）。 */
    const CARD_SELECTOR = '[data-approval-key]'
    /** 这些区域里的 Enter 属于输入行为，不能抢。 */
    const EDITABLE_SELECTOR =
      'input, textarea, select, [contenteditable="true"], [contenteditable=""]'
    /** 弹窗/菜单里的 Enter 属于当前浮层，不能抢。 */
    const OVERLAY_SELECTOR =
      '[role="dialog"], [role="menu"], [role="listbox"], [aria-modal="true"], dialog[open]'
    /**
     * 焦点落在这类控件上时，Enter 是控件自己的激活键：不能因为页面上有审批
     * 卡片就把用户想点的按钮变成「允许一次」。滚动容器（tabindex=0 的对话区）
     * 不在此列，那里按 Enter 没有原生含义。
     */
    const INTERACTIVE_SELECTOR =
      'button, a[href], summary, [role="button"], [role="tab"], [role="menuitem"], [role="option"], [role="checkbox"], [role="switch"]'

    /**
     * 找到当前可见审批卡片的「允许一次」按钮。
     *
     * 卡片结构：root[data-approval-key] > card > (strip, body, actionRow)，
     * actionRow 里依次是 [拒绝][允许一次][始终允许?]。因此取 card 的最后一个
     * 子元素（动作行）中的第 2 个按钮；不依赖任何语言文案或哈希类名。
     *
     * @returns 可点击的按钮；卡片不存在、不可见或按钮不可用时返回 null。
     */
    function findAllowOnceButton() {
      const root = document.querySelector(CARD_SELECTOR)
      if (root === null || !root.isConnected) return null
      // 隐藏的会话视图里也会有卡片残留，没有布局盒就不算“正在询问”。
      if (root.getClientRects().length === 0) return null
      const card = root.firstElementChild
      const actionRow = card === null ? null : card.lastElementChild
      if (actionRow === null) return null
      const buttons = Array.from(actionRow.querySelectorAll('button'))
      const button = buttons[1] ?? null
      if (button === null || button.disabled) return null
      return button
    }

    /**
     * 判断事件是否发生在卡片内部（含按钮、滚动区）。
     * @param root - 卡片根节点。
     * @param node - 事件目标或当前焦点。
     * @returns 在卡片内部时为 true。
     */
    function isInside(root, node) {
      return node instanceof Element && root.contains(node)
    }

    /**
     * document 捕获阶段的 Enter 处理。
     * @param event - 键盘事件。
     */
    function onKeyDown(event) {
      if (event.defaultPrevented) return
      if (event.key !== 'Enter') return
      if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
      if (event.repeat) return
      // oxlint-disable-next-line typescript/no-deprecated -- 旧引擎只有 keyCode 229 能识别输入法组合。
      if (event.isComposing || event.keyCode === 229) return

      const target = event.target
      if (!(target instanceof Element)) return
      if (target.closest(EDITABLE_SELECTOR) !== null) return

      const root = document.querySelector(CARD_SELECTOR)
      if (root === null) return
      // 卡片内部的按键归 DSH 自己处理（Enter=允许一次、Esc=拒绝、按钮原生激活）。
      if (isInside(root, target)) return
      if (target.closest(OVERLAY_SELECTOR) !== null) return

      const active = document.activeElement
      if (active instanceof Element) {
        if (isInside(root, active)) return
        // 焦点在输入控件或其它可激活控件上时，Enter 属于那个控件。
        if (active.closest(EDITABLE_SELECTOR) !== null) return
        if (active.closest(INTERACTIVE_SELECTOR) !== null) return
      }

      const button = findAllowOnceButton()
      if (button === null) return

      event.preventDefault()
      event.stopPropagation()
      button.click()
    }

    /**
     * 安装全局监听。
     * @param ctx - Client 根上下文。
     */
    function apply(ctx) {
      ctx.effect(() => {
        document.addEventListener('keydown', onKeyDown, true)
        return () => document.removeEventListener('keydown', onKeyDown, true)
      }, 'approval-enter: document keydown')
    }

    return {
      inject: [],
      apply,
      // 供测试脚本复用的纯函数（不参与插件运行契约）。
      findAllowOnceButton,
      onKeyDown,
    }
  },
})