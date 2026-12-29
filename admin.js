// Rail Watch (रेलवॉच) - Daily Reporter Admin Panel
(() => {
  const DEFAULT_LOCAL_PIN = "2016";
  let sessionPin = null;
  const SLOT_COUNT = 3;
  let slotDataUrls = ["", "", ""];
  let pendingSlotTasks = [null, null, null];
  let uploadedVideoDataUrl = "";
  let uploadedVideoRemoteUrl = "";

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
    const authorSel = $("newsAuthorSelect");
    if (authorSel) {
      authorSel.value = "बृज मोहन निरंजन";
      $("newsAuthor").hidden = true;
    }
    slotDataUrls = ["", "", ""];
    pendingSlotTasks = [null, null, null];
    for (let i = 0; i < SLOT_COUNT; i++) {
      const wrap = $(`imagePreviewWrap${i}`);
      const img = $(`imagePreview${i}`);
      const file = $(`newsImageFile${i}`);
      const url = $(`newsImageUrl${i}`);
      const cap = $(`newsImageCaption${i}`);
      const st = $(`imageStatus${i}`);
      if (wrap) wrap.hidden = true;
      if (img) img.src = "";
      if (file) file.value = "";
      if (url) url.value = "";
      if (cap) cap.value = "";
      if (st) {
        st.hidden = true;
        st.textContent = "";
      }
    }
    const oldWrap = $("imagePreviewWrap");
    if (oldWrap) oldWrap.hidden = true;
    const oldFile = $("newsImageFile");
    if (oldFile) oldFile.value = "";
    const oldUrl = $("newsImageUrl");
    if (oldUrl) oldUrl.value = "";
    uploadedVideoDataUrl = "";
    uploadedVideoRemoteUrl = "";
    const vidEl = $("newsVideoUrl");
    if (vidEl) vidEl.value = "";
    const vidFile = $("newsVideoFile");
    if (vidFile) vidFile.value = "";
    const vidWrap = $("adminVideoPreviewWrap");
    if (vidWrap) vidWrap.hidden = true;
    const vidPrev = $("adminVideoPreview");
    if (vidPrev) vidPrev.removeAttribute("src");
    const vidSt = $("videoUploadStatus");
    if (vidSt) {
      vidSt.hidden = true;
      vidSt.textContent = "";
    }
    $("saveNewsBtn").textContent = "🚀 ख़बर प्रकाशित करें";
    $("cancelEditBtn").hidden = true;
    hideStatus("newsFormStatus");
  }

  // Compress uploaded photo on client (with clean fallback if browser can't canvas-decode)
  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (e) => {
        const rawDataUrl = e.target.result;
        const img = new Image();
        img.onload = () => {
          try {
            const maxW = 900;
            const scale = img.width > maxW ? maxW / img.width : 1;
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            const ctx = canvas.getContext("2d");
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL("image/jpeg", 0.78));
          } catch {
            resolve(rawDataUrl);
          }
        };
        img.onerror = () => resolve(rawDataUrl);
        img.src = rawDataUrl;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  async function safeParseJson(res) {
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      return { ok: false, error: `सर्वर त्रुटि (${res.status}): कृपया थोड़ी देर बाद पुनः प्रयास करें।` };
    }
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
    const editAuthor = a.author || "बृज मोहन निरंजन";
    $("newsAuthor").value = editAuthor;
    const authorSel = $("newsAuthorSelect");
    if (authorSel) {
      if (editAuthor === "बृज मोहन निरंजन" || editAuthor === "अनिल शर्मा") {
        authorSel.value = editAuthor;
        $("newsAuthor").hidden = true;
      } else {
        authorSel.value = "__custom__";
        $("newsAuthor").hidden = false;
      }
    }
    $("newsSummary").value = a.summary || "";
    $("newsContent").value = a.content || "";
    $("newsBreaking").checked = Boolean(a.breaking);
    $("newsFeatured").checked = Boolean(a.featured);
    const vidEl = $("newsVideoUrl");
    if (vidEl) vidEl.value = a.videoUrl || "";

    slotDataUrls = ["", "", ""];
    pendingSlotTasks = [null, null, null];
    const imgs = window.RailWatch.getArticleImages
      ? window.RailWatch.getArticleImages(a)
      : a.image
        ? [{ url: a.image, caption: "" }]
        : [];
    for (let i = 0; i < SLOT_COUNT; i++) {
      const item = imgs[i];
      const fileEl = $(`newsImageFile${i}`);
      const urlEl = $(`newsImageUrl${i}`);
      const capEl = $(`newsImageCaption${i}`);
      const imgEl = $(`imagePreview${i}`);
      const wrapEl = $(`imagePreviewWrap${i}`);
      if (fileEl) fileEl.value = "";
      if (item && item.url) {
        if (item.url.startsWith("data:")) {
          slotDataUrls[i] = item.url;
          if (urlEl) urlEl.value = "";
        } else {
          slotDataUrls[i] = "";
          if (urlEl) urlEl.value = item.url;
        }
        if (capEl) capEl.value = item.caption || "";
        if (imgEl) imgEl.src = item.url;
        if (wrapEl) wrapEl.hidden = false;
      } else {
        if (urlEl) urlEl.value = "";
        if (capEl) capEl.value = "";
        if (wrapEl) wrapEl.hidden = true;
      }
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

    const saveBtn = $("saveNewsBtn");
    saveBtn.disabled = true;
    saveBtn.textContent = "⏳ प्रकाशित हो रहा है...";
    showStatus("newsFormStatus", "⏳ कृपया रुकें, ख़बर प्रकाशित हो रही है...");

    // Wait if any photo is still being compressed from mobile gallery
    const activeTasks = pendingSlotTasks.filter(Boolean);
    if (activeTasks.length > 0) {
      showStatus("newsFormStatus", "⏳ फोटो तैयार हो रही है, कृपया 1-2 सेकंड रुकें...");
      await Promise.allSettled(activeTasks);
    }

    const editId = $("editArticleId").value.trim();
    const images = [];
    for (let i = 0; i < SLOT_COUNT; i++) {
      const urlEl = $(`newsImageUrl${i}`);
      const capEl = $(`newsImageCaption${i}`);
      const urlVal = urlEl ? urlEl.value.trim() : "";
      const capVal = capEl ? capEl.value.trim() : "";
      const finalUrl = slotDataUrls[i] || urlVal || "";
      if (finalUrl) {
        images.push({ url: finalUrl, caption: capVal });
      }
    }
    // Fallback for single-slot cached markup
    if (images.length === 0) {
      const oldUrlEl = $("newsImageUrl");
      const oldUrl = oldUrlEl ? oldUrlEl.value.trim() : "";
      if (oldUrl) images.push({ url: oldUrl, caption: "" });
    }
    const finalImage = images[0]?.url || "";

    // If reporter picked a short video from album on live server, upload it separately first
    let finalVideoUrl = uploadedVideoRemoteUrl || ($("newsVideoUrl") ? $("newsVideoUrl").value.trim() : "");
    if (uploadedVideoDataUrl && !uploadedVideoRemoteUrl) {
      if (state.isLiveBackend) {
        showStatus("newsFormStatus", "⏳ वीडियो अपलोड हो रहा है, कृपया प्रतीक्षा करें...");
        try {
          const vRes = await fetch("/api/news?action=upload-video", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-admin-pin": sessionPin,
            },
            body: JSON.stringify({ dataUrl: uploadedVideoDataUrl }),
          });
          const vData = await safeParseJson(vRes);
          if (!vRes.ok || !vData.ok) {
            throw new Error(vData.error || "वीडियो अपलोड असफल रहा।");
          }
          finalVideoUrl = vData.videoUrl;
          uploadedVideoRemoteUrl = vData.videoUrl;
        } catch (err) {
          showStatus("newsFormStatus", `❌ ${err.message}`, true);
          saveBtn.disabled = false;
          saveBtn.textContent = editId ? "💾 बदलाव सेव करें" : "🚀 ख़बर प्रकाशित करें";
          return;
        }
      } else {
        // Local offline mode fallback
        finalVideoUrl = uploadedVideoDataUrl;
      }
    }

    const payload = {
      id: editId || `rw-${Date.now()}`,
      title: $("newsTitle").value.trim(),
      category: $("newsCategory").value,
      date: $("newsDate").value || new Date().toISOString().slice(0, 10),
      author: $("newsAuthor").value.trim() || "बृज मोहन निरंजन",
      summary: $("newsSummary").value.trim(),
      content: $("newsContent").value.trim(),
      image: finalImage,
      images,
      videoUrl: finalVideoUrl,
      breaking: $("newsBreaking").checked,
      featured: $("newsFeatured").checked,
    };

    if (!payload.title || !payload.content) {
      showStatus("newsFormStatus", "कृपया शीर्षक और पूरी ख़बर लिखें।", true);
      saveBtn.disabled = false;
      saveBtn.textContent = editId ? "💾 बदलाव सेव करें" : "🚀 ख़बर प्रकाशित करें";
      return;
    }

    try {
      if (state.isLiveBackend) {
        if (!sessionPin) {
          throw new Error("सत्र समाप्त हो गया है — कृपया लॉगआउट करके अपना ADMIN_PIN दोबारा डालें।");
        }
        const res = await fetch("/api/news", {
          method: editId ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            "x-admin-pin": sessionPin,
          },
          body: JSON.stringify(payload),
        });
        const data = await safeParseJson(res);
        if (!res.ok || !data.ok) {
          throw new Error(data.error || `प्रकाशन असफल (${res.status})।`);
        }
        if (data.article) {
          payload.id = data.article.id;
        }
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
      showStatus("newsFormStatus", "✅ ख़बर सफलतापूर्वक प्रकाशित हो गई! अब यह वेबसाइट पर लाइव है।");
      const statusEl = $("newsFormStatus");
      if (statusEl && statusEl.scrollIntoView) {
        statusEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
      showToast("✅ नई ख़बर प्रकाशित हो गई!");
    } catch (err) {
      showStatus("newsFormStatus", `❌ ${err.message || "ख़बर सेव करने में समस्या आई।"}`, true);
      const statusEl = $("newsFormStatus");
      if (statusEl && statusEl.scrollIntoView) {
        statusEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = $("editArticleId").value.trim()
        ? "💾 बदलाव सेव करें"
        : "🚀 ख़बर प्रकाशित करें";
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

    const authorSelect = $("newsAuthorSelect");
    if (authorSelect) {
      authorSelect.addEventListener("change", () => {
        if (authorSelect.value === "__custom__") {
          $("newsAuthor").hidden = false;
          $("newsAuthor").value = "";
          $("newsAuthor").focus();
        } else {
          $("newsAuthor").hidden = true;
          $("newsAuthor").value = authorSelect.value;
        }
      });
    }

    for (let i = 0; i < SLOT_COUNT; i++) {
      const fileEl = $(`newsImageFile${i}`);
      const urlEl = $(`newsImageUrl${i}`);
      const imgEl = $(`imagePreview${i}`);
      const wrapEl = $(`imagePreviewWrap${i}`);
      if (fileEl) {
        fileEl.addEventListener("change", (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const stEl = $(`imageStatus${i}`);
          if (stEl) {
            stEl.hidden = false;
            stEl.className = "slot-status is-loading";
            stEl.textContent = `⏳ फोटो ${i + 1} लोड हो रही है...`;
          }
          const task = compressImage(file)
            .then((dataUrl) => {
              slotDataUrls[i] = dataUrl;
              if (imgEl) imgEl.src = dataUrl;
              if (wrapEl) wrapEl.hidden = false;
              if (urlEl) urlEl.value = "";
              if (stEl) {
                stEl.className = "slot-status is-ok";
                stEl.textContent = `✅ फोटो ${i + 1} जुड़ गई!`;
              }
            })
            .catch(() => {
              if (stEl) {
                stEl.className = "slot-status is-err";
                stEl.textContent = `❌ फोटो ${i + 1} लोड नहीं हो सकी।`;
              }
              window.RailWatch.showToast(`फोटो ${i + 1} लोड नहीं हो सकी।`);
            })
            .finally(() => {
              pendingSlotTasks[i] = null;
            });
          pendingSlotTasks[i] = task;
        });
      }

      if (urlEl) {
        urlEl.addEventListener("input", () => {
          const url = urlEl.value.trim();
          if (url) {
            slotDataUrls[i] = "";
            if (imgEl) imgEl.src = url;
            if (wrapEl) wrapEl.hidden = false;
          } else if (!slotDataUrls[i] && wrapEl) {
            wrapEl.hidden = true;
          }
        });
      }
    }

    document.querySelectorAll("[data-remove-slot]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.removeSlot);
        slotDataUrls[i] = "";
        pendingSlotTasks[i] = null;
        const fileEl = $(`newsImageFile${i}`);
        const urlEl = $(`newsImageUrl${i}`);
        const capEl = $(`newsImageCaption${i}`);
        const wrapEl = $(`imagePreviewWrap${i}`);
        const stEl = $(`imageStatus${i}`);
        if (fileEl) fileEl.value = "";
        if (urlEl) urlEl.value = "";
        if (capEl) capEl.value = "";
        if (wrapEl) wrapEl.hidden = true;
        if (stEl) {
          stEl.hidden = true;
          stEl.textContent = "";
        }
      });
    });

    // Direct video pick from phone album (<= 3.5 MB)
    const videoFileEl = $("newsVideoFile");
    if (videoFileEl) {
      videoFileEl.addEventListener("change", (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const stEl = $("videoUploadStatus");
        const sizeMb = file.size / (1024 * 1024);
        if (sizeMb > 3.5) {
          uploadedVideoDataUrl = "";
          uploadedVideoRemoteUrl = "";
          videoFileEl.value = "";
          if (stEl) {
            stEl.hidden = false;
            stEl.className = "slot-status is-err";
            stEl.textContent = `⚠️ यह वीडियो ${sizeMb.toFixed(1)} MB का है। सीधे अपलोड के लिए 3.5 MB से छोटा क्लिप चुनें (या YouTube पर डालकर लिंक पेस्ट करें)।`;
          }
          return;
        }
        if (stEl) {
          stEl.hidden = false;
          stEl.className = "slot-status is-loading";
          stEl.textContent = "⏳ वीडियो तैयार हो रहा है...";
        }
        const reader = new FileReader();
        reader.onload = (ev) => {
          uploadedVideoDataUrl = ev.target.result;
          uploadedVideoRemoteUrl = "";
          const prev = $("adminVideoPreview");
          const wrap = $("adminVideoPreviewWrap");
          if (prev) prev.src = uploadedVideoDataUrl;
          if (wrap) wrap.hidden = false;
          if ($("newsVideoUrl")) $("newsVideoUrl").value = "";
          if (stEl) {
            stEl.className = "slot-status is-ok";
            stEl.textContent = `✅ वीडियो तैयार है (${sizeMb.toFixed(1)} MB) — अब ख़बर प्रकाशित करें!`;
          }
        };
        reader.onerror = () => {
          if (stEl) {
            stEl.className = "slot-status is-err";
            stEl.textContent = "❌ वीडियो लोड नहीं हो सका।";
          }
        };
        reader.readAsDataURL(file);
      });
    }
    const removeVidBtn = $("removeVideoBtn");
    if (removeVidBtn) {
      removeVidBtn.addEventListener("click", () => {
        uploadedVideoDataUrl = "";
        uploadedVideoRemoteUrl = "";
        if ($("newsVideoFile")) $("newsVideoFile").value = "";
        if ($("newsVideoUrl")) $("newsVideoUrl").value = "";
        if ($("adminVideoPreview")) $("adminVideoPreview").removeAttribute("src");
        if ($("adminVideoPreviewWrap")) $("adminVideoPreviewWrap").hidden = true;
        if ($("videoUploadStatus")) $("videoUploadStatus").hidden = true;
      });
    }

    // Home Tab 1-tap quick buttons (great from Home Screen App!)
    const quickPostBtn = $("homeQuickPostBtn");
    if (quickPostBtn) {
      quickPostBtn.addEventListener("click", () => {
        openModal();
        if (sessionPin) {
          resetForm();
          switchTab("postTab");
        }
      });
    }

    const quickPhotoBtn = $("homeQuickPhotoBtn");
    if (quickPhotoBtn) {
      quickPhotoBtn.addEventListener("click", () => {
        openModal();
        if (sessionPin) {
          resetForm();
          switchTab("postTab");
          const p0 = $("newsImageFile0");
          if (p0) {
            p0.scrollIntoView({ behavior: "smooth", block: "center" });
            setTimeout(() => p0.click(), 200);
          }
        }
      });
    }

    const quickManageBtn = $("homeQuickManageBtn");
    if (quickManageBtn) {
      quickManageBtn.addEventListener("click", () => {
        openModal();
        if (sessionPin) {
          switchTab("manageTab");
        }
      });
    }

    $("exportBackupBtn").addEventListener("click", exportBackup);
    $("importBackupInput").addEventListener("change", importBackup);
  });
})();
