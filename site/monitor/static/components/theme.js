import { $, cssVar } from '../js/core/formatters.js';

export function applyTheme(theme, persist = false) {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', cssVar('--page'));
    const button = $('#themeToggle');
    const dark = theme === 'dark';
    if (button) {
        button.textContent = dark ? '☀' : '☾';
        button.title = button.ariaLabel = dark ? 'Usar tema claro' : 'Usar tema escuro';
    }
    if (persist) {
        try { localStorage.setItem('theme', theme) } catch { }
    }
}

