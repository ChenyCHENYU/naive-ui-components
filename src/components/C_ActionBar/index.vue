<!--
 * @Author: ChenYu ycyplus@gmail.com
 * @Date: 2026-02-14
 * @Description: 通用操作按钮组件 - 配置化管理任何场景的按钮组
 * @Migration: naive-ui-components 组件库迁移版本
 * Copyright (c) 2026 by CHENY, All Rights Reserved.
-->
<template>
  <div
    ref="bar"
    class="c-action-bar"
    :style="themeStyle"
    :class="{
      'is-compact': finalConfig.compact,
      'is-inline': finalConfig.inline,
      'is-wrap': finalConfig.wrap,
      'has-overflow': buttonGroups.overflow.length > 0,
      [`is-align-${finalConfig.align}`]: true,
      'has-only-left':
        buttonGroups.left.length > 0 &&
        buttonGroups.right.length === 0 &&
        !buttonGroups.overflow.length &&
        !$slots.center,
      'has-only-right':
        buttonGroups.right.length > 0 &&
        buttonGroups.left.length === 0 &&
        !buttonGroups.overflow.length &&
        !$slots.center,
    }"
  >
    <template
      v-for="group in groupOrder"
      :key="group"
    >
      <template v-if="group === 'center'">
        <div
          v-if="$slots.center"
          class="actions-center"
        >
          <slot name="center" />
        </div>
      </template>
      <div
        v-else-if="buttonGroups[group].length > 0"
        class="actions-group"
        :class="`actions-${group}`"
        :style="{ gap: `${finalConfig.gap}px` }"
      >
        <template
          v-for="(entry, index) in buttonGroups[group]"
          :key="entry.renderKey"
        >
          <ActionButton
            :action="entry.action"
            :task-key="entry.taskKey"
            @click="activation => runAction(entry, undefined, activation)"
            @dropdown-select="item => runAction(entry, item)"
          />
          <NDivider
            v-if="
              finalConfig.showDivider && index < buttonGroups[group].length - 1
            "
            :vertical="finalConfig.dividerType === 'vertical'"
            class="action-divider"
            :class="{
              'action-divider--horizontal':
                finalConfig.dividerType === 'horizontal',
            }"
          />
        </template>
      </div>
    </template>
    <ActionOverflow
      v-if="overflowAt"
      :anchor="bar"
      :threshold="overflowAt"
      :entries="buttonGroups.overflow"
      :size="finalConfig.size"
      :resolve="resolveOverflowEntry"
      @narrow="narrow = $event"
      @select="entry => runAction(entry)"
    />
  </div>
</template>

