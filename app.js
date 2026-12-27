// Rail Watch (रेलवॉच) - Main News Portal Application
(() => {
  const STORAGE_KEY = "rail_watch_articles_v1";
  const SETTINGS_KEY = "rail_watch_settings_v1";

  const state = {
    articles: [],
    settings: {
      adText: "अपना विज्ञापन रेलवॉच न्यूज़ पोर्टल पर दें — उरई, जालौन एवं रेलवे नेटवर्क में सीधी पहुँच",
      phone: "रिपोर्टर पैनल से जोड़ें",
    },
    activeCategory: "ALL",
    searchQuery: "",
    activeArticleId: null,
    isLiveBackend: false,
    pinConfigured: true,
  };

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDisplayDate(isoDate) {
    if (!isoDate) return "";
    const parts = String(isoDate).slice(0, 10).split("-");
    if (parts.length !== 3) return isoDate;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return d.toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  }

  function formatShortDate(d) {
    return d.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  function showToast(msg) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.hidden = true;
    }, 2800);
  }

  function mediaMarkup(article) {
    if (article.image) {
      return `<img src="${escapeHtml(article.image)}" alt="${escapeHtml(article.title)}" loading="lazy" />`;
    }
    return `
      <div class="news-placeholder">
        <strong>रेलवॉच</strong>
        <span>${escapeHtml(article.category || "ताज़ा ख़बर")}</span>
      </div>
    `;
  }

  function loadLocalData() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (Array.isArray(saved) && saved.length > 0) {
        state.articles = saved;
      } else {
        state.articles = Array.isArray(window.RAIL_WATCH_SAMPLE_NEWS)
          ? [...window.RAIL_WATCH_SAMPLE_NEWS]
          : [];
      }
      const savedSettings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "null");
      if (savedSettings && typeof savedSettings === "object") {
        state.settings = { ...state.settings, ...savedSettings };
      }
    } catch {
      state.articles = Array.isArray(window.RAIL_WATCH_SAMPLE_NEWS)
        ? [...window.RAIL_WATCH_SAMPLE_NEWS]
        : [];
    }
  }

  function saveLocalArticles() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.articles));
    } catch {
      showToast("फ़ोन स्टोरेज भर गई है — कृपया छोटी फोटो उपयोग करें।");
    }
  }

  function saveLocalSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
    } catch {
      // ignore
    }
  }

  function updateStorageBadge() {
    const badge = document.getElementById("storageModeBadge");
    if (!badge) return;
    if (state.isLiveBackend) {
      badge.textContent = "● लाइव सर्वर";
      badge.classList.add("is-live");
      badge.title = "Netlify लाइव डेटाबेस से जुड़ा है — आपकी ख़बर पूरी दुनिया को दिखती है।";
    } else {
      badge.textContent = "● स्थानीय मोड";
      badge.classList.remove("is-live");
      badge.title = "स्थानीय ब्राउज़र स्टोरेज मोड (Netlify पर डिप्लॉय करने पर ऑटो-लाइव होगा)।";
    }
  }

  async function initBackend() {
    // Only probe /api/news when served over http/https (avoid noisy errors on file://)
    if (location.protocol.startsWith("http")) {
      try {
        const res = await fetch("/api/news?action=ping", { cache: "no-store" });
        if (res.ok) {
          const info = await res.json();
          if (info && info.ok) {
            state.isLiveBackend = true;
            state.pinConfigured = Boolean(info.pinConfigured);
            const dataRes = await fetch("/api/news", { cache: "no-store" });
            if (dataRes.ok) {
              const payload = await dataRes.json();
              if (Array.isArray(payload.articles) && payload.articles.length > 0) {
                state.articles = payload.articles;
              } else {
                state.articles = Array.isArray(window.RAIL_WATCH_SAMPLE_NEWS)
                  ? [...window.RAIL_WATCH_SAMPLE_NEWS]
                  : [];
              }
              if (payload.settings) {
                state.settings = { ...state.settings, ...payload.settings };
              }
              updateStorageBadge();
              renderAll();
              return;
            }
          }
        }
      } catch {
        // Fallback smoothly to localStorage
      }
    }
    state.isLiveBackend = false;
    loadLocalData();
    updateStorageBadge();
    renderAll();
  }

  function applySettings() {
    const adText = document.getElementById("adBannerText");
    if (adText && state.settings.adText) adText.textContent = state.settings.adText;
    const phoneEl = document.getElementById("contactPhoneText");
    if (phoneEl) {
      const p = state.settings.phone || "रिपोर्टर पैनल से जोड़ें";
      phoneEl.textContent = p;
    }
  }

  function renderBreakingTicker() {
    const track = document.getElementById("breakingTickerTrack");
    if (!track) return;
    const breaking = state.articles.filter((a) => a.breaking);
    const list = breaking.length > 0 ? breaking : state.articles.slice(0, 4);
    if (list.length === 0) {
      track.innerHTML = `<span class="ticker-item">रेलवॉच (Rail Watch) — राष्ट्रीय हिंदी समाचार पत्र में आपका स्वागत है।</span>`;
      return;
    }
    track.innerHTML = list
      .map(
        (a) =>
          `<span class="ticker-item" data-open-id="${escapeHtml(a.id)}"><span class="ticker-dot">◆</span> ${escapeHtml(a.title)}</span>`
      )
      .join("");
    track.querySelectorAll("[data-open-id]").forEach((el) => {
      el.addEventListener("click", () => openArticle(el.dataset.openId));
    });
  }

  function getFilteredArticles() {
    return state.articles.filter((a) => {
      const catOk =
        state.activeCategory === "ALL" || a.category === state.activeCategory;
      const q = state.searchQuery.trim().toLowerCase();
      if (!q) return catOk;
      const hay = `${a.title} ${a.summary} ${a.content} ${a.category} ${a.author} ${a.date}`.toLowerCase();
      return catOk && hay.includes(q);
    });
  }

  function renderFeed() {
    const feedView = document.getElementById("feedView");
    const articleView = document.getElementById("articleView");
    const featuredContainer = document.getElementById("featuredStoryContainer");
    const grid = document.getElementById("newsGrid");
    const emptyState = document.getElementById("emptyState");
    const heading = document.getElementById("feedHeadingText");
    const filterBar = document.getElementById("activeFilterBar");
    const filterLabel = document.getElementById("activeFilterLabel");

    feedView.hidden = false;
    articleView.hidden = true;

    const filtered = getFilteredArticles();

    const isFiltered = state.activeCategory !== "ALL" || state.searchQuery.trim() !== "";
    filterBar.hidden = !isFiltered;
    if (isFiltered) {
      const parts = [];
      if (state.activeCategory !== "ALL") parts.push(`श्रेणी: ${state.activeCategory}`);
      if (state.searchQuery.trim()) parts.push(`खोज: "${state.searchQuery.trim()}"`);
      filterLabel.textContent = `${parts.join(" | ")} (${filtered.length} ख़बरें)`;
      heading.textContent = state.activeCategory !== "ALL" ? state.activeCategory : "खोज परिणाम";
    } else {
      heading.textContent = "ताज़ा ख़बरें";
    }

    if (filtered.length === 0) {
      featuredContainer.innerHTML = "";
      grid.innerHTML = "";
      emptyState.hidden = false;
      return;
    }
    emptyState.hidden = true;

    let lead = null;
    let rest = filtered;
    if (!isFiltered) {
      lead = filtered.find((a) => a.featured) || filtered[0];
      rest = filtered.filter((a) => a.id !== lead.id);
    }

    if (lead) {
      featuredContainer.innerHTML = `
        <article class="featured-card" data-open-id="${escapeHtml(lead.id)}">
          <div class="featured-body-pad">
            <div class="breadcrumb">Home / <span>${escapeHtml(lead.category)}</span></div>
            <h2 class="featured-title">${escapeHtml(lead.title)}</h2>
            <div class="article-meta">
              <span class="cat-badge">${escapeHtml(lead.category)}</span>
              ${lead.breaking ? `<span class="cat-badge breaking">BREAKING</span>` : ""}
              <span>📅 ${escapeHtml(formatDisplayDate(lead.date))}</span>
              <span>✍️ ${escapeHtml(lead.author || "रेलवॉच")}</span>
            </div>
          </div>
          <div class="featured-media">${mediaMarkup(lead)}</div>
          ${lead.summary ? `<p class="featured-summary">${escapeHtml(lead.summary)}</p>` : ""}
        </article>
      `;
      featuredContainer.querySelector("[data-open-id]").addEventListener("click", () => {
        openArticle(lead.id);
      });
    } else {
      featuredContainer.innerHTML = "";
    }

    grid.innerHTML = rest
      .map(
        (a) => `
      <article class="news-card" data-open-id="${escapeHtml(a.id)}">
        <div class="news-card-media">${mediaMarkup(a)}</div>
        <div class="news-card-body">
          <div>
            <span class="cat-badge">${escapeHtml(a.category)}</span>
            ${a.breaking ? `<span class="cat-badge breaking">BREAKING</span>` : ""}
          </div>
          <h3 class="news-card-title">${escapeHtml(a.title)}</h3>
          ${a.summary ? `<p class="news-card-summary">${escapeHtml(a.summary)}</p>` : ""}
          <div class="news-card-meta">
            <span>📅 ${escapeHtml(formatDisplayDate(a.date))}</span>
            <span>✍️ ${escapeHtml(a.author || "रेलवॉच")}</span>
          </div>
        </div>
      </article>
    `
      )
      .join("");

    grid.querySelectorAll("[data-open-id]").forEach((card) => {
      card.addEventListener("click", () => openArticle(card.dataset.openId));
    });
  }

  function renderTrending() {
    const list = document.getElementById("trendingList");
    if (!list) return;
    const top = state.articles.slice(0, 5);
    list.innerHTML = top
      .map(
        (a, i) => `
      <li class="trending-item" data-open-id="${escapeHtml(a.id)}">
        <span class="trending-num">${i + 1}</span>
        <div>
          <div class="trending-item-title">${escapeHtml(a.title)}</div>
          <div class="news-card-meta" style="padding-top:3px;">${escapeHtml(formatDisplayDate(a.date))}</div>
        </div>
      </li>
    `
      )
      .join("");
    list.querySelectorAll("[data-open-id]").forEach((el) => {
      el.addEventListener("click", () => openArticle(el.dataset.openId));
    });
  }

  function openArticle(id) {
    const article = state.articles.find((a) => a.id === id);
    if (!article) return;
    state.activeArticleId = id;
    location.hash = `news-${encodeURIComponent(id)}`;

    document.getElementById("feedView").hidden = true;
    const view = document.getElementById("articleView");
    view.hidden = false;

    document.getElementById("articleBreadcrumb").innerHTML =
      `Home / <span>${escapeHtml(article.category)}</span> / ${escapeHtml(article.title.slice(0, 60))}`;
    document.getElementById("articleViewTitle").textContent = article.title;
    document.getElementById("articleViewMeta").innerHTML = `
      <span class="cat-badge">${escapeHtml(article.category)}</span>
      ${article.breaking ? `<span class="cat-badge breaking">BREAKING</span>` : ""}
      <span>📅 ${escapeHtml(formatDisplayDate(article.date))}</span>
      <span>✍️ ${escapeHtml(article.author || "रेलवॉच")}</span>
    `;

    const imgWrap = document.getElementById("articleViewImgWrap");
    imgWrap.innerHTML = mediaMarkup(article);

    const summaryEl = document.getElementById("articleViewSummary");
    summaryEl.textContent = article.summary || "";
    summaryEl.hidden = !article.summary;

    document.getElementById("articleViewBody").textContent = article.content;

    const shareUrl = `${location.origin}${location.pathname}#news-${encodeURIComponent(article.id)}`;
    const shareText = `${article.title}\n\nपढ़ें रेलवॉच (Rail Watch) पर: ${shareUrl}`;
    document.getElementById("shareWhatsapp").href =
      `https://wa.me/?text=${encodeURIComponent(shareText)}`;
    document.getElementById("shareFacebook").href =
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`;

    // Related stories
    const related = state.articles
      .filter((a) => a.id !== article.id)
      .slice(0, 4);
    const relGrid = document.getElementById("relatedNewsGrid");
    relGrid.innerHTML = related
      .map(
        (a) => `
      <article class="news-card" data-open-id="${escapeHtml(a.id)}">
        <div class="news-card-body">
          <span class="cat-badge" style="align-self:flex-start;">${escapeHtml(a.category)}</span>
          <h4 class="news-card-title">${escapeHtml(a.title)}</h4>
          <div class="news-card-meta">📅 ${escapeHtml(formatDisplayDate(a.date))}</div>
        </div>
      </article>
    `
      )
      .join("");
    relGrid.querySelectorAll("[data-open-id]").forEach((el) => {
      el.addEventListener("click", () => openArticle(el.dataset.openId));
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function setCategory(cat) {
    state.activeCategory = cat || "ALL";
    state.activeArticleId = null;
    document.querySelectorAll(".nav-link[data-category]").forEach((link) => {
      link.classList.toggle("active", link.dataset.category === state.activeCategory);
    });
    renderFeed();
    closeDrawer();
  }

  function renderAll() {
    applySettings();
    renderBreakingTicker();
    renderTrending();
    if (state.activeArticleId) {
      const exists = state.articles.some((a) => a.id === state.activeArticleId);
      if (exists) {
        openArticle(state.activeArticleId);
        return;
      }
      state.activeArticleId = null;
    }
    renderFeed();
    document.dispatchEvent(new CustomEvent("railwatch:updated"));
  }

  function openDrawer() {
    document.getElementById("sideDrawer").hidden = false;
    document.getElementById("drawerOverlay").hidden = false;
    document.getElementById("menuToggleBtn").setAttribute("aria-expanded", "true");
  }

  function closeDrawer() {
    document.getElementById("sideDrawer").hidden = true;
    document.getElementById("drawerOverlay").hidden = true;
    document.getElementById("menuToggleBtn").setAttribute("aria-expanded", "false");
  }

  function handleHash() {
    const h = decodeURIComponent(location.hash || "");
    if (h.startsWith("#news-")) {
      const id = h.slice(6);
      if (state.articles.some((a) => a.id === id)) {
        openArticle(id);
      }
    } else if (h === "#admin") {
      document.dispatchEvent(new CustomEvent("railwatch:open-admin"));
    }
  }

  // Expose safe bridge for admin.js
  window.RailWatch = {
    state,
    escapeHtml,
    formatDisplayDate,
    showToast,
    saveLocalArticles,
    saveLocalSettings,
    renderAll,
    openArticle,
  };

  // Boot UI bindings
  document.addEventListener("DOMContentLoaded", () => {
    const now = new Date();
    document.getElementById("todayDateText").textContent = formatShortDate(now);
    document.getElementById("footerYear").textContent = String(now.getFullYear());

    document.getElementById("brandHomeLink").addEventListener("click", (e) => {
      e.preventDefault();
      state.searchQuery = "";
      document.getElementById("searchInput").value = "";
      setCategory("ALL");
      location.hash = "home";
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    document.querySelectorAll("[data-category]").forEach((el) => {
      el.addEventListener("click", (e) => {
        e.preventDefault();
        setCategory(el.dataset.category);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });

    document.querySelectorAll("[data-action='contact']").forEach((el) => {
      el.addEventListener("click", () => {
        closeDrawer();
        state.activeArticleId = null;
        renderFeed();
      });
    });

    document.getElementById("menuToggleBtn").addEventListener("click", openDrawer);
    document.getElementById("drawerCloseBtn").addEventListener("click", closeDrawer);
    document.getElementById("drawerOverlay").addEventListener("click", closeDrawer);

    // Search toggle
    const searchDrawer = document.getElementById("searchDrawer");
    const searchInput = document.getElementById("searchInput");
    document.getElementById("searchToggleBtn").addEventListener("click", () => {
      searchDrawer.hidden = !searchDrawer.hidden;
      if (!searchDrawer.hidden) searchInput.focus();
    });
    searchInput.addEventListener("input", () => {
      state.searchQuery = searchInput.value;
      state.activeArticleId = null;
      renderFeed();
    });
    document.getElementById("searchClearBtn").addEventListener("click", () => {
      searchInput.value = "";
      state.searchQuery = "";
      renderFeed();
    });

    document.getElementById("resetFilterBtn").addEventListener("click", () => {
      searchInput.value = "";
      state.searchQuery = "";
      setCategory("ALL");
    });
    document.getElementById("emptyResetBtn").addEventListener("click", () => {
      searchInput.value = "";
      state.searchQuery = "";
      setCategory("ALL");
    });

    document.getElementById("backToFeedBtn").addEventListener("click", () => {
      state.activeArticleId = null;
      location.hash = "home";
      renderFeed();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    document.getElementById("copyArticleLink").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(location.href);
        showToast("ख़बर का लिंक कॉपी हो गया!");
      } catch {
        showToast("लिंक कॉपी नहीं हो सका, एड्रेस बार से कॉपी करें।");
      }
    });

    const cutBtn = document.getElementById("articleCuttingBtn");
    if (cutBtn) {
      cutBtn.addEventListener("click", () => {
        const article = state.articles.find((a) => a.id === state.activeArticleId);
        if (article && window.RailWatchEpaper) {
          window.RailWatchEpaper.generateArticleCutting(article);
        }
      });
    }

    window.addEventListener("hashchange", handleHash);

    initBackend().then(() => {
      handleHash();
    });
  });
})();
