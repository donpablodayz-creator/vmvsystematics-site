(() => {
  "use strict";

  const translations = {
    en: {
      title: "VMV Systematics — Proprietary trading company",
      meta: "VMV Systematics is a proprietary trading firm. It develops and executes quantitative and algorithmic strategies across financial markets, trading exclusively its own capital.",
      headlineTop: "Quantitative research.",
      headlineBottom: "Systematic execution.",
      description: "VMV Systematics is a proprietary trading firm. It develops and executes quantitative and algorithmic strategies across financial markets, trading exclusively its own capital.",
      notice: "VMV Systematics does not manage third-party funds, provide investment services to third parties or solicit the public.",
      contact: "Contact",
      legal: "Legal notice",
      footer: "Proprietary trading company",
      languageLabel: "Language"
    },
    fr: {
      title: "VMV Systematics — Trading pour compte propre",
      meta: "VMV Systematics est une société de trading pour compte propre. Elle développe et exécute des stratégies quantitatives et algorithmiques sur les marchés financiers, exclusivement avec ses fonds propres.",
      headlineTop: "Recherche quantitative.",
      headlineBottom: "Exécution systématique.",
      description: "VMV Systematics est une société de trading pour compte propre. Elle développe et exécute des stratégies quantitatives et algorithmiques sur les marchés financiers, exclusivement avec ses fonds propres.",
      notice: "VMV Systematics ne gère pas de fonds de tiers, ne fournit aucun service d'investissement à des tiers et ne sollicite pas le public.",
      contact: "Contact",
      legal: "Mentions légales",
      footer: "Société de trading pour compte propre",
      languageLabel: "Langue"
    }
  };

  const preferenceKey = "vmv-language";
  const supported = (value) => value === "en" || value === "fr";

  function readStorage(type, key) {
    try { return window[type].getItem(key); } catch { return null; }
  }

  function writeStorage(type, key, value) {
    try { window[type].setItem(key, value); } catch { /* Preferences are optional. */ }
  }

  function applyLanguage(language) {
    const copy = translations[language];
    document.documentElement.lang = language;
    document.title = copy.title;
    document.querySelector('meta[name="description"]').content = copy.meta;
    document.querySelector('meta[property="og:title"]').content = copy.title;
    document.querySelector('meta[property="og:description"]').content = copy.meta;
    document.querySelectorAll("[data-i18n]").forEach((element) => {
      element.textContent = copy[element.dataset.i18n];
    });
    document.querySelectorAll("[data-lang]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.lang === language));
    });
    document.querySelector(".language-switch").setAttribute("aria-label", copy.languageLabel);
  }

  document.getElementById("year").textContent = String(new Date().getFullYear());

  // The e-mail address is never written in the page: it is assembled here from two parts,
  // so it is not displayed and simple address-harvesting bots do not find it in the source.
  const contact = document.querySelector(".contact");
  contact.href = "mailto:" + contact.dataset.mailUser + "@" + contact.dataset.mailDomain;

  document.querySelectorAll("[data-lang]").forEach((button) => {
    button.addEventListener("click", () => {
      const language = button.dataset.lang;
      writeStorage("localStorage", preferenceKey, language);
      applyLanguage(language);
    });
  });

  // 1. A manual EN / FR choice, remembered in this browser, always wins.
  const preference = readStorage("localStorage", preferenceKey);
  if (supported(preference)) {
    applyLanguage(preference);
    return;
  }

  // 2. Otherwise follow the visitor's browser languages, in their order of preference:
  //    the first one that is English or French is used, English if none is.
  //    Everything stays in the browser: no network request, no personal data.
  const browserLanguages = (navigator.languages && navigator.languages.length)
    ? navigator.languages
    : [navigator.language || "en"];
  const match = browserLanguages
    .map((tag) => String(tag).slice(0, 2).toLowerCase())
    .find(supported);
  applyLanguage(match || "en");
})();