<script setup lang="ts">
  import { useComponentDensity } from '../../composables/useComponentDensity'
  import { resolveComponentDensity } from '../../core/density'
  import { useComponentTheme } from '../../composables/useComponentTheme'
  import { useComponentLocale } from '../../composables/useComponentLocale'
  import {
    computed,
    h,
    withDirectives,
    defineAsyncComponent,
    defineComponent,
    ref,
    watchEffect,
    type DirectiveArguments,
    type PropType,
  } from 'vue'
  import {
    NButton,
    NTooltip,
    NDropdown,
    NDivider,
    useThemeVars,
  } from 'naive-ui'
  import { renderActionIcon } from './actionIcon'
  import { useActionGroups } from './useActionGroups'
  import { useActionTask } from '../../composables/useActionTask'
  import type {
    ActionItem,
    ActionEntry,
    ActionDropdownItem,
    ActionBarConfig,
    ActionButtonSize,
    TableActionsProps,
    TableActionsEmits,
  } from './types'
  import {
    ACTION_BAR_DEFAULT_CONFIG,
    SMALL_ACTION_BUTTON_THEME,
    SMALL_ACTION_ICON_SIZE,
    resolveActionButtonProps,
    resolveActionPreset,
    resolveActionState,
  } from './presets'

  defineOptions({ name: 'C_ActionBar' })
  const themeStyle = useComponentTheme()
  const themeVars = useThemeVars()
  const scopedDensity = useComponentDensity()
  const { t } = useComponentLocale()
  // 仅翻译组件的默认文案；公开预设及独立解析函数保留原中文契约。
  const actionLabelKeys: Readonly<Record<string, string>> = {
    add: 'common.add',
    create: 'common.add',
    save: 'common.save',
    confirm: 'action.confirm',
    cancel: 'common.cancel',
    close: 'common.close',
    view: 'common.view',
    edit: 'common.edit',
    delete: 'common.delete',
    remove: 'common.delete',
    refresh: 'common.refresh',
    import: 'common.import',
    export: 'common.export',
    print: 'common.print',
    reset: 'common.reset',
    columns: 'table.columnSettings',
    fullscreen: 'common.fullscreen',
    settings: 'common.settings',
    more: 'common.more',
  }

  const resolveLabeledAction = (action: ActionItem) => {
    const resolved = resolveActionPreset(action)
    if (action.label) return resolved
    const { key } = action
    const messageKey =
      key && Object.prototype.hasOwnProperty.call(actionLabelKeys, key)
        ? actionLabelKeys[key]
        : undefined
    return {
      ...resolved,
      label: messageKey ? t(messageKey) : key || t('common.action'),
    }
  }

  const props = withDefaults(defineProps<TableActionsProps>(), {
    actions: () => [],
    leftActions: () => [],
    rightActions: () => [],
    config: () => ({}),
  })

  const emit = defineEmits<TableActionsEmits>()

  const finalConfig = computed<Required<ActionBarConfig>>(() => {
    const size =
      props.config.size ??
      (scopedDensity.value
        ? resolveComponentDensity(scopedDensity.value).size
        : ACTION_BAR_DEFAULT_CONFIG.size)
    const compactGap = size === 'small' ? 8 : ACTION_BAR_DEFAULT_CONFIG.gap
    return {
      ...ACTION_BAR_DEFAULT_CONFIG,
      ...props.config,
      size,
      gap:
        props.config.gap ?? (props.config.compact === false ? 12 : compactGap),
    }
  })

  const ActionOverflow = defineAsyncComponent({
    loader: () => import('./ActionOverflow.vue'),
    suspensible: false,
  })
  const bar = ref<HTMLElement>()
  const { buttonGroups, narrow, overflowAt } = useActionGroups(
    props,
    () => finalConfig.value.overflowAt
  )
  const groupOrder = ['left', 'center', 'right'] as const
  const actionIconSizes: Record<ActionButtonSize, number> = {
    tiny: 14,
    small: SMALL_ACTION_ICON_SIZE,
    medium: 16,
    large: 18,
  }
  const actionTasks = useActionTask<string>()
  type ActionActivation = { accepted: boolean; deadline: number }
  const cooldowns = new Map<string, ActionActivation>()
  const guardedKeys = ['save', 'submit', 'confirm', 'delete', 'remove']

  /** 首次操作立即执行，时间窗口内丢弃重复触发。过期记录在下次操作时回收。 */
  function acceptCooldown(
    key: string,
    command: ActionItem | ActionDropdownItem,
    activation: ActionActivation
  ) {
    const now = performance.now()
    if ((cooldowns.get(key)?.deadline ?? 0) > now) return false
    const duration =
      command.cooldownMs ??
      (guardedKeys.some(key => key === command.key) ? 300 : 0)
    if (duration > 0 && Number.isFinite(duration)) {
      for (const [id, previous] of cooldowns) {
        if (previous.deadline <= now) cooldowns.delete(id)
      }
      activation.deadline = now + duration
      cooldowns.set(key, activation)
    }
    return true
  }

  const isActionDisabled = (action: ActionItem, taskKey: string): boolean =>
    !!(
      resolveActionState(action.disabled) ||
      action.buttonProps?.disabled ||
      actionTasks.isRunning(taskKey)
    )

  const isActionLoading = (action: ActionItem, taskKey: string): boolean =>
    !!(
      resolveActionState(action.loading) ||
      action.buttonProps?.loading ||
      (action.autoLoading !== false && actionTasks.isRunning(taskKey))
    )

  // 按钮、更多菜单和实际执行入口使用同一组可执行条件。
  const canRunAction = (action: ActionItem, taskKey: string) =>
    resolveActionState(action.show) !== false &&
    !isActionDisabled(action, taskKey) &&
    !isActionLoading(action, taskKey)

  const canRunItem = (item: ActionDropdownItem) =>
    resolveActionState(item.disabled) !== true &&
    resolveActionState(item.show) !== false

  const runAction = async (
    { action, taskKey }: ActionEntry,
    item?: ActionDropdownItem,
    activation: ActionActivation = { accepted: false, deadline: 0 }
  ) => {
    if (!item && action.dropdown?.length) return
    const command = item ?? action
    // 下拉项时间窗口独立，执行中的请求仍共用父动作锁。
    const cooldownKey = item ? JSON.stringify([taskKey, item.key]) : taskKey
    try {
      await actionTasks.run(
        taskKey,
        async () => {
          activation.accepted = true
          if (item) emit('dropdown-click', item, action)
          else emit('action-click', action)
          await command.onClick?.()
        },
        () =>
          canRunAction(action, taskKey) &&
          (!item || canRunItem(item)) &&
          acceptCooldown(cooldownKey, command, activation)
      )
    } catch (error) {
      // 旧请求晚失败时，只能清除它自己的冷却窗口。
      if (cooldowns.get(cooldownKey) === activation) {
        cooldowns.delete(cooldownKey)
      }
      if (item) emit('action-error', error, action, item)
      else emit('action-error', error, action)
      throw error
    }
  }

  const resolveOverflowEntry = ({ action, taskKey }: ActionEntry) => {
    const { label, icon } = resolveLabeledAction(action)
    return {
      label,
      icon,
      disabled: !canRunAction(action, taskKey),
    }
  }

  const ActionButton = defineComponent({
    name: 'ActionButton',
    props: {
      action: {
        type: Object as PropType<ActionItem>,
        required: true,
      },
      taskKey: { type: String, required: true },
    },
    emits: ['click', 'dropdown-select'],
    setup(props, { emit }) {
      const canRun = () => canRunAction(props.action, props.taskKey)
      const resolvedAction = computed(() => resolveLabeledAction(props.action))
      const dropdownOpen = ref(false)
      watchEffect(() => {
        if (
          dropdownOpen.value &&
          (!resolvedAction.value.dropdown?.length || !canRun())
        )
          dropdownOpen.value = false
      })
      const buttonSize = computed(
        () =>
          resolvedAction.value.buttonProps?.size ||
          resolvedAction.value.size ||
          finalConfig.value.size
      )
      const resolvedButtonProps = computed(() =>
        resolveActionButtonProps(resolvedAction.value, themeVars.value)
      )
      const buttonTheme = computed(() => {
        const overrides = resolvedButtonProps.value?.themeOverrides
        if (buttonSize.value !== 'small') return overrides
        return overrides
          ? { ...SMALL_ACTION_BUTTON_THEME, ...overrides }
          : SMALL_ACTION_BUTTON_THEME
      })
      const dropdownOptions = computed(() => {
        const { dropdown } = resolvedAction.value
        if (!dropdown) return []
        const disabled = !canRun()
        return dropdown
          .filter(
            item => item.show === undefined || resolveActionState(item.show)
          )
          .map(item => {
            const { icon } = item
            return {
              key: item.key,
              label: item.label,
              icon: icon ? () => renderActionIcon(icon, 14) : undefined,
              disabled: disabled || resolveActionState(item.disabled),
            }
          })
      })

      const handleDropdownSelect = (key: string) => {
        const item = resolvedAction.value.dropdown?.find(d => d.key === key)
        if (item) emit('dropdown-select', item)
      }

      const createButtonVNode = (menu = false) => {
        const { icon, buttonProps } = resolvedAction.value
        const notifyNativeClick = (event: MouseEvent) => {
          const activation = { accepted: false, deadline: 0 }
          if (menu) {
            if (canRun()) {
              dropdownOpen.value = true
              activation.accepted = true
            }
          } else emit('click', activation)
          if (!activation.accepted) {
            event.preventDefault()
            return
          }
          const listeners = buttonProps?.onClick
          if (Array.isArray(listeners))
            listeners.forEach(listener => listener(event))
          else listeners?.(event)
        }
        const button = h(
          NButton,
          {
            type: resolvedAction.value.type || 'default',
            size: buttonSize.value,
            ...(menu && {
              'aria-expanded': dropdownOpen.value,
              onKeydown: (event: KeyboardEvent) => {
                if (event.key === 'Tab') dropdownOpen.value = false
              },
            }),
            ...resolvedButtonProps.value,
            themeOverrides: buttonTheme.value,
            loading: isActionLoading(props.action, props.taskKey),
            disabled: isActionDisabled(props.action, props.taskKey),
            onClick: notifyNativeClick,
          },
          {
            default: () => resolvedAction.value.label,
            icon:
              icon && !buttonProps?.renderIcon
                ? () =>
                    renderActionIcon(icon, actionIconSizes[buttonSize.value])
                : undefined,
          }
        )

        const { directives } = resolvedAction.value
        // Vue 运行时接受省略的尾部参数，兼容边界无需复制指令数组。
        return directives?.length
          ? withDirectives(button, directives as DirectiveArguments)
          : button
      }

      return () => {
        const { dropdown, tooltip } = resolvedAction.value
        const menu = !!dropdown?.length
        const button = createButtonVNode(menu)
        if (menu) {
          return h(
            NDropdown,
            {
              disabled: !canRun(),
              options: dropdownOptions.value,
              show: dropdownOpen.value,
              'onUpdate:show': (show: boolean) => (dropdownOpen.value = show),
              onClickoutside: () => (dropdownOpen.value = false),
              onSelect: handleDropdownSelect,
            },
            () => button
          )
        }
        return tooltip
          ? h(
              NTooltip,
              { placement: 'top' },
              {
                trigger: () => button,
                default: () => tooltip,
              }
            )
          : button
      }
    },
  })
</script>

<style scoped lang="scss">
  @use './index.scss';
</style>
