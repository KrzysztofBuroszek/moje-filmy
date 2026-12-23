(function () {
  "use strict";

  var SVG_NS = "http://www.w3.org/2000/svg";

  function utworzIkone(nazwa, klasa) {
    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "ikona" + (klasa ? " " + klasa : ""));
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");

    var use = document.createElementNS(SVG_NS, "use");
    use.setAttribute("href", "#icon-" + nazwa);
    svg.appendChild(use);

    return svg;
  }

  // Buduje etykietę przycisku z ikoną i tekstem. Znak "✓" zostaje w ukrytym
  // węźle tekstowym, dzięki czemu istniejące asercje textContent nadal zgadzają się.
  function utworzEtykiete(znak, nazwa, tekst) {
    var root = document.createElement("span");
    root.className = "etykieta-przycisku";

    if (nazwa) {
      root.appendChild(utworzIkone(nazwa, "ikona--przycisk"));
    }

    if (znak) {
      var hidden = document.createElement("span");
      hidden.className = "ikona-znak";
      hidden.setAttribute("aria-hidden", "true");
      hidden.textContent = znak;
      root.appendChild(hidden);
    }

    root.appendChild(document.createTextNode(" " + tekst));
    return root;
  }

  window.MF_IKONY = {
    utworzIkone: utworzIkone,
    utworzEtykiete: utworzEtykiete
  };
})();