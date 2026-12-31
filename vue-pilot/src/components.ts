// ===== 第10.5步 Vue 组件库收口 =====
// 只封装既有 class / 主题令牌（pent-btn、pent-inp、list-item、pui-*、--p-*），
// 不新造视觉语言：五主题、对比度、裁切防护继续走第9步 CSS。
// 文本一律走 Vue 文本节点自动转义，不拼 innerHTML。
import { defineComponent, h, type PropType } from 'vue';

export const PButton = defineComponent({
  name: 'PButton',
  props: {
    style: { type: String, default: '' },
    cls: { type: String, default: '' },
    onClick: { type: Function as PropType<(e: MouseEvent) => void>, default: undefined },
  },
  setup(props, { slots }) {
    return () =>
      h(
        'button',
        {
          class: 'pent-btn pui-btn' + (props.cls ? ' ' + props.cls : ''),
          style: props.style || undefined,
          onClick: props.onClick,
        },
        slots.default ? slots.default() : [],
      );
  },
});

export const PCard = defineComponent({
  name: 'PCard',
  props: {
    style: { type: String, default: '' },
    onClick: { type: Function as PropType<(e: MouseEvent) => void>, default: undefined },
  },
  setup(props, { slots }) {
    return () =>
      h(
        'div',
        {
          class: 'pui-card',
          style:
            'background:var(--cream-card);border:1px solid var(--border-color);border-radius:16px;padding:12px 14px;margin:6px 12px;line-height:1.65;font-size:14px;color:var(--ink);' +
            props.style,
          onClick: props.onClick,
        },
        slots.default ? slots.default() : [],
      );
  },
});

export const PSectionTitle = defineComponent({
  name: 'PSectionTitle',
  props: { text: { type: String, required: true } },
  setup(props) {
    return () => h('div', { class: 'pui-section' }, props.text);
  },
});

export const PEmpty = defineComponent({
  name: 'PEmpty',
  props: {
    icon: { type: String, default: '📭' },
    text: { type: String, required: true },
  },
  setup(props) {
    return () =>
      h('div', { style: 'color:var(--ink-soft);text-align:center;padding:36px' }, [
        props.icon,
        h('br'),
        props.text,
      ]);
  },
});

export const PListItem = defineComponent({
  name: 'PListItem',
  props: {
    style: { type: String, default: '' },
    onClick: { type: Function as PropType<(e: MouseEvent) => void>, default: undefined },
  },
  setup(props, { slots }) {
    return () =>
      h(
        'div',
        {
          class: 'list-item pui-list',
          style: props.style || undefined,
          onClick: props.onClick,
        },
        slots.default ? slots.default() : [],
      );
  },
});

export const PInput = defineComponent({
  name: 'PInput',
  props: {
    id: { type: String, default: undefined },
    modelValue: { type: String, default: '' },
    placeholder: { type: String, default: '' },
    style: { type: String, default: '' },
    onUpdate: { type: Function as PropType<(v: string) => void>, default: undefined },
    onEnter: { type: Function as PropType<() => void>, default: undefined },
  },
  setup(props) {
    return () =>
      h('input', {
        id: props.id,
        class: 'pent-inp',
        style: props.style || undefined,
        placeholder: props.placeholder,
        value: props.modelValue,
        onInput: (e: Event) => props.onUpdate?.((e.target as HTMLInputElement).value),
        onKeydown: (e: KeyboardEvent) => {
          if (e.key === 'Enter') props.onEnter?.();
        },
      });
  },
});


// ===== 方案C第0批 设计系统组件（与 PUI.pds-* 同规范）=====
export const PBlock = defineComponent({
  name: 'PBlock',
  props: { size: { type: String, default: 'm' }, tall: { type: Boolean, default: false },
    onClick: { type: Function as PropType<(e: MouseEvent) => void>, default: undefined } },
  setup(props, { slots }) {
    return () => h('section', {
      class: 'pds-block pds-block--' + (['s','m','l','xl'].includes(props.size) ? props.size : 'm') + (props.tall ? ' pds-block--tall' : ''),
      onClick: props.onClick,
    }, slots.default ? slots.default() : []);
  },
});
export const PChip = defineComponent({
  name: 'PChip',
  props: { on: { type: Boolean, default: false },
    onClick: { type: Function as PropType<(e: MouseEvent) => void>, default: undefined } },
  setup(props, { slots }) {
    return () => h('button', { type: 'button', class: 'pds-chip' + (props.on ? ' on' : ''), onClick: props.onClick },
      slots.default ? slots.default() : []);
  },
});
export const PBadge = defineComponent({
  name: 'PBadge',
  setup(_, { slots }) { return () => h('span', { class: 'pds-badge' }, slots.default ? slots.default() : []); },
});
export const PField = defineComponent({
  name: 'PField',
  props: { label: { type: String, required: true }, hint: { type: String, default: '' }, error: { type: String, default: '' } },
  setup(props, { slots }) {
    return () => h('label', { class: 'pds-field' }, [
      h('span', { class: 'pds-field-label' }, props.label),
      ...(slots.default ? slots.default() : []),
      props.error ? h('span', { class: 'pds-field-error' }, props.error)
        : props.hint ? h('span', { class: 'pds-field-hint' }, props.hint) : null,
    ]);
  },
});
export const PMenuItem = defineComponent({
  name: 'PMenuItem',
  props: { danger: { type: Boolean, default: false },
    onClick: { type: Function as PropType<(e: MouseEvent) => void>, default: undefined } },
  setup(props, { slots }) {
    return () => h('div', { class: 'pds-menu-item' + (props.danger ? ' pds-menu-item--danger' : ''),
      role: 'button', tabindex: 0, onClick: props.onClick }, slots.default ? slots.default() : []);
  },
});
export const PSkeleton = defineComponent({
  name: 'PSkeleton',
  props: { h: { type: Number, default: 18 } },
  setup(props) { return () => h('div', { class: 'pds-skeleton', 'aria-hidden': 'true', style: 'height:' + props.h + 'px' }); },
});
