/* =========================================================
   交互逻辑（原生 JS，无依赖）
   加载动画 · 双语切换 · 文字遮罩揭示 · 滚动动效 · 导航 · 色块扫场转场 · 作品渲染
   ========================================================= */
(function () {
  "use strict";

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var LANG_KEY = "liuxuan-site-lang";
  var currentLang = resolveInitialLang();
  var textHasSplit = false;

  function isSupportedLang(lang) {
    return lang === "zh" || lang === "en";
  }

  function getSavedLang() {
    try {
      var saved = window.localStorage && window.localStorage.getItem(LANG_KEY);
      return isSupportedLang(saved) ? saved : "";
    } catch (err) {
      return "";
    }
  }

  function saveLang(lang) {
    try {
      if (window.localStorage) window.localStorage.setItem(LANG_KEY, lang);
    } catch (err) {}
  }

  function resolveInitialLang() {
    var saved = getSavedLang();
    if (saved) return saved;
    var langs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ""];
    var hasChinese = langs.some(function (lang) { return /^zh\b/i.test(lang); });
    return hasChinese ? "zh" : "en";
  }

  function dict(lang) {
    return (window.SITE_I18N && SITE_I18N[lang]) || (window.SITE_I18N && SITE_I18N.zh) || {};
  }

  function readPath(obj, path) {
    return path.split(".").reduce(function (acc, key) {
      return acc && Object.prototype.hasOwnProperty.call(acc, key) ? acc[key] : undefined;
    }, obj);
  }

  function t(key, fallback) {
    var value = readPath(dict(currentLang), key);
    if (value === undefined) value = readPath(dict("zh"), key);
    return value === undefined ? (fallback || "") : value;
  }

  function setMeta(selector, value) {
    var el = $(selector);
    if (el) el.setAttribute("content", value);
  }

  function applyTranslations() {
    document.documentElement.lang = currentLang === "zh" ? "zh-CN" : "en";
    document.title = t("meta.title", document.title);
    setMeta('meta[name="description"]', t("meta.description"));
    setMeta('meta[name="author"]', t("meta.author"));
    setMeta('meta[property="og:title"]', t("meta.ogTitle"));
    setMeta('meta[property="og:description"]', t("meta.ogDescription"));
    setMeta('meta[property="og:image:alt"]', t("meta.ogImageAlt"));

    $$("[data-i18n]").forEach(function (el) {
      el.textContent = t(el.getAttribute("data-i18n"), el.textContent);
    });
    $$("[data-i18n-html]").forEach(function (el) {
      el.innerHTML = t(el.getAttribute("data-i18n-html"), el.innerHTML);
    });
    $$("[data-i18n-attr]").forEach(function (el) {
      el.getAttribute("data-i18n-attr").split(";").forEach(function (pair) {
        var parts = pair.split(":");
        if (parts.length < 2) return;
        var attr = parts[0].trim();
        var key = parts.slice(1).join(":").trim();
        if (attr && key) el.setAttribute(attr, t(key, el.getAttribute(attr) || ""));
      });
    });

    $$(".nav__lang-option").forEach(function (el) {
      el.classList.toggle("is-active", el.getAttribute("data-lang-option") === currentLang);
    });
  }

  /* 文字分割（CJK 逐字 / 拉丁逐词），用于遮罩揭示 */
  function tokenize(s) {
    var re = /[㐀-鿿぀-ヿ가-힯]|[^\s㐀-鿿぀-ヿ가-힯]+|\s+/g;
    return s.match(re) || [];
  }
  function splitText(el) {
    var tokens = tokenize(el.textContent);
    el.textContent = "";
    var i = 0;
    tokens.forEach(function (tok) {
      if (/^\s+$/.test(tok)) { el.appendChild(document.createTextNode(" ")); return; }
      var w = document.createElement("span"); w.className = "split-w";
      var inner = document.createElement("span"); inner.className = "split-i";
      inner.textContent = tok;
      inner.style.setProperty("--d", (i * 55) + "ms");
      w.appendChild(inner); el.appendChild(w);
      i++;
    });
    el.classList.add("split-ready");
  }
  function splitAll() {
    $$("[data-split]").forEach(splitText);
    textHasSplit = true;
  }
  function resplitAll() {
    if (!textHasSplit) return;
    $$("[data-split]").forEach(function (el) {
      var wasIn = el.classList.contains("is-in");
      el.classList.remove("split-ready");
      splitText(el);
      if (wasIn || document.body.classList.contains("is-ready")) el.classList.add("is-in");
    });
  }

  /* 揭示观察器 */
  function setupReveals() {
    var targets = $$("[data-reveal], [data-split]");
    if (!("IntersectionObserver" in window)) { targets.forEach(function (el) { el.classList.add("is-in"); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
      });
    }, { threshold: 0.16, rootMargin: "0px 0px -8% 0px" });
    targets.forEach(function (el) { io.observe(el); });
  }

  /* 加载动画 */
  function lockScroll(on) { document.body.style.overflow = on ? "hidden" : ""; }
  function runPreloader(done) {
    var pre = $("#preloader"), num = $("#loadNum"), bar = $("#loadBar");
    if (!pre || !num) { done(); return; }
    var start = null, DUR = 1500;
    function step(tick) {
      if (!start) start = tick;
      var k = Math.min((tick - start) / DUR, 1);
      var eased = 1 - Math.pow(1 - k, 3);
      var p = Math.round(eased * 100);
      num.textContent = p; if (bar) bar.style.width = p + "%";
      if (k < 1) requestAnimationFrame(step);
      else setTimeout(function () {
        pre.classList.add("is-done");
        setTimeout(function () { pre.style.display = "none"; done(); }, 1000);
      }, 200);
    }
    requestAnimationFrame(step);
  }

  /* 导航 + 进度条 */
  function setupNav() {
    var nav = $("#nav"), pbar = $("#progressBar");
    function onScroll() {
      var y = window.scrollY || window.pageYOffset || 0;
      if (nav) nav.classList.toggle("is-scrolled", y > 8);
      if (pbar) { var h = document.documentElement.scrollHeight - window.innerHeight; pbar.style.width = (h > 0 ? (y / h) * 100 : 0) + "%"; }
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    onScroll();

    var toggle = $("#navToggle"), menu = $("#navLinks");
    if (toggle && menu) {
      var close = function () { menu.classList.remove("is-open"); toggle.setAttribute("aria-expanded", "false"); toggle.setAttribute("aria-label", t("nav.openMenu")); lockScroll(false); };
      var open = function () { menu.classList.add("is-open"); toggle.setAttribute("aria-expanded", "true"); toggle.setAttribute("aria-label", t("nav.closeMenu")); lockScroll(true); };
      toggle.addEventListener("click", function () { menu.classList.contains("is-open") ? close() : open(); });
      menu.addEventListener("click", function (e) { if (e.target.closest("a") || e.target.closest("#langToggle")) close(); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
    }
  }

  function setupLanguageSwitcher() {
    var btn = $("#langToggle");
    if (!btn) return;
    btn.addEventListener("click", function () {
      setLanguage(currentLang === "zh" ? "en" : "zh", true);
    });
  }

  function setLanguage(lang, shouldSave) {
    if (!isSupportedLang(lang) || lang === currentLang) return;
    currentLang = lang;
    if (shouldSave) saveLang(lang);
    applyTranslations();
    resplitAll();
    renderProjects();
  }

  /* 色块扫场转场（点击导航/页内锚点触发） */
  function setupTransition() {
    var wipe = document.createElement("div");
    wipe.className = "wipe"; wipe.setAttribute("aria-hidden", "true");
    wipe.innerHTML = '<span class="wipe__mark mono">&gt;_</span>';
    document.body.appendChild(wipe);
    var busy = false;

    function jump(hash) {
      var top = 0;
      if (hash && hash !== "#home") {
        var el = document.querySelector(hash);
        if (el) top = el.getBoundingClientRect().top + window.pageYOffset - 64;
      }
      var html = document.documentElement, prev = html.style.scrollBehavior;
      html.style.scrollBehavior = "auto";
      window.scrollTo(0, Math.max(0, top));
      html.style.scrollBehavior = prev;
    }
    function go(hash) {
      if (busy) return;
      if (reduce) { jump(hash); return; }
      busy = true;
      wipe.classList.add("is-cover");
      setTimeout(function () {
        jump(hash);
        wipe.classList.add("is-reveal");
        setTimeout(function () { wipe.classList.remove("is-cover", "is-reveal"); busy = false; }, 580);
      }, 510);
    }

    $$('a[href^="#"]').forEach(function (a) {
      a.addEventListener("click", function (e) {
        var hash = a.getAttribute("href");
        if (!hash || hash === "#") return;
        if (hash !== "#home" && !document.querySelector(hash)) return;
        e.preventDefault();
        go(hash);
        if (history.replaceState) history.replaceState(null, "", hash === "#home" ? " " : hash);
      });
    });
  }

  function jumpToInitialHash() {
    var hash = window.location.hash;
    if (!hash || hash === "#home") return;
    var el = document.querySelector(hash);
    if (!el) return;
    [el].concat($$("[data-reveal], [data-split]", el)).forEach(function (target) {
      target.classList.add("is-in", "split-ready");
    });
    var html = document.documentElement, prev = html.style.scrollBehavior;
    html.style.scrollBehavior = "auto";
    window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.pageYOffset - 64));
    html.style.scrollBehavior = prev;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch];
    });
  }

  function localizedProjects() {
    if (Array.isArray(window.PROJECTS)) return window.PROJECTS;
    if (!window.PROJECTS) return [];
    return PROJECTS[currentLang] || PROJECTS.zh || [];
  }

  /* 作品渲染 */
  function renderProjects() {
    var wrap = $("#works");
    if (!wrap) return;
    wrap.innerHTML = localizedProjects().map(function (p, i) {
      var idx = ("0" + (i + 1)).slice(-2);
      var tags = (p.tags || []).map(function (tag) { return '<span class="tag">' + escapeHtml(tag) + "</span>"; }).join("");
      var links = (p.links || []).map(function (link) {
        var ext = /^https?:/i.test(link.url) ? ' target="_blank" rel="noopener"' : "";
        return '<a class="work__link link-underline" href="' + escapeHtml(link.url) + '"' + ext + ">" + escapeHtml(link.label) + "</a>";
      }).join("");
      var alt = p.title + " " + t("work.coverAltSuffix");
      return '<article class="work" data-reveal>' +
        '<div class="work__media"><img src="' + escapeHtml(p.cover) + '" alt="' + escapeHtml(alt) + '" loading="lazy" /></div>' +
        '<div class="work__body">' +
        '<span class="work__index mono">' + idx + (p.badge ? " / " + escapeHtml(p.badge) : "") + "</span>" +
        '<h3 class="work__title">' + escapeHtml(p.title) + "</h3>" +
        '<div class="work__tags">' + tags + "</div>" +
        '<p class="work__desc">' + escapeHtml(p.desc) + "</p>" +
        (links ? '<div class="work__links">' + links + "</div>" : "") +
        "</div></article>";
    }).join("");
    if (document.body.classList.contains("is-ready")) {
      $$("[data-reveal]", wrap).forEach(function (el) { el.classList.add("is-in"); });
    }
  }

  /* 杂项 */
  function setYear() { var y = $("#year"); if (y) y.textContent = new Date().getFullYear(); }
  function revealAll() { $$("[data-reveal], [data-split]").forEach(function (el) { el.classList.add("is-in", "split-ready"); }); }
  function markReady() { document.body.classList.add("is-ready"); }
  function killPreloader() { var p = $("#preloader"); if (p) { p.classList.add("is-done"); p.style.display = "none"; } lockScroll(false); markReady(); }

  /* 启动 */
  document.addEventListener("DOMContentLoaded", function () {
    try {
      applyTranslations();
      renderProjects();
      setYear();
      setupNav();
      setupLanguageSwitcher();
      setupTransition();
      if (reduce) { revealAll(); killPreloader(); jumpToInitialHash(); return; }
      splitAll();
      lockScroll(true);
      runPreloader(function () { lockScroll(false); markReady(); setupReveals(); jumpToInitialHash(); });
    } catch (err) {
      if (window.console) console.error(err);
      revealAll(); killPreloader(); jumpToInitialHash();
    }
    setTimeout(function () {
      var pre = $("#preloader");
      if (pre && pre.style.display !== "none") { revealAll(); killPreloader(); jumpToInitialHash(); }
    }, 6000);
  });
})();