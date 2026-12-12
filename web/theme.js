// Thème clair / sombre (D-025). Chargé dans <head>, avant l'affichage, pour éviter un flash.
// Choix gardé sur l'appareil : 'auto' (comme le téléphone), 'clair' ou 'sombre'.
(function () {
  var KEY = 'congelo.theme';
  var media = window.matchMedia('(prefers-color-scheme: dark)');
  function choix() {
    try { var t = localStorage.getItem(KEY); return t === 'clair' || t === 'sombre' ? t : 'auto'; } catch (e) { return 'auto'; }
  }
  function appliquer() {
    var t = choix();
    var sombre = t === 'sombre' || (t === 'auto' && media.matches);
    document.documentElement.dataset.theme = sombre ? 'dark' : 'light';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = sombre ? '#0f1720' : '#0b5cab';
  }
  window.congeloTheme = {
    get: choix,
    set: function (t) { try { localStorage.setItem(KEY, t); } catch (e) { /* stockage indisponible */ } appliquer(); },
  };
  if (media.addEventListener) media.addEventListener('change', appliquer); else media.addListener(appliquer);
  appliquer();
})();
