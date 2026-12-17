import { $ } from './core/formatters.js';

export function bindEvents({
    onQueryChange, onSortChange, onPageSizeChange, onPurchaserChange, onCommercialChange, onShowPurchaserChange,
    onViewChange, onGroupByChange, onCloseModal, onRefresh, onDismissUpdate,
    onThemeChange, onSystemThemeChange, isModalOpen, onHideUnlistedChange, onRebateOnlyChange,
}) {
    let searchTimer;

    $('#search').addEventListener('input', event => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => onQueryChange(event.target.value.trim()), 200);
    });
    $('#sort').addEventListener('change', event => onSortChange(event.target.value));
    $('#pageSize').addEventListener('change', event => onPageSizeChange(Number(event.target.value)));
    $('#purchaserFilter').addEventListener('change', event => onPurchaserChange(event.target.value));
    $('#commercialFilter').addEventListener('change', event => onCommercialChange(event.target.value));
    $('#showPurchaser').addEventListener('change', event => onShowPurchaserChange(event.target.checked));
    $('#viewCards').addEventListener('click', () => onViewChange('cards'));
    $('#viewList').addEventListener('click', () => onViewChange('list'));


    document.querySelectorAll('#groupSeg button').forEach(button => button.addEventListener('click', () => {
        onGroupByChange(button.dataset.group);
    }));

    $('#overlay').addEventListener('click', event => {
        if (event.target.id === 'overlay') onCloseModal();
    });
    $('#refreshData').addEventListener('click', onRefresh);
    $('#dismissUpdate').addEventListener('click', onDismissUpdate);
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && isModalOpen()) onCloseModal();
    });
    $('#themeToggle').addEventListener('click', onThemeChange);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', onSystemThemeChange);
    $('#hideUnlisted').addEventListener('change', event => onHideUnlistedChange(event.target.checked));
    $('#rebateOnly').addEventListener('change', event => onRebateOnlyChange(event.target.checked));
    $('#sort').addEventListener('change', event => onSortChange(event.target.value, event.target.dataset.dir));
}

