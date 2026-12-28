// Rail Watch (रेलवॉच) - Reader Usability & Compatibility Enhancements
(() => {
  const FONT_KEY = "rail_watch_font_scale";
  let fontScale = Number(localStorage.getItem(FONT_KEY) || "1");
  if (Number.isNaN(fontScale) || fontScale < 0.85 || fontScale > 1.45) fontScale = 1;

  function $(id) {
    return document.getElementById(id);
  }

  function applyFontScale() {
    const body = $("articleViewBody");
    const lead = $("articleViewSummary");
    if (body) body.style.fontSize = `${(1.02 * fontScale).toFixed(2)}rem`;
    if (lead) lead.style.fontSize = `${(1.05 * fontScale).toFixed(2)}rem`;
    const label = $("fontSizeLabel");
    if (label) label.textContent = `${Math.round(fontScale * 100)}%`;
  }

  function closeAnyOpenModal() {
    ["adminModal", "epaperModal", "cuttingModal", "subscribeModal", "installModal"].forEach(
      (id) => {
        const el = $(id);
        if (el && !el.hidden) el.hidden = true;
      }
    );
    const drawer = $("sideDrawer");
    const overlay = $("drawerOverlay");
    if (drawer && !drawer.hidden) {
      drawer.hidden = true;
      if (overlay) overlay.hidden = true;
    }
  }

  function syncActiveChips(cat) {
    document.querySelectorAll(".chip-btn[data-category]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.category === cat);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    // Font size controls inside article view
    applyFontScale();
    const incBtn = $("fontIncBtn");
    const decBtn = $("fontDecBtn");
    if (incBtn) {
      incBtn.addEventListener("click", () => {
        fontScale = Math.min(1.45, Number((fontScale + 0.1).toFixed(2)));
        localStorage.setItem(FONT_KEY, String(fontScale));
        applyFontScale();
      });
    }
    if (decBtn) {
      decBtn.addEventListener("click", () => {
        fontScale = Math.max(0.85, Number((fontScale - 0.1).toFixed(2)));
        localStorage.setItem(FONT_KEY, String(fontScale));
        applyFontScale();
      });
    }

    // Print / Save PDF button
    const printBtn = $("printArticleBtn");
    if (printBtn) {
      printBtn.addEventListener("click", () => window.print());
    }

    // Keyboard Escape closes any open modal/drawer
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAnyOpenModal();
    });

    // Category chips mirror nav category buttons
    document.querySelectorAll(".chip-btn[data-category]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cat = btn.dataset.category;
        syncActiveChips(cat);
        const navMatch = document.querySelector(`.nav-link[data-category="${cat}"]`);
        if (navMatch) navMatch.click();
      });
    });

    // Back-to-top button visibility & smooth scroll
    const topBtn = $("backToTopBtn");
    if (topBtn) {
      window.addEventListener("scroll", () => {
        topBtn.hidden = window.scrollY < 320;
      }, { passive: true });
      topBtn.addEventListener("click", () => {
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    // Mobile bottom bar actions
    const bHome = $("bnavHome");
    const bEpaper = $("bnavEpaper");
    const bSub = $("bnavSub");
    const bInstall = $("bnavInstall");
    const bAdmin = $("bnavAdmin");

    if (bHome) {
      bHome.addEventListener("click", () => {
        const link = $("brandHomeLink");
        if (link) link.click();
      });
    }
    if (bEpaper) {
      bEpaper.addEventListener("click", () => {
        const btn = $("openEpaperNavBtn");
        if (btn) btn.click();
      });
    }
    if (bSub) {
      bSub.addEventListener("click", () => {
        const btn = $("openSubscribeTopBtn");
        if (btn) btn.click();
      });
    }
    if (bInstall) {
      bInstall.addEventListener("click", () => {
        const btn = $("openInstallTopBtn");
        if (btn) btn.click();
      });
    }
    if (bAdmin) {
      bAdmin.addEventListener("click", () => {
        const btn = $("openAdminTopBtn");
        if (btn) btn.click();
      });
    }

    // Keep font size consistent whenever an article is opened
    document.addEventListener("railwatch:updated", applyFontScale);
  });
})();
