import { esc } from '../js/core/formatters.js';

const registro = new WeakMap();
const seta = dir => (dir === 'desc' ? '↓' : '↑');

/** Transforma um <select> em botão com lista. Clicar na opção já escolhida inverte a ordem. */
export function orderedSelect(select) {
    const wrap = document.createElement('span');
    wrap.className = 'ordered-select';
    select.before(wrap);
    select.hidden = true;

    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = 'ordered-trigger';
    trigger.id = `${select.id}Trigger`;
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');

    const menu = document.createElement('div');
    menu.className = 'ordered-menu';
    menu.setAttribute('role', 'listbox');
    menu.hidden = true;
    wrap.append(trigger, menu, select);

    const fechar = () => {
        menu.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
    };

    const render = () => {
        const dir = select.dataset.dir || 'asc';
        const atual = select.options[select.selectedIndex];
        trigger.innerHTML = `<span>${esc(atual?.text ?? '')}</span><span class="ordered-dir">${seta(dir)}</span>`;
        trigger.title = 'Clique de novo na opção atual para inverter a ordem';
        menu.replaceChildren(...[...select.options].map(opt => {
            const ativo = opt.value === select.value;
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'ordered-option';
            b.setAttribute('role', 'option');
            b.setAttribute('aria-selected', String(ativo));
            b.dataset.value = opt.value;
            b.innerHTML = `<span>${esc(opt.text)}</span>${ativo ? `<span class="ordered-dir">${seta(dir)}</span>` : ''}`;
            return b;
        }));
    };

    trigger.addEventListener('click', event => {
        event.preventDefault();
        const abrir = menu.hidden;
        if (abrir) render();
        menu.hidden = !abrir;
        trigger.setAttribute('aria-expanded', String(abrir));
    });

    menu.addEventListener('click', event => {
        const b = event.target.closest('.ordered-option');
        if (!b) return;
        event.preventDefault();
        const value = b.dataset.value;
        let dir;
        if (value === select.value) {
            dir = (select.dataset.dir || 'asc') === 'asc' ? 'desc' : 'asc';
        } else {
            dir = [...select.options].find(o => o.value === value)?.dataset.dir || 'asc';
        }
        select.value = value;
        select.dataset.dir = dir;
        fechar();
        render();
        select.dispatchEvent(new Event('change', { bubbles: true }));
    });

    wrap.addEventListener('keydown', event => {
        if (event.key === 'Escape') { fechar(); trigger.focus(); }
    });
    document.addEventListener('click', event => {
        const path = event.composedPath();
        if (path.includes(wrap)) return;
        if (event.target.closest?.(`label[for="${trigger.id}"]`)) return;
        fechar();
    });

    registro.set(select, render);
    render();
}

/** Redesenha o botão depois de mudar valor, direção ou opções do select. */
export function refreshOrderedSelect(select) {
    registro.get(select)?.();
}
