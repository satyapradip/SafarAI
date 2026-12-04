export const THEME_STORAGE_KEY = 'safarai.color-theme';

// Runs before paint so navigation, browser controls and the page use the same theme.
export const THEME_PREPAINT_SCRIPT = `(() => {
  const root = document.documentElement;
  const preference = window.matchMedia('(prefers-color-scheme: dark)');
  const key = ${JSON.stringify(THEME_STORAGE_KEY)};
  const sync = () => {
    let saved;
    try { saved = window.localStorage.getItem(key); } catch {}
    const selected = root.dataset.themeOverride || saved;
    root.dataset.theme = selected === 'dark' || selected === 'light'
      ? selected : preference.matches ? 'dark' : 'light';
  };
  sync();
  preference.addEventListener('change', sync);
  window.addEventListener('storage', (event) => {
    if (event.key === key || event.key === null) sync();
  });
})();`;
