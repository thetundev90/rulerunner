// iPhone only: keeps progress in the app's own storage (iOS may clear a web page's) and vibrates. Loaded in place of game.js, which it starts.
const Native = (() => {
  const plug = n => capacitorExports.registerPlugin(n), Prefs = plug('Preferences'), Haptics = plug('Haptics');
  let writing = Promise.resolve();
  return {
    async start(key) {
      try { const { value } = await Prefs.get({ key }); if (value) localStorage.setItem(key, value); } catch (e) { console.warn('No saved progress', e); }
      const s = document.createElement('script'); s.src = 'game.js'; s.onload = () => Ads.start(); document.body.append(s);
    },
    save(key, value) { writing = writing.then(() => Prefs.set({ key, value })).catch(() => {}); return writing; },
    buzz(style) { Haptics.impact({ style }).catch(() => {}); },
  };
})();
Native.start('rule-runner-1');
