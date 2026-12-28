// Läuft vor dem ersten Zeichnen, damit die Seite im Dunkeln nicht erst hell aufblitzt.
(function () {
  try {
    var t = localStorage.getItem("sing.thema");
    if (t === "hell" || t === "dunkel") document.documentElement.dataset.thema = t;
  } catch (e) {}
})();
