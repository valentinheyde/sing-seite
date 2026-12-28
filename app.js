(function () {
  "use strict";

  var LIEDER = [];
  var passwort = ""; // gilt, sobald die Sammlung aufgeschlossen ist
  var schluessel = null; // der daraus abgeleitete Schlüssel, auch für die Notenblätter
  var inhalt = document.getElementById("inhalt");
  var aktuell = null; // das gerade offene Lied
  var wachhalter = null;

  // ---------- kleine Helfer ----------

  function el(tag, attribute) {
    var knoten = document.createElement(tag);
    for (var name in attribute || {}) {
      if (name === "text") knoten.textContent = attribute[name];
      else if (name === "klick") knoten.addEventListener("click", attribute[name]);
      else knoten.setAttribute(name, attribute[name]);
    }
    for (var i = 2; i < arguments.length; i++) {
      if (arguments[i]) knoten.append(arguments[i]);
    }
    return knoten;
  }

  function merke(name, wert) {
    try {
      if (wert === undefined) return localStorage.getItem("sing." + name);
      localStorage.setItem("sing." + name, wert);
    } catch (e) {}
    return null;
  }

  // „Brüder“ wird auch mit „bruder“ oder „brueder“ gefunden.
  function glatt(s) {
    return (s || "")
      .toLowerCase()
      .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function ohneUmlautE(s) {
    return s.replace(/ae/g, "a").replace(/oe/g, "o").replace(/ue/g, "u");
  }

  function bereite(lieder) {
    lieder.forEach(function (lied) {
      var text = lied.strophen.map(function (s) { return s.zeilen.join(" "); }).join(" ");
      var alles = glatt([lied.titel, lied.untertitel, lied.art, lied.von, lied.text, lied.musik,
        lied.stichworte.join(" "), text].join(" "));
      lied.suchtext = alles + " " + ohneUmlautE(alles);
      lied.ersteZeile = lied.strophen.length ? lied.strophen[0].zeilen[0] : "";
    });
    return lieder;
  }

  // mitZugang: hängt das Passwort an, damit ein gescannter Code ohne Tippen hineinführt.
  // Es steht hinter dem #, wird also nicht an den Server geschickt.
  function adresse(lied, mitZugang) {
    var basis = location.origin + location.pathname;
    var ziel = basis + "#/" + (lied ? "lied/" + lied.id : "");
    return mitZugang && passwort ? ziel + "?p=" + encodeURIComponent(passwort) : (lied ? ziel : basis);
  }

  // ---------- Liste ----------

  function zeigeListe() {
    aktuell = null;
    document.title = "Liederbuch";
    inhalt.classList.remove("druck-blatt");
    inhalt.replaceChildren();

    var feld = el("input", {
      type: "search", id: "suche", class: "suche", autocomplete: "off",
      placeholder: "Titel, Textzeile oder Stichwort", "aria-label": "Lieder durchsuchen"
    });
    feld.value = sessionStorage.getItem("sing.suche") || "";
    var zahl = el("p", { class: "zahl", "aria-live": "polite" });
    var liste = el("ul", { class: "liste" });

    function fuelle() {
      var worte = glatt(feld.value).split(" ").filter(Boolean);
      sessionStorage.setItem("sing.suche", feld.value);
      var treffer = LIEDER.filter(function (lied) {
        return worte.every(function (w) { return lied.suchtext.indexOf(w) !== -1; });
      });
      liste.replaceChildren();
      treffer.forEach(function (lied) {
        var unter = lied.untertitel || lied.ersteZeile;
        liste.append(el("li", {},
          el("a", { href: "#/lied/" + lied.id },
            el("span", { class: "liste-titel", text: lied.titel }),
            unter ? el("span", { class: "liste-unter", text: unter }) : null,
            el("span", { class: "liste-marken" },
              lied.art ? el("span", { text: lied.art }) : null,
              lied.noten || lied.blaetter ? el("span", { text: "mit Noten" }) : null))));
      });
      if (!LIEDER.length) zahl.textContent = "Noch keine Lieder in der Sammlung.";
      else if (!treffer.length) zahl.textContent = "Kein Lied passt zu „" + feld.value.trim() + "“.";
      else if (worte.length) zahl.textContent = treffer.length + " von " + LIEDER.length + " Liedern";
      else zahl.textContent = LIEDER.length === 1 ? "1 Lied" : LIEDER.length + " Lieder";
    }

    feld.addEventListener("input", fuelle);
    inhalt.append(el("h1", { class: "seitentitel", text: "Zum Mitsingen" }), feld, zahl, liste);
    fuelle();
  }

  // ---------- ein Lied ----------

  var STUFEN = [0.85, 1, 1.2, 1.45, 1.75];
  var BLATT_STUFEN = [1, 1, 1.5, 2.1, 2.8]; // A+ vergrößert auch die Notenblätter (dann seitlich schiebbar)

  function setzeSchrift(stufe) {
    stufe = Math.max(0, Math.min(STUFEN.length - 1, stufe));
    merke("schrift", String(stufe));
    document.documentElement.style.setProperty("--schrift", STUFEN[stufe]);
    document.documentElement.style.setProperty("--blatt", BLATT_STUFEN[stufe]);
    return stufe;
  }

  function zeigeLied(lied) {
    aktuell = lied;
    document.title = lied.titel + " · Liederbuch";
    inhalt.replaceChildren();
    window.scrollTo(0, 0);

    var stufe = setzeSchrift(parseInt(merke("schrift") || "1", 10));
    var noten = lied.noten ? el("div", { id: "noten", class: "noten" }) : null;
    var blaetter = lied.blaetter ? el("div", { class: "blaetter" }) : null;
    if (blaetter) ladeBlaetter(lied, blaetter);

    var werkzeug = el("div", { class: "werkzeug" },
      el("button", {
        type: "button", class: "knopf", "aria-label": "Schrift kleiner", text: "A−",
        klick: function () { stufe = setzeSchrift(stufe - 1); }
      }),
      el("button", {
        type: "button", class: "knopf knopf-gross", "aria-label": "Schrift größer", text: "A+",
        klick: function () { stufe = setzeSchrift(stufe + 1); }
      }),
      el("button", { type: "button", class: "knopf", text: "Drucken", klick: drucke }));

    var text = el("div", { class: "liedtext" });
    lied.strophen.forEach(function (strophe) {
      var absatz = el("p", { class: "strophe" });
      if (strophe.marke) absatz.append(el("span", { class: "strophe-marke", text: strophe.marke }));
      strophe.zeilen.forEach(function (zeile) {
        absatz.append(el("span", { class: "zeile", text: zeile }));
      });
      text.append(absatz);
    });

    var angaben = el("dl", { class: "angaben" });
    [["Von", lied.von], ["Text", lied.text], ["Musik", lied.musik], ["Quelle", lied.quelle]].forEach(function (paar) {
      if (paar[1]) angaben.append(el("dt", { text: paar[0] }), el("dd", { text: paar[1] }));
    });

    // Nur auf dem Ausdruck: Code, der vom Zettel zum Lied am Handy führt.
    var druckCode = el("div", { class: "druck-code", "aria-hidden": "true" });
    druckCode.innerHTML = qrBild(adresse(lied, true));
    druckCode.append(el("span", { text: "Am Handy mitsingen: " + adresse(lied).replace(/^https?:\/\//, "") }));

    // Bis zu drei Ansichten: nur der Text, neu gesetzte Noten (mit Text darunter), das Originalblatt.
    var arten = [];
    if (lied.strophen.length) arten.push(["text", "Nur Text"]);
    if (noten) arten.push(["noten", blaetter ? "Noten" : "Mit Noten"]);
    if (blaetter) arten.push(["blatt", noten ? "Originalblatt" : "Notenblatt"]);
    var knoepfe = {};
    function zeige(art, merken) {
      if (merken) merke("ansicht", art);
      if (noten) noten.hidden = art !== "noten";
      if (blaetter) blaetter.hidden = art !== "blatt";
      text.hidden = art === "blatt";
      // Gedruckt wird immer mit Noten: das Originalblatt, wenn es gerade gezeigt wird oder
      // es keine neu gesetzten Noten gibt, sonst die gesetzten Noten mit Text.
      inhalt.classList.toggle("druck-blatt", !!blaetter && (art === "blatt" || !noten));
      for (var name in knoepfe) knoepfe[name].setAttribute("aria-pressed", String(name === art));
      if (art === "noten") zeichneNoten();
    }
    var schalter = null;
    if (arten.length > 1) {
      schalter = el("div", { class: "schalter", role: "group", "aria-label": "Ansicht" });
      arten.forEach(function (a) {
        knoepfe[a[0]] = el("button", { type: "button", class: "knopf", text: a[1], klick: function () { zeige(a[0], true); } });
        schalter.append(knoepfe[a[0]]);
      });
    }
    // Ohne gemerkte Wahl: am Handy der Text, auf breiten Bildschirmen die Noten.
    var wunsch = merke("ansicht") || (window.innerWidth < 600 ? "text" : "noten");
    var folge = { text: ["text", "noten", "blatt"], noten: ["noten", "blatt", "text"], blatt: ["blatt", "noten", "text"] }[wunsch] || ["text", "noten", "blatt"];
    var vorhanden = arten.map(function (a) { return a[0]; });
    var start = folge.filter(function (a) { return vorhanden.indexOf(a) !== -1; })[0];

    [
      el("a", { class: "zurueck", href: "#/", text: "← Alle Lieder" }),
      el("h1", { class: "liedtitel", text: lied.titel }),
      lied.untertitel ? el("p", { class: "lieduntertitel", text: lied.untertitel }) : null,
      lied.art ? el("p", { class: "liedart", text: lied.art }) : null,
      schalter, werkzeug, noten, blaetter, text, angaben, druckCode
    ].forEach(function (teil) { if (teil) inhalt.append(teil); });

    zeige(start, false);
    haltWach();
  }

  // Notenblätter liegen verschlüsselt auf dem Server; sie werden geholt, aufgeschlossen und als Bild gezeigt.
  var blattAdressen = [];
  function raeumeBlaetter() {
    blattAdressen.forEach(function (a) { URL.revokeObjectURL(a); });
    blattAdressen = [];
  }
  function ladeBlaetter(lied, ziel) {
    lied.blaetter.forEach(function (blatt, nr) {
      var bild = el("img", {
        width: blatt.b, height: blatt.h, decoding: "async",
        alt: "Notenblatt: " + lied.titel + (lied.blaetter.length > 1 ? ", Blatt " + (nr + 1) : "")
      });
      var rahmen = el("div", { class: "blatt" }, bild);
      ziel.append(rahmen);
      fetch("blaetter/" + blatt.d)
        .then(function (antwort) {
          if (!antwort.ok) throw new Error(antwort.status);
          return antwort.arrayBuffer();
        })
        .then(function (roh) {
          return crypto.subtle.decrypt({ name: "AES-GCM", iv: new Uint8Array(roh, 0, 12) }, schluessel, new Uint8Array(roh, 12));
        })
        .then(function (klar) {
          if (aktuell !== lied) return;
          var a = URL.createObjectURL(new Blob([klar], { type: "image/jpeg" }));
          blattAdressen.push(a);
          bild.src = a;
        })
        .catch(function () {
          rahmen.replaceChildren(el("p", { class: "hinweis", text: "Dieses Notenblatt ließ sich nicht laden. Ohne Netz gehen nur Blätter, die auf diesem Gerät schon einmal offen waren." }));
        });
    });
  }

  // Silben bekommen ein festes Leerzeichen angehängt, sonst setzt die Notenschrift
  // sie so dicht, dass „Men-schensind“ wie ein Wort aussieht.
  function mitLuft(silben) {
    return silben.split(" ").map(function (s) {
      return /[^\-_*|]$/.test(s) ? s + "~" : s;
    }).join(" ");
  }

  // Baut den Notentext für die angegebenen Zeilen (jede Zeile: eine Liste von Takten).
  function abcText(noten, zeilen) {
    var strophen = noten.takte.reduce(function (n, t) { return Math.max(n, t.w.length); }, 0);
    var text = [noten.kopf];
    zeilen.forEach(function (gruppe) {
      text.push(gruppe.map(function (t) { return t.m; }).join(" "));
      for (var s = 0; s < strophen; s++) {
        var silben = gruppe.map(function (t) { return mitLuft(t.w[s] || ""); }).join(" | ");
        if (silben.replace(/[|\s]/g, "")) text.push("w: " + silben);
      }
    });
    return text.join("\n");
  }

  function notenSatz(silbenGroesse) {
    return {
      oneSvgPerLine: true,
      paddingleft: 0, paddingright: 0, paddingtop: 2, paddingbottom: 6,
      add_classes: true,
      format: {
        vocalfont: "Helvetica " + silbenGroesse,
        gchordfont: "Helvetica 13 bold",
        annotationfont: "Helvetica 13",
        tempofont: "Helvetica 12 bold"
      }
    };
  }

  // Wie breit wird eine Zeile mindestens? Dafür wird sie unsichtbar und so eng wie möglich gesetzt.
  var messfeld = el("div", { class: "messfeld", "aria-hidden": "true" });
  document.body.append(messfeld);
  function mindestBreite(noten, gruppe, silbenGroesse) {
    var satz = notenSatz(silbenGroesse);
    satz.staffwidth = 60;
    window.ABCJS.renderAbc(messfeld, abcText(noten, [gruppe]), satz);
    var svg = messfeld.querySelector("svg");
    var breite = svg ? parseFloat(svg.getAttribute("width")) : 0;
    messfeld.replaceChildren();
    return breite;
  }

  // Verteilt die Takte auf Zeilen. Zuerst gleichmäßig (vier je Zeile, sonst zwei); passt das
  // nicht in die Breite, bekommt jede Zeile so viele Takte, wie hineingehen (höchstens zwei).
  function teileZeilen(noten, platz, silbenGroesse, hoechstens) {
    var takte = noten.takte;
    function passt(gruppe) { return mindestBreite(noten, gruppe, silbenGroesse) <= platz; }
    for (var je = hoechstens; je >= 2; je = je / 2) {
      var zeilen = [];
      for (var i = 0; i < takte.length; i += je) zeilen.push(takte.slice(i, i + je));
      if (zeilen.every(passt)) return zeilen;
    }
    var frei = [];
    for (var k = 0; k < takte.length;) {
      var paar = takte.slice(k, k + 2);
      var gruppe = paar.length === 2 && passt(paar) ? paar : [takte[k]];
      frei.push(gruppe);
      k += gruppe.length;
    }
    return frei;
  }

  var zeilenMerker = {};

  // Zeichnet die Noten passend zur Breite. Verkleinert wird höchstens auf rund 70 %,
  // darunter kommen weniger Takte in die Zeile.
  function zeichneNoten(druckBreite) {
    var ziel = document.getElementById("noten");
    if (!ziel || !aktuell || !aktuell.noten || (ziel.hidden && !druckBreite)) return;
    var breite = druckBreite || ziel.clientWidth;
    if (!breite) return;
    var schmal = !druckBreite && breite < 600;
    var silbenGroesse = schmal ? 13 : 12;
    var platz = Math.round(breite / (schmal ? 0.74 : 0.7));
    var name = aktuell.id + ":" + platz + ":" + silbenGroesse;
    var zeilen = zeilenMerker[name] ||
      (zeilenMerker[name] = teileZeilen(aktuell.noten, platz, silbenGroesse, schmal ? 2 : 4));

    var satz = notenSatz(silbenGroesse);
    satz.staffwidth = Math.max(breite, Math.min(platz, 760)) - 16;
    window.ABCJS.renderAbc(ziel, abcText(aktuell.noten, zeilen), satz);

    // Alle Zeilen im selben Maßstab auf die verfügbare Breite bringen.
    ziel.removeAttribute("style");
    var bilder = Array.prototype.slice.call(ziel.querySelectorAll("svg"));
    var weite = Math.max.apply(null, bilder.map(function (b) { return parseFloat(b.getAttribute("width")) || 0; }));
    bilder.forEach(function (bild) {
      // Jede Zeile ist ein Ausschnitt aus dem ganzen Notenbild; der Ausschnitt bleibt, nur die Breite wird gleich.
      var alt = (bild.getAttribute("viewBox") || "").split(/[\s,]+/).map(parseFloat);
      var h = parseFloat(bild.getAttribute("height"));
      if (alt.length === 4 && !alt.some(isNaN)) bild.setAttribute("viewBox", alt[0] + " " + alt[1] + " " + weite + " " + alt[3]);
      else bild.setAttribute("viewBox", "0 0 " + weite + " " + h);
      bild.removeAttribute("height");
      bild.setAttribute("width", "100%");
      bild.removeAttribute("style");
      if (bild.parentNode !== ziel) bild.parentNode.removeAttribute("style");
    });
    ziel.dataset.breite = String(breite);
  }

  // Manche Umgebungen verschlucken den Druckbefehl (etwa die Seite als App auf dem
  // iPhone-Startbildschirm oder Browser innerhalb anderer Apps). Dann kommt ein Hinweis.
  var druckKam = false;
  window.addEventListener("beforeprint", function () { druckKam = true; });
  function drucke() {
    druckKam = false;
    var alt = document.getElementById("druck-hinweis");
    if (alt) alt.remove();
    try { window.print(); } catch (e) {}
    setTimeout(function () {
      var werkzeug = document.querySelector(".werkzeug");
      if (druckKam || !werkzeug) return;
      werkzeug.after(el("p", {
        id: "druck-hinweis", class: "hinweis", role: "status",
        text: "Hier lässt sich der Druck nicht direkt starten. Öffne die Seite in Safari oder Chrome " +
          "und nimm dort „Teilen“ bzw. das Menü und dann „Drucken“. Am Rechner geht auch Cmd+P / Strg+P."
      }));
    }, 1500);
  }

  // A4 hoch mit 15 mm Rand: rund 680 Bildpunkte Satzbreite.
  window.addEventListener("beforeprint", function () {
    var ziel = document.getElementById("noten");
    if (ziel) { ziel.dataset.warVersteckt = ziel.hidden ? "ja" : ""; ziel.hidden = false; }
    zeichneNoten(680);
  });
  window.addEventListener("afterprint", function () {
    var ziel = document.getElementById("noten");
    if (ziel && ziel.dataset.warVersteckt) ziel.hidden = true;
    zeichneNoten();
  });

  var warteAufGroesse = null;
  window.addEventListener("resize", function () {
    clearTimeout(warteAufGroesse);
    warteAufGroesse = setTimeout(function () {
      var ziel = document.getElementById("noten");
      if (window.matchMedia("print").matches) return;
      if (ziel && ziel.dataset.breite !== String(ziel.clientWidth)) zeichneNoten();
    }, 150);
  });

  // Bildschirm anlassen, solange ein Lied offen ist (wo der Browser das kann).
  function haltWach() {
    if (!aktuell || !navigator.wakeLock || document.visibilityState !== "visible") return;
    navigator.wakeLock.request("screen").then(function (w) { wachhalter = w; }).catch(function () {});
  }
  function lassLos() {
    if (wachhalter) { wachhalter.release().catch(function () {}); wachhalter = null; }
  }
  document.addEventListener("visibilitychange", haltWach);

  // ---------- QR-Code ----------

  function qrBild(ziel) {
    var code = window.qrcode(0, "M");
    code.addData(ziel);
    code.make();
    return code.createSvgTag({ cellSize: 8, margin: 16, scalable: true });
  }

  var dialog = document.getElementById("qr-dialog");
  var qrWahl = document.getElementById("qr-wahl");
  var qrZiel = "alle";

  function zeigeQr() {
    var lied = qrZiel === "lied" ? aktuell : null;
    var ziel = adresse(lied);
    document.getElementById("qr-titel").textContent = lied ? lied.titel : "Liederbuch";
    document.getElementById("qr-bild").innerHTML = qrBild(adresse(lied, true));
    document.getElementById("qr-adresse").textContent = ziel.replace(/^https?:\/\//, "");
    qrWahl.hidden = !aktuell;
    qrWahl.querySelectorAll("button").forEach(function (b) {
      b.setAttribute("aria-pressed", String(b.dataset.ziel === qrZiel));
    });
    document.getElementById("qr-teilen").dataset.ziel = adresse(lied, true);
  }

  document.getElementById("knopf-qr").addEventListener("click", function () {
    qrZiel = aktuell ? "lied" : "alle";
    zeigeQr();
    dialog.showModal();
  });
  qrWahl.addEventListener("click", function (e) {
    var knopf = e.target.closest("button");
    if (!knopf) return;
    qrZiel = knopf.dataset.ziel;
    zeigeQr();
  });
  document.getElementById("qr-zu").addEventListener("click", function () { dialog.close(); });
  dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });

  var teilen = document.getElementById("qr-teilen");
  teilen.addEventListener("click", function () {
    var ziel = teilen.dataset.ziel;
    var titel = document.getElementById("qr-titel").textContent;
    if (navigator.share) {
      navigator.share({ title: titel, url: ziel }).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(ziel).then(function () {
        teilen.textContent = "Link kopiert";
        setTimeout(function () { teilen.textContent = "Link teilen"; }, 1800);
      }).catch(function () {});
    }
  });
  if (!navigator.share) teilen.textContent = "Link kopieren";
  if (!navigator.share && !navigator.clipboard) teilen.hidden = true;

  // ---------- hell / dunkel ----------

  var knopfThema = document.getElementById("knopf-thema");
  var dunkelImSystem = window.matchMedia("(prefers-color-scheme: dark)");

  function istDunkel() {
    var t = document.documentElement.dataset.thema;
    return t ? t === "dunkel" : dunkelImSystem.matches;
  }
  function zeigeThema() {
    knopfThema.textContent = istDunkel() ? "Hell" : "Dunkel";
    var farbe = getComputedStyle(document.documentElement).getPropertyValue("--grund").trim();
    document.querySelector('meta[name="theme-color"]').setAttribute("content", farbe);
  }
  knopfThema.addEventListener("click", function () {
    var neu = istDunkel() ? "hell" : "dunkel";
    document.documentElement.dataset.thema = neu;
    merke("thema", neu);
    zeigeThema();
  });
  dunkelImSystem.addEventListener("change", zeigeThema);
  zeigeThema();

  // ---------- Wegweiser ----------

  function weiche() {
    lassLos();
    raeumeBlaetter();
    if (dialog.open) dialog.close();
    if (!LIEDER.length && !passwort) return;
    var m = location.hash.match(/^#\/lied\/([a-z0-9-]+)/);
    var lied = m && LIEDER.filter(function (l) { return l.id === m[1]; })[0];
    if (lied) return zeigeLied(lied);
    zeigeListe();
    if (m) {
      inhalt.prepend(el("p", { class: "hinweis", text: "Dieses Lied gibt es in der Sammlung nicht (mehr). Hier sind alle:" }));
    }
  }
  window.addEventListener("hashchange", weiche);

  // ---------- Zugang ----------
  // Die Lieder liegen verschlüsselt in lieder.js. Das Passwort schließt sie auf; es wird auf
  // dem Gerät gemerkt. Das ist ein einfacher Schutz für eine private Sammlung, kein Tresor.

  function glattesPasswort(p) {
    return (p || "").normalize("NFC").trim().toLowerCase();
  }
  function bytes(base64) {
    return Uint8Array.from(atob(base64), function (z) { return z.charCodeAt(0); });
  }
  function schliesseAuf(versuch) {
    var v = window.LIEDER_VERSCHLOSSEN;
    var p = glattesPasswort(versuch);
    var versuchSchluessel = null;
    if (!v || !p || !window.crypto || !crypto.subtle) return Promise.reject(new Error("geht nicht"));
    return crypto.subtle.importKey("raw", new TextEncoder().encode(p), "PBKDF2", false, ["deriveKey"])
      .then(function (roh) {
        return crypto.subtle.deriveKey(
          { name: "PBKDF2", salt: bytes(v.salz), iterations: v.runden, hash: "SHA-256" },
          roh, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
      })
      .then(function (s) {
        versuchSchluessel = s;
        return crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(v.iv) }, s, bytes(v.daten));
      })
      .then(function (klar) {
        LIEDER = bereite(JSON.parse(new TextDecoder().decode(klar)));
        passwort = p;
        schluessel = versuchSchluessel;
        merke("passwort", p);
      });
  }

  function zeigeTuer(falsch) {
    document.body.classList.add("zu");
    var feld = el("input", {
      type: "password", id: "passwort", class: "suche", autocomplete: "current-password",
      autocapitalize: "none", "aria-label": "Passwort", placeholder: "Passwort"
    });
    // Ohne gesicherte Verbindung kann der Browser nicht entschlüsseln; das ist kein falsches Passwort.
    var unsicher = !window.crypto || !crypto.subtle;
    if (unsicher) {
      falsch = "Diese Seite braucht eine gesicherte Verbindung. Bitte die Adresse mit https:// am Anfang öffnen.";
    }
    var meldung = el("p", { class: "tuer-meldung", role: "alert", text: falsch || "" });
    var knopf = el("button", { type: "submit", class: "knopf knopf-haupt", text: "Öffnen" });
    var form = el("form", { class: "tuer" },
      el("h1", { class: "seitentitel", text: "Privates Liederbuch" }),
      el("p", { text: "Diese Sammlung ist für Familie und Freunde zum gemeinsamen Singen gedacht und nicht öffentlich. Das Passwort bekommst Du von dem, der Dich eingeladen hat, oder über den QR-Code." }),
      feld, knopf, meldung);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (unsicher) return;
      knopf.disabled = true;
      meldung.textContent = "";
      schliesseAuf(feld.value).then(oeffne, function () {
        knopf.disabled = false;
        meldung.textContent = "Das Passwort passt nicht.";
        feld.select();
      });
    });
    inhalt.replaceChildren(form);
    feld.focus();
  }

  function oeffne() {
    document.body.classList.remove("zu");
    weiche();
  }

  // Passwort aus dem gescannten Link nehmen und gleich wieder aus der Adresszeile entfernen.
  var ausLink = location.hash.match(/[?&]p=([^&]*)/);
  if (ausLink) {
    history.replaceState(null, "", location.pathname + location.hash.replace(/\?.*$/, ""));
  }
  var versuche = [ausLink && decodeURIComponent(ausLink[1]), merke("passwort")].filter(Boolean);
  (function probiere() {
    if (!versuche.length) return zeigeTuer(ausLink ? "Der Link passt nicht mehr zum aktuellen Passwort." : "");
    schliesseAuf(versuche.shift()).then(oeffne, probiere);
  })();

  // Einmal geladen, geht die Sammlung auch ohne Netz auf.
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
})();
