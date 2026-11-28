/**
 * Client-side i18n for kyri.ch.
 * English is the server-rendered default; de/sv/da are applied by swapping
 * element content keyed on the ORIGINAL English source string. The source
 * string is snapshotted per element on first touch, so switching between
 * languages is idempotent (always translating from the snapshot, not from
 * whatever language is currently displayed).
 */
(function () {
  var LANGS = [
    { id: 'en', label: 'EN', iso: 'en' },
    { id: 'de', label: 'DE', iso: 'de' },
    { id: 'fr', label: 'FR', iso: 'fr' },
    { id: 'it', label: 'IT', iso: 'it' },
    { id: 'rm', label: 'RM', iso: 'rm' },
    { id: 'sv', label: 'SV', iso: 'sv' },
    { id: 'da', label: 'DA', iso: 'da' },
    { id: 'no', label: 'NO', iso: 'no' },
    { id: 'ro', label: 'RO', iso: 'ro' },
    { id: 'el', label: 'EL', iso: 'el' }
  ];
  var STORAGE_KEY = 'lang';
  var dicts = {};
  var current = 'en';

  // Snapshots of original content: element -> normalized English source text
  var origText = new WeakMap();
  var origLead = new WeakMap();
  var origHtml = new WeakMap();

  function norm(s) {
    // Collapse whitespace and unify typographic quotes/apostrophes (kramdown
    // smart-quotes the rendered markdown, so keys use straight forms).
    return (s || '')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/\s+/g, ' ')
      .trim();
  }

  // querySelectorAll that also descends into <template> fragments (the
  // project detail dialogs live there; document.querySelectorAll cannot
  // see inside them).
  function qsa(sel) {
    var out = Array.prototype.slice.call(document.querySelectorAll(sel));
    var tpls = document.querySelectorAll('template');
    for (var i = 0; i < tpls.length; i++) {
      var frag = tpls[i].content;
      if (frag && frag.querySelectorAll) {
        var inner = frag.querySelectorAll(sel);
        for (var j = 0; j < inner.length; j++) out.push(inner[j]);
      }
    }
    return out;
  }

  function sourceKey(el, store) {
    var key = store.get(el);
    if (key === undefined) {
      key = norm(el.textContent);
      store.set(el, key);
    }
    return key;
  }

  function fetchDict(lang) {
    if (dicts[lang]) return Promise.resolve(dicts[lang]);
    return fetch('/assets/i18n/' + lang + '.json').then(function (r) {
      if (!r.ok) throw new Error('i18n: HTTP ' + r.status + ' for ' + lang);
      return r.json();
    }).then(function (d) {
      dicts[lang] = d;
      return d;
    });
  }

  // Elements whose textContent is swapped
  var TEXT_SELECTORS = [
    '.topbar-link',
    '.cv-tab span:last-child',
    '.cv-panel-inner > h3',
    '.section-callout-text p',
    '.hero-action',
    'section.cv-panel .details h4',
    'section.cv-panel .details p b',
    'section.cv-panel .details p.caption',
    'section.cv-panel .level-badge',
    '.project-card-cat',
    '.project-card-title',
    '.project-detail .project-detail-cat',
    '.project-detail h2',
    '.hero-identity h2',
    '.intro-lead',
    '.intro-copy',
    '.intro-actions-label',
    '.project-hint'
  ];

  // Elements whose innerHTML is swapped
  var HTML_SELECTORS = [
    '.cv-panel-inner .col-md-12 > p',
    '.cv-panel-inner .col-md-12 > ul li',
    'section.cv-panel .content > p',
    'section.cv-panel .content > ul li',
    '.project-detail-body > p',
    '.project-detail-body > ul li'
  ];

  function applyStrings(dict) {
    var map = dict.strings || {};
    TEXT_SELECTORS.forEach(function (sel) {
      var els = qsa(sel);
      for (var i = 0; i < els.length; i++) {
        var key = sourceKey(els[i], origText);
        var val = map[key];
        if (typeof val === 'string' && val) els[i].textContent = val;
      }
    });
  }

  function applyLeadingTextNode(selector, map) {
    var els = qsa(selector);
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var first = el.firstChild;
      if (!first || first.nodeType !== 3) continue;
      var key = sourceKey(first, origLead);
      var val = map[key];
      if (typeof val === 'string' && val) first.textContent = val;
    }
  }

  function applyHtml(dict) {
    var map = dict.html || {};
    HTML_SELECTORS.forEach(function (sel) {
      var els = qsa(sel);
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (el.querySelector && el.querySelector('img')) continue;
        var key = sourceKey(el, origHtml);
        var val = map[key];
        if (typeof val === 'string' && val) el.innerHTML = val;
      }
    });
  }

  function applyExcerpts(dict) {
    var map = dict.excerpts || {};
    var cards = qsa('.project-card');
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var title = card.querySelector('.project-card-title');
      var excerpt = card.querySelector('.project-card-excerpt');
      if (title && excerpt) {
        var key = sourceKey(title, origText);
        var val = map[key];
        if (typeof val === 'string' && val) excerpt.textContent = val;
      }
    }
  }

  function applyCount(dict) {
    var count = document.querySelector('[data-project-count]');
    if (!count || !dict.countPattern) return;
    var m = norm(count.textContent).match(/\d+/);
    if (m) count.textContent = dict.countPattern.replace('{n}', m[0]);
  }

  function apply(dict) {
    if (!dict) return;
    applyExcerpts(dict);
    applyStrings(dict);
    // Filters and intro buttons contain child spans/arrows: swap leading text node only
    applyLeadingTextNode('.project-filter', dict.strings || {});
    applyLeadingTextNode('.intro-button', dict.strings || {});
    applyHtml(dict);
    applyCount(dict);
    var iso = 'en';
    for (var i = 0; i < LANGS.length; i++) {
      if (LANGS[i].id === current) iso = LANGS[i].iso;
    }
    document.documentElement.setAttribute('lang', iso);
  }

  function setLang(id, save) {
    var lang = 'en';
    for (var i = 0; i < LANGS.length; i++) {
      if (LANGS[i].id === id) lang = id;
    }
    if (save) {
      try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) {}
    }
    if (lang === 'en') {
      // Server-rendered English is the source of truth: restore via reload,
      // stripping a ?lang= param so it doesn't re-apply after the reload.
      try {
        var u = new URL(window.location.href);
        if (u.searchParams.has('lang')) {
          u.searchParams.delete('lang');
          window.location.href = u.href;
          return;
        }
      } catch (e) {}
      window.location.reload();
      return;
    }
    fetchDict(lang).then(function (dict) {
      current = lang;
      apply(dict);
      var sel = document.getElementById('lang-select');
      if (sel && sel.value !== lang) sel.value = lang;
    }).catch(function () {
      var sel = document.getElementById('lang-select');
      if (sel) sel.value = current;
    });
  }

  function initialLang() {
    try {
      var q = new URLSearchParams(window.location.search).get('lang');
      if (q) {
        for (var i = 0; i < LANGS.length; i++) {
          if (LANGS[i].id === q) return q;
        }
      }
      var s = localStorage.getItem(STORAGE_KEY);
      if (s) {
        for (var j = 0; j < LANGS.length; j++) {
          if (LANGS[j].id === s) return s;
        }
      }
    } catch (e) {}
    return 'en';
  }

  function init() {
    var sel = document.getElementById('lang-select');
    if (sel) {
      sel.addEventListener('change', function () {
        setLang(sel.value, true);
      });
    }
    var lang = initialLang();
    current = lang;
    if (lang !== 'en') setLang(lang, false);
    else if (sel) sel.value = 'en';
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
