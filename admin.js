// Rail Watch (रेलवॉच) - Daily Reporter Admin Panel
(() => {
  const DEFAULT_LOCAL_PIN = "2016";
  let sessionPin = null;
  let uploadedImageDataUrl = "";

  function $(id) {
    return document.getElementById(id);
  }

  function showStatus(elId, message, isError = false) {
    const el = $(elId);
    if (!el) return;
    el.textContent = message;
    el.classList.toggle("error", isError);
    el.hidden = false;
  }

  function hideStatus(elId) {
    const el = $(elId);
    if (el) el.hidden = true;
  }

  function openModal() {
    $("adminModal").hidden = false;
    $("newsDate").value = $("newsDate").value || new Date().toISOString().slice(0, 10);
    if (window.RailWatch.state.isLiveBackend) {
      $("pinHelpText").innerHTML = window.RailWatch.state.pinConfigured
        ? `लाइव वेबसाइट पर ख़बर प्रकाशित करने के लिए अपना <strong>ADMIN_PIN</strong> दर्ज करें।`
        : `⚠️ Netlify पर <code>ADMIN_PIN</code> अभी सेट नहीं है। कृपया Netlify Dashboard → Site configuration → Environment variables में <strong>ADMIN_PIN</strong> जोड़ें।`;
      $("adminModeSubtitle").textContent = "लाइव सर्वर मोड — प्रकाशित ख़बर तुरंत पूरी दुनिया को दिखेगी";
    } else {
      $("pinHelpText").innerHTML =
        `आगे बढ़ने के लिए अपना रिपोर्टर पिन (PIN) दर्ज करें।<br /><small>स्थानीय मोड डिफ़ॉल्ट पिन: <strong>${DEFAULT_LOCAL_PIN}</strong></small>`;
      $("adminModeSubtitle").textContent = "स्थानीय मोड — Netlify पर डिप्लॉय करते ही यह ऑटो-लाइव हो जाएगा";
    }

    if (sessionPin) {
      showDashboard();
    } else {
      $("adminLoginScreen").hidden = false;
      $("adminDashboard").hidden = true;
      $("adminPinInput").focus();
    }
  }

  function closeModal() {
    $("adminModal").hidden = true;
  }

  function showDashboard() {
    $("adminLoginScreen").hidden = true;
    $("adminDashboard").hidden = false;
    $("settingAdText").value = window.RailWatch.state.settings.adText || "";
    $("settingPhone").value =
      window.RailWatch.state.settings.phone === "रिपोर्टर पैनल से जोड़ें"
        ? ""
        : window.RailWatch.state.settings.phone || "";
    renderManageList();
  }

  function switchTab(tabId) {
    document.querySelectorAll(".tab-btn[data-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabId);
    });
    document.querySelectorAll(".tab-content").forEach((panel) => {
      panel.hidden = panel.id !== tabId;
    });
    if (tabId === "manageTab") renderManageList();
  }

  function resetForm() {
    $("newsForm").reset();
    $("editArticleId").value = "";
    $("newsDate").value = new Date().toISOString().slice(0, 10);
    $("newsAuthor").value = "बृज मोहन निरंजन";
    uploadedImageDataUrl = "";
    $("imagePreviewWrap").hidden = true;
    $("imagePreview").src = "";
    $("saveNewsBtn").textContent = "🚀 ख़बर प्रकाशित करें";
    $("cancelEditBtn").hidden = true;
    hideStatus("newsFormStatus");
  }

  // Compress uploaded photo on client so it uploads cleanly & fast from mobile
  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const maxW = 960;
          const scale = img.width > maxW ? maxW / img.width : 1;
          const canvas = document.createElement("canvas");
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.78));
        };
        img.onerror = reject;
        img.src = e.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  function renderManageList() {
    const list = $("manageNewsList");
    const countEl = $("manageCount");
    const articles = window.RailWatch.state.articles;
    countEl.textContent = String(articles.length);

    if (articles.length === 0) {
      list.innerHTML = `<p style="text-align:center;color:#6b7280;">अभी कोई ख़बर नहीं है।</p>`;
      return;
    }

    const esc = window.RailWatch.escapeHtml;
    list.innerHTML = articles
      .map(
        (a) => `
      <div class="manage-item">
        <div class="manage-item-info">
          <h4>${esc(a.title)}</h4>
          <div class="manage-item-meta">
            ${esc(a.category)} • ${esc(window.RailWatch.formatDisplayDate(a.date))}
            ${a.breaking ? " • <strong>BREAKING</strong>" : ""}
            ${a.featured ? " • <strong>मुख्य</strong>" : ""}
          </div>
        </div>
        <div class="manage-item-actions">
          <button type="button" class="btn-secondary btn-sm" data-edit="${esc(a.id)}">संपादित</button>
          <button type="button" class="btn-danger" data-delete="${esc(a.id)}">हटाएँ</button>
        </div>
      </div>
    `
      )
      .join("");

    list.querySelectorAll("[data-edit]").forEach((btn) => {
      btn.addEventListener("click", () => startEdit(btn.dataset.edit));
    });
    list.querySelectorAll("[data-delete]").forEach((btn) => {
      btn.addEventListener("click", () => deleteArticle(btn.dataset.delete));
    });
  }

  function startEdit(id) {
    const a = window.RailWatch.state.articles.find((item) => item.id === id);
    if (!a) return;
    $("editArticleId").value = a.id;
    $("newsTitle").value = a.title;
    $("newsCategory").value = a.category;
    $("newsDate").value = a.date;
    $("newsAuthor").value = a.author || "बृज मोहन निरंजन";
    $("newsSummary").value = a.summary || "";
    $("newsContent").value = a.content || "";
    $("newsBreaking").checked = Boolean(a.breaking);
    $("newsFeatured").checked = Boolean(a.featured);

    uploadedImageDataUrl = a.image && a.image.startsWith("data:") ? a.image : "";
    $("newsImageUrl").value = a.image && !a.image.startsWith("data:") ? a.image : "";
    if (a.image) {
      $("imagePreview").src = a.image;
      $("imagePreviewWrap").hidden = false;
    } else {
      $("imagePreviewWrap").hidden = true;
    }

    $("saveNewsBtn").textContent = "💾 बदलाव सेव करें";
    $("cancelEditBtn").hidden = false;
    switchTab("postTab");
  }

  async function deleteArticle(id) {
    if (!confirm("क्या आप वाकई इस ख़बर को हटाना चाहते हैं?")) return;
    const { state, saveLocalArticles, renderAll, showToast } = window.RailWatch;

    if (state.isLiveBackend) {
      try {
        const res = await fetch(`/api/news?id=${encodeURIComponent(id)}`, {
          method: "DELETE",
          headers: { "x-admin-pin": sessionPin },
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || "Delete failed");
      } catch (err) {
        showToast(err.message);
        return;
      }
    }

    state.articles = state.articles.filter((a) => a.id !== id);
    if (!state.isLiveBackend) saveLocalArticles();
    renderAll();
    renderManageList();
    showToast("ख़बर हटा दी गई।");
  }

  async function handlePinSubmit(e) {
    e.preventDefault();
    hideStatus("adminPinError");
    const pin = $("adminPinInput").value.trim();
    if (!pin) return;

    if (window.RailWatch.state.isLiveBackend) {
      try {
        const res = await fetch("/api/news?action=verify", {
          method: "POST",
          headers: { "x-admin-pin": pin },
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          showStatus("adminPinError", data.error || "गलत पिन!", true);
          return;
        }
        sessionPin = pin;
        $("adminPinInput").value = "";
        showDashboard();
      } catch {
        showStatus("adminPinError", "सर्वर से संपर्क नहीं हो सका।", true);
      }
    } else {
      if (pin !== DEFAULT_LOCAL_PIN) {
        showStatus(
          "adminPinError",
          `गलत पिन! स्थानीय मोड में डिफ़ॉल्ट पिन ${DEFAULT_LOCAL_PIN} है।`,
          true
        );
        return;
      }
      sessionPin = pin;
      $("adminPinInput").value = "";
      showDashboard();
    }
  }

  async function handleNewsSubmit(e) {
    e.preventDefault();
    hideStatus("newsFormStatus");
    const { state, saveLocalArticles, renderAll, showToast } = window.RailWatch;

    const editId = $("editArticleId").value.trim();
    const imageUrl = $("newsImageUrl").value.trim();
    const finalImage = uploadedImageDataUrl || imageUrl || "";

    const payload = {
      id: editId || `rw-${Date.now()}`,
      title: $("newsTitle").value.trim(),
      category: $("newsCategory").value,
      date: $("newsDate").value || new Date().toISOString().slice(0, 10),
      author: $("newsAuthor").value.trim() || "बृज मोहन निरंजन",
      summary: $("newsSummary").value.trim(),
      content: $("newsContent").value.trim(),
      image: finalImage,
      breaking: $("newsBreaking").checked,
      featured: $("newsFeatured").checked,
    };

    if (!payload.title || !payload.content) {
      showStatus("newsFormStatus", "कृपया शीर्षक और पूरी ख़बर लिखें।", true);
      return;
    }

    const saveBtn = $("saveNewsBtn");
    saveBtn.disabled = true;

    try {
      if (state.isLiveBackend) {
        const res = await fetch("/api/news", {
          method: editId ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            "x-admin-pin": sessionPin,
          },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || "Failed to publish");
        if (data.article) payload.id = data.article.id;
      }

      if (payload.featured) {
        state.articles.forEach((a) => (a.featured = false));
      }

      if (editId) {
        const idx = state.articles.findIndex((a) => a.id === editId);
        if (idx !== -1) state.articles[idx] = { ...state.articles[idx], ...payload };
      } else {
        state.articles.unshift(payload);
      }

      if (!state.isLiveBackend) saveLocalArticles();
      renderAll();
      renderManageList();
      resetForm();
      showStatus("newsFormStatus", "✅ ख़बर सफलतापूर्वक प्रकाशित हो गई!");
      showToast("नई ख़बर प्रकाशित हो गई!");
    } catch (err) {
      showStatus("newsFormStatus", err.message || "ख़बर सेव करने में समस्या आई।", true);
    } finally {
      saveBtn.disabled = false;
    }
  }

  async function handleSettingsSubmit(e) {
    e.preventDefault();
    const { state, saveLocalSettings, renderAll, showToast } = window.RailWatch;
    const newSettings = {
      adText:
        $("settingAdText").value.trim() ||
        "अपना विज्ञापन रेलवॉच न्यूज़ पोर्टल पर दें — उरई, जालौन एवं रेलवे नेटवर्क में सीधी पहुँच",
      phone: $("settingPhone").value.trim() || "रिपोर्टर पैनल से जोड़ें",
    };

    if (state.isLiveBackend) {
      try {
        const res = await fetch("/api/news?action=settings", {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "x-admin-pin": sessionPin,
          },
          body: JSON.stringify(newSettings),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || "Failed");
      } catch (err) {
        showStatus("settingsStatus", err.message, true);
        return;
      }
    }

    state.settings = { ...state.settings, ...newSettings };
    if (!state.isLiveBackend) saveLocalSettings();
    renderAll();
    showStatus("settingsStatus", "✅ सेटिंग्स सेव हो गईं!");
    showToast("सेटिंग्स अपडेट हो गईं।");
  }

  function exportBackup() {
    const data = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        articles: window.RailWatch.state.articles,
        settings: window.RailWatch.state.settings,
      },
      null,
      2
    );
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rail-watch-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importBackup(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        if (!Array.isArray(parsed.articles)) throw new Error("Invalid backup file");
        window.RailWatch.state.articles = parsed.articles;
        if (parsed.settings) window.RailWatch.state.settings = parsed.settings;
        window.RailWatch.saveLocalArticles();
        window.RailWatch.saveLocalSettings();
        window.RailWatch.renderAll();
        renderManageList();
        window.RailWatch.showToast("बैकअप सफलतापूर्वक लोड हो गया!");
      } catch {
        window.RailWatch.showToast("अमान्य बैकअप फ़ाइल।");
      }
    };
    reader.readAsText(file);
  }

  document.addEventListener("DOMContentLoaded", () => {
    [
      "openAdminTopBtn",
      "drawerAdminBtn",
      "sidebarAdminBtn",
      "inlinePostBtn",
      "footerAdminBtn",
    ].forEach((id) => {
      const btn = $(id);
      if (btn) btn.addEventListener("click", openModal);
    });

    document.addEventListener("railwatch:open-admin", openModal);
    document.addEventListener("railwatch:updated", () => {
      if (!$("adminDashboard").hidden) renderManageList();
    });

    $("adminCloseBtn").addEventListener("click", closeModal);
    $("adminModal").addEventListener("click", (e) => {
      if (e.target === $("adminModal")) closeModal();
    });

    $("adminPinForm").addEventListener("submit", handlePinSubmit);
    $("adminLogoutBtn").addEventListener("click", () => {
      sessionPin = null;
      resetForm();
      $("adminDashboard").hidden = true;
      $("adminLoginScreen").hidden = false;
    });

    document.querySelectorAll(".tab-btn[data-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    $("newsForm").addEventListener("submit", handleNewsSubmit);
    $("cancelEditBtn").addEventListener("click", resetForm);
    $("settingsForm").addEventListener("submit", handleSettingsSubmit);

    $("newsImageFile").addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        uploadedImageDataUrl = await compressImage(file);
        $("imagePreview").src = uploadedImageDataUrl;
        $("imagePreviewWrap").hidden = false;
        $("newsImageUrl").value = "";
      } catch {
        window.RailWatch.showToast("फोटो लोड नहीं हो सकी।");
      }
    });

    $("newsImageUrl").addEventListener("input", () => {
      const url = $("newsImageUrl").value.trim();
      if (url) {
        uploadedImageDataUrl = "";
        $("imagePreview").src = url;
        $("imagePreviewWrap").hidden = false;
      } else if (!uploadedImageDataUrl) {
        $("imagePreviewWrap").hidden = true;
      }
    });

    $("removeImageBtn").addEventListener("click", () => {
      uploadedImageDataUrl = "";
      $("newsImageFile").value = "";
      $("newsImageUrl").value = "";
      $("imagePreviewWrap").hidden = true;
    });

    $("exportBackupBtn").addEventListener("click", exportBackup);
    $("importBackupInput").addEventListener("change", importBackup);
  });
})();
