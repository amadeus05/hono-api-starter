import { createApp, h, ref, render, type VNode } from 'vue';
import { ArrowDownUp } from '@lucide/vue';
import fonts from '@fontsource-variable/manrope/index.css?inline';
import theme from './styles/theme.css?raw';
import BaseButton from './components/ui/BaseButton.vue';
import BaseSearchField from './components/ui/BaseSearchField.vue';
import BaseSelect from './components/ui/BaseSelect.vue';
import BaseTextControl from './components/ui/BaseTextControl.vue';
import ToastHost from './components/ui/ToastHost.vue';
import { toast, type ToastKind } from './composables/useToast';

const selector =
    'input:not([type=hidden], [type=file], [type=checkbox], [type=radio], [type=range]), textarea, button.button, button.icon-button, button.page-button, button.nav-link, a.button, a.icon-button';
const mounted = new WeakMap<Element, HTMLElement>();

export function installLegacyTheme() {
    const style = document.createElement('style');
    style.textContent =
        fonts +
        '\n@scope (#app, #legacy-dialog-layer, [data-shared-toasts]) {\n' +
        theme.replace(':root {', ':scope {') +
        '\n}';
    document.head.append(style);
    document.documentElement.classList.add('shared-ui');
    const notifications = document.createElement('div');
    notifications.setAttribute('data-shared-toasts', '');
    document.body.append(notifications);
    createApp(ToastHost).mount(notifications);

    // Legacy templates replace whole sections. Dispose Vue controls when those sections go away.
    const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
            for (const node of mutation.removedNodes) {
                if (!(node instanceof HTMLElement) || node.isConnected) continue;
                for (const control of [node, ...node.querySelectorAll('[data-shared-control]')]) {
                    const host = mounted.get(control);
                    if (!host) continue;
                    mounted.delete(control);
                    render(null, host);
                }
            }
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });
}

export function notify(text: string, kind: ToastKind = 'info') {
    toast[kind](text);
}

interface Picker {
    value: string;
    options: { value: string; label: string }[];
    label: string;
    sort?: boolean;
    onChange: (value: string) => void;
}

export function mountLegacySelect(host: HTMLElement, picker: Picker) {
    const value = ref(picker.value);
    // Keep the menu within the native top layer and give it the same lifetime as its trigger.
    const container = document.createElement('div');
    const portalTarget = document.createElement('div');
    host.append(container, portalTarget);
    host.setAttribute('data-shared-control', '');
    mounted.set(host, container);
    render(
        h({
            setup: () => () =>
                h(
                    BaseSelect,
                    {
                        modelValue: value.value,
                        options: picker.options,
                        portalTarget,
                        'aria-label': picker.label,
                        'onUpdate:modelValue': (next) => {
                            if (typeof next !== 'string') return;
                            value.value = next;
                            picker.onChange(next);
                        },
                    },
                    picker.sort
                        ? { leading: () => h(ArrowDownUp, { size: 16, 'aria-hidden': true }) }
                        : {},
                ),
        }),
        container,
    );
}

function renderControl(original: HTMLElement, vnode: VNode) {
    const host = document.createElement('div');
    render(vnode, host);
    const control = host.firstElementChild;
    if (!control) return;
    control.setAttribute('data-shared-control', '');
    mounted.set(control, host);
    original.replaceWith(control);
}

function button(
    original: HTMLButtonElement | HTMLAnchorElement,
    attributes: Record<string, string>,
) {
    const { classList } = original;
    const icon = original.querySelector(':scope > svg');
    const iconAttributes =
        icon && Object.fromEntries(Array.from(icon.attributes, ({ name, value }) => [name, value]));
    const content = original.cloneNode(true) as HTMLElement;
    content.querySelector(':scope > svg')?.remove();
    for (const label of content.querySelectorAll('.control-label'))
        label.classList.remove('control-label');

    const iconOnly = Boolean(icon && !content.textContent?.trim());
    const navigation = classList.contains('nav-link');
    const variant = navigation
        ? 'navigation'
        : classList.contains('danger')
          ? 'danger'
          : classList.contains('primary')
            ? 'primary'
            : original.matches('.secondary, .stage-trigger, .sort-control, .login-button')
              ? 'secondary'
              : 'ghost';

    return h(
        BaseButton,
        {
            ...attributes,
            variant,
            type:
                original instanceof HTMLButtonElement && original.type === 'submit'
                    ? 'submit'
                    : 'button',
            size: iconOnly || classList.contains('page-button') ? 'sm' : 'md',
            iconOnly,
            block: navigation,
        },
        {
            ...(icon
                ? { leading: () => h('svg', { ...iconAttributes, innerHTML: icon.innerHTML }) }
                : {}),
            ...(iconOnly ? {} : { default: () => h('span', { innerHTML: content.innerHTML }) }),
        },
    );
}

export function enhanceControls(root: ParentNode) {
    for (const search of root.querySelectorAll<HTMLElement>('.search-field')) {
        if (mounted.has(search)) continue;
        const input = search.querySelector('input');
        if (!input) continue;
        renderControl(
            search,
            h(BaseSearchField, {
                ...Object.fromEntries(
                    Array.from(input.attributes, ({ name, value }) => [name, value]),
                ),
                value: input.value,
                wrapperClass: search.className,
                shortcut: search.querySelector('kbd')?.textContent?.trim(),
            }),
        );
    }
    for (const label of root.querySelectorAll<HTMLLabelElement>('label.field')) {
        const text = Array.from(label.childNodes).find(
            (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
        );
        if (text) {
            const caption = document.createElement('span');
            caption.className = 'field-label';
            caption.textContent = text.textContent?.trim() || '';
            label.replaceChild(caption, text);
        } else {
            label.querySelector(':scope > span:not([class])')?.classList.add('field-label');
        }
    }
    for (const element of root.querySelectorAll<HTMLElement>(selector)) {
        if (mounted.has(element) || element.closest('.search-control')) continue;
        const attributes = Object.fromEntries(
            Array.from(element.attributes, ({ name, value }) => [name, value]),
        );
        if (element instanceof HTMLButtonElement || element instanceof HTMLAnchorElement) {
            renderControl(element, button(element, attributes));
        } else if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
            renderControl(
                element,
                h(BaseTextControl, {
                    ...attributes,
                    value: element.value,
                    multiline: element instanceof HTMLTextAreaElement,
                    variant: element.id === 'draft' ? 'editor' : undefined,
                }),
            );
        }
    }
}
