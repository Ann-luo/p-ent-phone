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
