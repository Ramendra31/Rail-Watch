// Rail Watch (रेलवॉच) - Reader Subscribe & Live News Alert Notifications
(() => {
  const SUBS_LOCAL_KEY = "rail_watch_subscribers_v1";
  const ALERTS_ENABLED_KEY = "rail_watch_alerts_enabled";
  const LAST_SEEN_KEY = "rail_watch_last_seen_id";
  let cachedPin = null;
  let adminSubscribers = [];

  function $(id) {
    return document.getElementById(id);
  }

  function getLocalSubs() {
    try {
      return JSON.parse(localStorage.getItem(SUBS_LOCAL_KEY) || "[]");
    } catch {
      return [];
    }
  }

  function saveLocalSubs(list) {
    try {
      localStorage.setItem(SUBS_LOCAL_KEY, JSON.stringify(list));
    } catch {
      // ignore
    }
  }

  function updateBellUI() {
    const enabled = localStorage.getItem(ALERTS_ENABLED_KEY) === "1" &&
      ("Notification" in window ? Notification.permission === "granted" : false);

    const statusEl = $("notifStatusBadge");
    const enableBtn = $("enableBrowserNotifBtn");
    if (statusEl) {
      statusEl.textContent = enabled
        ? "✅ नोटिफिकेशन चालू हैं — नई ख़बर आते ही अलर्ट मिलेगा!"
        : "🔕 नोटिफिकेशन अभी बंद हैं";
      statusEl.classList.toggle("is-on", enabled);
    }
    if (enableBtn) {
      enableBtn.textContent = enabled ? "✅ अलर्ट चालू हैं" : "🔔 नोटिफिकेशन चालू करें";
      enableBtn.disabled = enabled;
    }

    const topBtn = $("openSubscribeTopBtn");
    if (topBtn) {
      topBtn.innerHTML = enabled ? "<span>🔔</span> अलर्ट चालू" : "<span>🔔</span> सदस्य बनें";
    }
  }

  async function enableBrowserNotifications() {
    if (!("Notification" in window)) {
      window.RailWatch.showToast("आपका ब्राउज़र नोटिफिकेशन सपोर्ट नहीं करता — नीचे WhatsApp से जुड़ें।");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === "granted") {
      localStorage.setItem(ALERTS_ENABLED_KEY, "1");
      const latest = window.RailWatch.state.articles[0];
      if (latest) localStorage.setItem(LAST_SEEN_KEY, latest.id);
      updateBellUI();
      window.RailWatch.showToast("✅ रेलवॉच नोटिफिकेशन चालू हो गए!");
      try {
        new Notification("रेलवॉच (Rail Watch)", {
          body: "अब हर नई ख़बर प्रकाशित होने पर आपको तुरंत अलर्ट मिलेगा!",
          icon: "assets/train-logo.jpg",
        });
      } catch {
        // ignore if restricted
      }
    } else {
      window.RailWatch.showToast("नोटिफिकेशन अनुमति नहीं मिली। कृपया ब्राउज़र सेटिंग में Allow करें।");
    }
  }

  function checkForNewNewsAlert() {
    if (localStorage.getItem(ALERTS_ENABLED_KEY) !== "1") return;
    if (!("Notification" in window) || Notification.permission !== "granted") return;

    const articles = window.RailWatch.state.articles;
    if (!Array.isArray(articles) || articles.length === 0) return;

    const newest = articles[0];
    const lastSeen = localStorage.getItem(LAST_SEEN_KEY);
    if (!lastSeen) {
      localStorage.setItem(LAST_SEEN_KEY, newest.id);
      return;
    }
    if (newest.id !== lastSeen) {
      localStorage.setItem(LAST_SEEN_KEY, newest.id);
      try {
        const n = new Notification(`रेलवॉच • ${newest.category || "ताज़ा ख़बर"}`, {
          body: newest.title,
          icon: "assets/train-logo.jpg",
        });
        n.onclick = () => {
          window.focus();
          window.RailWatch.openArticle(newest.id);
          n.close();
        };
      } catch {
        window.RailWatch.showToast(`नई ख़बर: ${newest.title}`);
      }
    }
  }

  async function pollLatestNews() {
    if (!window.RailWatch.state.isLiveBackend) return;
    try {
      const res = await fetch("/api/news", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (Array.isArray(data.articles) && data.articles.length > 0) {
        const oldTop = window.RailWatch.state.articles[0]?.id;
        window.RailWatch.state.articles = data.articles;
        if (data.articles[0].id !== oldTop) {
          window.RailWatch.renderAll();
          checkForNewNewsAlert();
        }
      }
    } catch {
      // ignore temporary network issue
    }
  }

  async function handleSubscribeSubmit(e) {
    e.preventDefault();
    const name = $("subName").value.trim() || "पाठक";
    const contact = $("subContact").value.trim();
    const type = $("subType").value;
    const status = $("subFormStatus");
    const btn = $("subSubmitBtn");

    if (!contact || contact.length < 5) {
      status.textContent = "कृपया सही WhatsApp नंबर या ईमेल दर्ज करें।";
      status.classList.add("error");
      status.hidden = false;
      return;
    }

    btn.disabled = true;
    status.hidden = true;

    try {
      if (window.RailWatch.state.isLiveBackend) {
        const res = await fetch("/api/news?action=subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, contact, type }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || "Failed");
        status.textContent = data.alreadySubscribed
          ? "✅ आप पहले से ही रेलवॉच न्यूज़ अलर्ट के सदस्य हैं!"
          : "✅ बधाई हो! आप रेलवॉच न्यूज़ अलर्ट से जुड़ गए हैं।";
      } else {
        const list = getLocalSubs();
        const exists = list.some((s) => s.contact.toLowerCase() === contact.toLowerCase());
        if (!exists) {
          list.unshift({
            id: `sub-${Date.now()}`,
            name,
            contact,
            type,
            createdAt: new Date().toISOString(),
          });
          saveLocalSubs(list);
        }
        status.textContent = exists
          ? "✅ आप पहले से ही जुड़े हुए हैं!"
          : "✅ आप रेलवॉच न्यूज़ अलर्ट से जुड़ गए हैं!";
      }
      status.classList.remove("error");
      status.hidden = false;
      $("subscribeForm").reset();
      window.RailWatch.showToast("सब्सक्राइब करने के लिए धन्यवाद!");
    } catch (err) {
      status.textContent = err.message || "सब्सक्राइब करने में समस्या आई।";
      status.classList.add("error");
      status.hidden = false;
    } finally {
      btn.disabled = false;
    }
  }

  // ============ ADMIN SUBSCRIBER LIST ============
  async function loadSubscribersForAdmin() {
    const listEl = $("subscribersList");
    const countEl = $("subCount");
    if (!listEl) return;

    const pinInput = $("adminPinInput");
    if (window.RailWatch.state.isLiveBackend && !cachedPin && pinInput) {
      // Prompt happens automatically only after admin logs in
      listEl.innerHTML = `<p style="color:#4b5563;font-size:0.88rem;">सदस्य सूची देखने के लिए कृपया पुनः लॉगिन करें।</p>`;
      return;
    }

    if (window.RailWatch.state.isLiveBackend) {
      try {
        const res = await fetch("/api/news?action=subscribers", {
          headers: { "x-admin-pin": cachedPin },
          cache: "no-store",
        });
        const data = await res.json();
        if (res.ok && data.ok) adminSubscribers = data.subscribers || [];
      } catch {
        // ignore
      }
    } else {
      adminSubscribers = getLocalSubs();
    }

    if (countEl) countEl.textContent = String(adminSubscribers.length);
    if (adminSubscribers.length === 0) {
      listEl.innerHTML = `<p style="text-align:center;color:#6b7280;padding:16px;">अभी कोई सदस्य नहीं जुड़ा है। पाठकों को <strong>🔔 सदस्य बनें</strong> बटन से जुड़ने को कहें!</p>`;
      return;
    }

    const esc = window.RailWatch.escapeHtml;
    const latestNews = window.RailWatch.state.articles[0];
    const shareMsg = latestNews
      ? `रेलवॉच (Rail Watch) ताज़ा ख़बर:\n${latestNews.title}\nपढ़ें: ${location.origin}#news-${encodeURIComponent(latestNews.id)}`
      : `रेलवॉच (Rail Watch) ताज़ा ख़बरें पढ़ें: ${location.origin}`;

    listEl.innerHTML = adminSubscribers
      .map((s) => {
        const digits = String(s.contact || "").replace(/\D/g, "");
        const waNum = digits.length === 10 ? `91${digits}` : digits;
        const isWa = s.type === "whatsapp" && waNum.length >= 10;
        return `
        <div class="manage-item">
          <div class="manage-item-info">
            <h4>${esc(s.name || "पाठक")} <small style="color:#6b7280;">(${esc(s.type || "whatsapp")})</small></h4>
            <div class="manage-item-meta">${esc(s.contact)}</div>
          </div>
          <div class="manage-item-actions">
            ${isWa ? `<a class="share-btn share-wa" style="padding:6px 10px;font-size:0.76rem;" target="_blank" rel="noopener" href="https://wa.me/${encodeURIComponent(waNum)}?text=${encodeURIComponent(shareMsg)}">📲 WhatsApp भेजें</a>` : ""}
            <button type="button" class="btn-danger" data-del-sub="${esc(s.id)}">हटाएँ</button>
          </div>
        </div>
      `;
      })
      .join("");

    listEl.querySelectorAll("[data-del-sub]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.delSub;
        if (!confirm("क्या आप इस सदस्य को हटाना चाहते हैं?")) return;
        if (window.RailWatch.state.isLiveBackend) {
          await fetch(`/api/news?action=subscriber&id=${encodeURIComponent(id)}`, {
            method: "DELETE",
            headers: { "x-admin-pin": cachedPin },
          });
        } else {
          saveLocalSubs(getLocalSubs().filter((x) => x.id !== id));
        }
        loadSubscribersForAdmin();
      });
    });
  }

  function exportSubscribersCsv() {
    const rows = [["Name", "Contact", "Type", "Date"]];
    adminSubscribers.forEach((s) => {
      rows.push([
        `"${String(s.name || "").replace(/"/g, '""')}"`,
        `"${String(s.contact || "").replace(/"/g, '""')}"`,
        `"${String(s.type || "").replace(/"/g, '""')}"`,
        `"${String(s.createdAt || "").slice(0, 10)}"`,
      ]);
    });
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rail-watch-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function openSubscribeModal() {
    $("subscribeModal").hidden = false;
    updateBellUI();
  }

  document.addEventListener("DOMContentLoaded", () => {
    ["openSubscribeTopBtn", "openSubscribeDrawerBtn", "sidebarSubscribeBtn"].forEach((id) => {
      const el = $(id);
      if (el) {
        el.addEventListener("click", (e) => {
          e.preventDefault();
          openSubscribeModal();
        });
      }
    });

    $("subscribeCloseBtn").addEventListener("click", () => {
      $("subscribeModal").hidden = true;
    });
    $("subscribeModal").addEventListener("click", (e) => {
      if (e.target === $("subscribeModal")) $("subscribeModal").hidden = true;
    });

    $("enableBrowserNotifBtn").addEventListener("click", enableBrowserNotifications);
    $("subscribeForm").addEventListener("submit", handleSubscribeSubmit);
    $("exportSubsCsvBtn").addEventListener("click", exportSubscribersCsv);

    // Capture admin PIN right when submitted (in-memory only, never saved to storage)
    const pinForm = $("adminPinForm");
    if (pinForm) {
      pinForm.addEventListener("submit", () => {
        const val = $("adminPinInput").value.trim();
        if (val) cachedPin = val;
      });
    }
    const logoutBtn = $("adminLogoutBtn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", () => {
        cachedPin = null;
      });
    }

    const subTabBtn = document.querySelector('[data-tab="subscribersTab"]');
    if (subTabBtn) {
      subTabBtn.addEventListener("click", loadSubscribersForAdmin);
    }

    updateBellUI();
    document.addEventListener("railwatch:updated", checkForNewNewsAlert);

    // Poll every 2 minutes for new stories when the site is open
    setInterval(pollLatestNews, 120000);
  });
})();
