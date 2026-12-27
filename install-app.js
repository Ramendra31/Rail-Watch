// Rail Watch (रेलवॉच) - Add to Home Screen / Set as Homepage helper
(() => {
  let deferredPrompt = null;

  function $(id) {
    return document.getElementById(id);
  }

  // Register lightweight service worker so Chrome shows real Install prompt
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {
        // ignore if unavailable
      });
    });
  }

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e;
    const btn = $("installPromptBtn");
    if (btn) btn.hidden = false;
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    if (window.RailWatch) {
      window.RailWatch.showToast("✅ रेलवॉच आपकी होम स्क्रीन पर जुड़ गया!");
    }
    const modal = $("installModal");
    if (modal) modal.hidden = true;
  });

  async function triggerInstall() {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      if (choice.outcome === "accepted") {
        $("installModal").hidden = true;
      }
      return;
    }
    $("installModal").hidden = false;
  }

  document.addEventListener("DOMContentLoaded", () => {
    [
      "openInstallTopBtn",
      "openInstallDrawerBtn",
      "sidebarInstallBtn",
      "installPromptBtn",
    ].forEach((id) => {
      const el = $(id);
      if (el) {
        el.addEventListener("click", (e) => {
          e.preventDefault();
          if (id === "installPromptBtn") {
            triggerInstall();
          } else if (deferredPrompt) {
            triggerInstall();
          } else {
            $("installModal").hidden = false;
          }
        });
      }
    });

    const closeBtn = $("installCloseBtn");
    if (closeBtn) {
      closeBtn.addEventListener("click", () => {
        $("installModal").hidden = true;
      });
    }
    const modal = $("installModal");
    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) modal.hidden = true;
      });
    }

    const copyHomeBtn = $("copyHomeUrlBtn");
    if (copyHomeBtn) {
      copyHomeBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(location.origin + "/");
          window.RailWatch.showToast("✅ लिंक कॉपी हो गया — इसे अपने ब्राउज़र का होमपेज बना लें!");
        } catch {
          window.RailWatch.showToast("लिंक कॉपी करें: " + location.origin);
        }
      });
    }
  });
})();
