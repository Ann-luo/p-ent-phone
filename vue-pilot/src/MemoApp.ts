// ===== 第10.4步 试点页：备忘录（Vue 3 渲染函数，runtime-only，无模板编译器）=====
// UI 与旧页一致：同 class（pent-inp/pent-btn/list-item）、同文案、同数据。
// 文本一律走 Vue 文本节点（自动转义），不拼 innerHTML。
import { computed, defineComponent, h, ref } from 'vue';
import {
  memoAdd,
  memoEdit,
  memoLoad,
  memoRemove,
  memoState,
  memoTogglePin,
} from './adapter';
import type { MemoItem } from './contracts';
import { PButton, PEmpty, PInput, PListItem } from './components';

interface Row {
  m: MemoItem;
  i: number;
}

export const MemoApp = defineComponent({
  name: 'MemoApp',
  setup() {
    memoLoad();
    const draft = ref('');
    const rows = computed<Row[]>(() =>
      memoState.items
        .map((m, i) => ({ m, i }))
        .sort((x, y) => Number(!!y.m.pin) - Number(!!x.m.pin) || y.m.d - x.m.d)
        .filter((x) => !memoState.query || x.m.t.indexOf(memoState.query) >= 0),
    );
    const add = (): void => {
      if (memoAdd(draft.value)) draft.value = '';
    };
    return () =>
      h('div', [
        h(
          'div',
          { style: 'display:flex;gap:8px;margin-bottom:10px' },
          [
            h(PInput, {
              id: 'pmemoInp',
              style: 'flex:1',
              placeholder: PI18n.t("51f646fffed1b9"),
              modelValue: draft.value,
              onUpdate: (v: string) => {
                draft.value = v;
              },
              onEnter: add,
            }),
            h(PButton, { onClick: add }, { default: () => PI18n.t("a3030bf8f16dc6") }),
          ],
        ),
        h(PInput, {
          id: 'pmemoSearch',
          style: 'width:100%;margin-bottom:12px;box-sizing:border-box',
          placeholder: PI18n.t("4f7cd1e9dd3927"),
          modelValue: memoState.query,
          onUpdate: (v: string) => {
            memoState.query = v;
          },
        }),
        rows.value.length === 0
          ? h(PEmpty, {
              icon: '📝',
              text: memoState.query ? PI18n.t("8486f545b41378") : PI18n.t("cdadbe5774df92"),
            })
          : null,
        ...rows.value.map((x) =>
          h(PListItem, { style: 'align-items:flex-start', key: x.i + ':' + x.m.d }, { default: () => [
            h(
              'span',
              {
                style: 'cursor:pointer;padding:2px',
                title: PI18n.t("173f88d28ebfb1"),
                onClick: () => memoTogglePin(x.i),
              },
              x.m.pin ? '📌' : '📍',
            ),
            h(
              'span',
              { style: 'flex:1;word-break:break-word', onClick: () => memoEdit(x.i) },
              x.m.t,
            ),
            h(
              'span',
              { style: 'font-size:11px;color:var(--ink-soft)' },
              Number.isFinite(x.m.d) ? new Date(x.m.d).toLocaleDateString() : '',
            ),
            h(
              'span',
              {
                style: 'cursor:pointer;color:#c0392b;padding:2px',
                onClick: () => memoRemove(x.i),
              },
              '✕',
            ),
          ] }),
        ),
      ]);
  },
});
