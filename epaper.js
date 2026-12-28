// Rail Watch (रेलवॉच) - E-Paper Broadsheet & Shareable News Cutting Generator
(() => {
  let zoomLevel = 1;
  let currentCuttingDataUrl = "";
  let currentCuttingTitle = "rail-watch-cutting";

  // Custom page clipper state
  let pageImg = null;
  let isDragging = false;
  let dragStart = { x: 0, y: 0 };
  let cropRect = null;

  function $(id) {
    return document.getElementById(id);
  }

  function photoImgHeight(img) {
    return img && img.width ? img.height / img.width : 0.6;
  }

  function loadImageSafe(src) {
    return new Promise((resolve) => {
      if (!src) return resolve(null);
      const img = new Image();
      if (/^https?:\/\//i.test(src) && !src.startsWith(location.origin)) {
        img.crossOrigin = "anonymous";
      }
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function wrapLines(ctx, text, maxWidth) {
    const paragraphs = String(text || "").split(/\n+/);
    const lines = [];
    paragraphs.forEach((para, pIdx) => {
      const words = para.trim().split(/\s+/).filter(Boolean);
      let line = "";
      for (const word of words) {
        const test = line ? `${line} ${word}` : word;
        if (ctx.measureText(test).width > maxWidth && line) {
          lines.push(line);
          line = word;
        } else {
          line = test;
        }
      }
      if (line) lines.push(line);
      if (pIdx < paragraphs.length - 1) lines.push("");
    });
    return lines;
  }

  function drawCuttingMasthead(ctx, width, dateLabel, logoImg) {
    const pad = 28;
    // Top yellow masthead band
    const grad = ctx.createLinearGradient(0, 0, 0, 148);
    grad.addColorStop(0, "#ffe63b");
    grad.addColorStop(1, "#ffdd1a");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, 148);

    // Top magenta border
    ctx.fillStyle = "#c8105c";
    ctx.fillRect(0, 0, width, 8);

    // Top meta row
    ctx.fillStyle = "#1f242b";
    ctx.font = "700 18px 'Noto Sans Devanagari', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("राष्ट्रीय हिंदी समाचार पत्र", pad, 34);

    ctx.textAlign = "center";
    ctx.fillStyle = "#9c0b46";
    ctx.fillText("भारत सरकार से पंजीकृत", width / 2, 34);

    ctx.textAlign = "right";
    ctx.fillStyle = "#1f242b";
    ctx.font = "700 16px 'Inter', sans-serif";
    ctx.fillText("Reg. No.: UPBIL/2016/71409", width - pad, 34);

    // Dashed rule
    ctx.strokeStyle = "rgba(200,16,92,0.35)";
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(pad, 46);
    ctx.lineTo(width - pad, 46);
    ctx.stroke();
    ctx.setLineDash([]);

    // Logo
    const logoSize = 84;
    if (logoImg) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(pad, 55, logoSize, logoSize, 12);
      ctx.clip();
      ctx.drawImage(logoImg, pad, 55, logoSize, logoSize);
      ctx.restore();
    }

    // Hindi Brand Title
    ctx.textAlign = "left";
    ctx.fillStyle = "#c8105c";
    ctx.font = "900 58px 'Noto Serif Devanagari', serif";
    ctx.fillText("रेलवॉच", pad + (logoImg ? logoSize + 18 : 0), 110);

    ctx.fillStyle = "#111827";
    ctx.font = "900 18px 'Merriweather', serif";
    ctx.fillText("RAIL WATCH  •  ई-पेपर कटिंग", pad + (logoImg ? logoSize + 20 : 0), 136);

    // Date pill on right
    const badgeW = 210;
    ctx.fillStyle = "#dc141b";
    ctx.beginPath();
    ctx.roundRect(width - pad - badgeW, 74, badgeW, 44, 8);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = "700 18px 'Inter', sans-serif";
    ctx.fillText(dateLabel || "", width - pad - badgeW / 2, 102);

    // Magenta office/editor bar
    ctx.fillStyle = "#b00e4f";
    ctx.fillRect(0, 148, width, 40);
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = "700 17px 'Noto Sans Devanagari', sans-serif";
    ctx.fillText(
      "प्रधान संपादक : अनिल शर्मा  •  समाचार संपादक : बृज मोहन निरंजन  •  स्टेशन रोड, उरई (जालौन)",
      width / 2,
      174
    );

    return 188;
  }

  function drawCuttingFooter(ctx, width, yStart) {
    ctx.fillStyle = "#141416";
    ctx.fillRect(0, yStart, width, 58);
    ctx.fillStyle = "#ffdd1a";
    ctx.fillRect(0, yStart, width, 4);

    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left";
    ctx.font = "700 17px 'Noto Sans Devanagari', sans-serif";
    ctx.fillText("रेलवॉच (Rail Watch) — उरई (जालौन) संस्करण", 28, yStart + 36);

    ctx.fillStyle = "#ffdd1a";
    ctx.textAlign = "right";
    ctx.font = "700 16px 'Inter', sans-serif";
    ctx.fillText(location.host || "rail-watch-orai.netlify.app", width - 28, yStart + 36);
  }

  // Generate crisp, LARGE-TEXT branded PNG cutting readable even on small phones & WhatsApp
  async function generateArticleCutting(article) {
    if (!article) return;
    const width = 960;
    const pad = 36;
    const innerW = width - pad * 2;
    const dateLabel = window.RailWatch.formatDisplayDate(article.date);

    // Ensure web fonts ready if supported
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const articleImgs = window.RailWatch.getArticleImages
      ? window.RailWatch.getArticleImages(article)
      : article.image
        ? [{ url: article.image, caption: "" }]
        : [];

    const [logoImg, ...loadedPhotos] = await Promise.all([
      loadImageSafe("assets/train-logo.jpg"),
      ...articleImgs.slice(0, 3).map((item) => loadImageSafe(item.url)),
    ]);

    const photoEntries = articleImgs
      .slice(0, 3)
      .map((item, idx) => ({ img: loadedPhotos[idx], caption: item.caption || "" }))
      .filter((entry) => entry.img);

    // Measure text on temp canvas first
    const measureCanvas = document.createElement("canvas");
    const mctx = measureCanvas.getContext("2d");

    mctx.font = "900 46px 'Noto Serif Devanagari', serif";
    const titleLines = wrapLines(mctx, article.title, innerW);

    mctx.font = "800 26px 'Noto Sans Devanagari', sans-serif";
    const summaryLines = article.summary ? wrapLines(mctx, article.summary, innerW - 28) : [];

    mctx.font = "500 29px 'Noto Sans Devanagari', sans-serif";
    const bodyLines = wrapLines(mctx, article.content || "", innerW); // Full news — no truncation!

    const headerH = 188;
    const footerH = 60;
    const catRowH = 56;
    const titleH = titleLines.length * 60;
    const metaH = 50;
    const summaryH = summaryLines.length ? summaryLines.length * 40 + 30 : 0;

    // Newspaper framed photo strip height (1, 2, or 3 photos side by side!)
    const hasCaptions = photoEntries.some((p) => p.caption);
    const captionStripH = hasCaptions ? 54 : 0;
    const stripPhotoH =
      photoEntries.length === 0
        ? 0
        : photoEntries.length === 1
          ? Math.min(460, Math.round((photoImgHeight(photoEntries[0].img)) * innerW))
          : 255;
    const photoStripTotalH = photoEntries.length ? stripPhotoH + captionStripH + 28 : 0;

    // Exact height calculation so there is ZERO blank space above the footer!
    const bodyH = bodyLines.reduce((sum, line) => sum + (line === "" ? 16 : 42), 0);
    const bottomPad = 24;
    const rawTotalH = headerH + catRowH + titleH + metaH + summaryH + photoStripTotalH + bodyH + bottomPad + footerH;
    const totalH = rawTotalH;

    // Keep full 2x HD sharpness unless the article is extremely tall (prevents mobile browser canvas crash)
    const maxSafeHeight = 15000;
    const SCALE = rawTotalH * 2 <= maxSafeHeight ? 2 : Math.max(1, maxSafeHeight / rawTotalH);
    const canvas = document.createElement("canvas");
    canvas.width = width * SCALE;
    canvas.height = totalH * SCALE;
    const ctx = canvas.getContext("2d");
    ctx.scale(SCALE, SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    // Pure crisp white background for maximum text contrast on WhatsApp
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, totalH);

    // Subtle outer border
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, width - 4, totalH - 4);

    let y = drawCuttingMasthead(ctx, width, dateLabel, logoImg) + 30;

    // Category badge
    const catText = String(article.category || "ताज़ा ख़बर");
    ctx.font = "800 20px 'Noto Sans Devanagari', sans-serif";
    const badgeW = Math.max(120, ctx.measureText(catText).width + 30);
    ctx.fillStyle = "#dc141b";
    ctx.beginPath();
    ctx.roundRect(pad, y, badgeW, 38, 5);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "left";
    ctx.fillText(catText, pad + 15, y + 26);

    if (article.breaking) {
      ctx.fillStyle = "#111827";
      ctx.beginPath();
      ctx.roundRect(pad + badgeW + 10, y, 128, 38, 5);
      ctx.fill();
      ctx.fillStyle = "#ffdd1a";
      ctx.fillText("BREAKING", pad + badgeW + 22, y + 26);
    }

    y += catRowH + 12;

    // Headline (large, bold, pure black for instant readability)
    ctx.fillStyle = "#000000";
    ctx.font = "900 46px 'Noto Serif Devanagari', serif";
    for (const line of titleLines) {
      ctx.fillText(line, pad, y);
      y += 60;
    }

    // Byline
    ctx.fillStyle = "#1f2937";
    ctx.font = "700 21px 'Noto Sans Devanagari', sans-serif";
    ctx.fillText(`✍️ ${article.author || "रेलवॉच ब्यूरो"}   •   📅 ${dateLabel}`, pad, y + 6);
    ctx.strokeStyle = "#c8105c";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pad, y + 24);
    ctx.lineTo(width - pad, y + 24);
    ctx.stroke();
    y += metaH;

    // Yellow strapline summary bar (classic Hindi newspaper style!)
    if (summaryLines.length) {
      const boxH = summaryLines.length * 40 + 18;
      ctx.fillStyle = "#ffdd1a";
      ctx.fillRect(pad, y, innerW, boxH);
      ctx.fillStyle = "#000000";
      ctx.font = "800 26px 'Noto Sans Devanagari', sans-serif";
      let sy = y + 36;
      for (const line of summaryLines) {
        ctx.fillText(line, pad + 16, sy);
        sy += 40;
      }
      y += boxH + 18;
    }

    // Framed newspaper photo strip (1, 2, or 3 photos side by side with captions!)
    if (photoEntries.length > 0) {
      const count = photoEntries.length;
      const gap = 12;
      const boxW = (innerW - gap * (count - 1)) / count;

      photoEntries.forEach((entry, idx) => {
        const bx = pad + idx * (boxW + gap);
        const by = y;
        const boxTotalH = stripPhotoH + captionStripH;

        ctx.fillStyle = "#ffffff";
        ctx.fillRect(bx, by, boxW, boxTotalH);

        const iw = entry.img.width;
        const ih = entry.img.height;
        const targetRatio = boxW / stripPhotoH;
        const imgRatio = iw / ih;
        let sx = 0, sy = 0, sw = iw, sh = ih;
        if (imgRatio > targetRatio) {
          sw = ih * targetRatio;
          sx = (iw - sw) / 2;
        } else {
          sh = iw / targetRatio;
          sy = (ih - sh) / 2;
        }
        ctx.drawImage(entry.img, sx, sy, sw, sh, bx, by, boxW, stripPhotoH);

        if (hasCaptions) {
          ctx.strokeStyle = "#000000";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(bx, by + stripPhotoH);
          ctx.lineTo(bx + boxW, by + stripPhotoH);
          ctx.stroke();

          ctx.fillStyle = "#000000";
          ctx.font = count === 1
            ? "800 21px 'Noto Sans Devanagari', sans-serif"
            : "800 18px 'Noto Sans Devanagari', sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(
            (entry.caption || "").slice(0, count === 1 ? 62 : 30),
            bx + boxW / 2,
            by + stripPhotoH + 34
          );
          ctx.textAlign = "left";
        }

        ctx.strokeStyle = "#000000";
        ctx.lineWidth = 2.5;
        ctx.strokeRect(bx, by, boxW, boxTotalH);
      });

      y += stripPhotoH + captionStripH + 28;
    }

    // Body text (large, medium-bold, pure black for super clear reading on phones!)
    ctx.fillStyle = "#000000";
    ctx.font = "500 29px 'Noto Sans Devanagari', sans-serif";
    for (const line of bodyLines) {
      if (line === "") {
        y += 16;
      } else {
        ctx.fillText(line, pad, y);
        y += 42;
      }
    }

    // Trim canvas to the EXACT end of the text + snug bottom padding (mathematically ZERO blank space!)
    const exactBottomPad = 18;
    const exactTotalH = y + exactBottomPad + footerH;
    const outCanvas = document.createElement("canvas");
    outCanvas.width = width * SCALE;
    outCanvas.height = Math.round(exactTotalH * SCALE);
    const octx = outCanvas.getContext("2d");
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = "high";
    octx.drawImage(
      canvas,
      0,
      0,
      width * SCALE,
      Math.round((exactTotalH - footerH) * SCALE),
      0,
      0,
      width * SCALE,
      Math.round((exactTotalH - footerH) * SCALE)
    );
    octx.save();
    octx.scale(SCALE, SCALE);
    drawCuttingFooter(octx, width, exactTotalH - footerH);
    octx.strokeStyle = "#111827";
    octx.lineWidth = 4;
    octx.strokeRect(2, 2, width - 4, exactTotalH - 4);
    octx.restore();

    currentCuttingDataUrl = outCanvas.toDataURL("image/png");
    currentCuttingTitle = `rail-watch-${(article.date || "news").slice(0, 10)}.png`;
    openCuttingPreview(article.title);
  }

  function openCuttingPreview(title) {
    $("cuttingPreviewImg").src = currentCuttingDataUrl;
    $("cuttingPreviewTitle").textContent = title || "रेलवॉच न्यूज़ कटिंग";
    $("cuttingModal").hidden = false;
  }

  function downloadCutting() {
    if (!currentCuttingDataUrl) return;
    const a = document.createElement("a");
    a.href = currentCuttingDataUrl;
    a.download = currentCuttingTitle;
    a.click();
    window.RailWatch.showToast("कटिंग डाउनलोड हो गई!");
  }

  async function shareCutting() {
    if (!currentCuttingDataUrl) return;
    try {
      const res = await fetch(currentCuttingDataUrl);
      const blob = await res.blob();
      const file = new File([blob], currentCuttingTitle, { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: "रेलवॉच (Rail Watch) न्यूज़ कटिंग",
          text: `${$("cuttingPreviewTitle").textContent}\n\nपढ़ें रेलवॉच ई-पेपर पर: ${location.origin}`,
        });
        return;
      }
    } catch {
      // User cancelled or browser doesn't support file share — fallback below
    }
    downloadCutting();
    const msg = `रेलवॉच (Rail Watch) न्यूज़ कटिंग:\n${$("cuttingPreviewTitle").textContent}\n${location.origin}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  }

  // E-Paper Broadsheet Renderer
  function renderEpaperSheet() {
    const sheet = $("epaperBroadsheet");
    const dateFilter = $("epaperDateFilter").value;
    const articles = window.RailWatch.state.articles;
    const esc = window.RailWatch.escapeHtml;

    let list = articles;
    if (dateFilter) {
      const exact = articles.filter((a) => String(a.date).slice(0, 10) === dateFilter);
      list = exact;
    }

    const displayDate = dateFilter
      ? window.RailWatch.formatDisplayDate(dateFilter)
      : window.RailWatch.formatDisplayDate(new Date().toISOString().slice(0, 10));

    $("epaperEditionDate").textContent = displayDate;

    if (list.length === 0) {
      sheet.innerHTML = `
        <div class="epaper-empty">
          <p>इस तारीख (${esc(displayDate)}) को अभी कोई ख़बर नहीं है।</p>
          <button type="button" class="btn-primary" id="epaperShowAllBtn">सभी ताज़ा ख़बरों का ई-पेपर देखें</button>
        </div>
      `;
      const btn = $("epaperShowAllBtn");
      if (btn) {
        btn.addEventListener("click", () => {
          $("epaperDateFilter").value = "";
          renderEpaperSheet();
        });
      }
      return;
    }

    sheet.innerHTML = `
      <div class="epaper-paper-masthead">
        <div class="epaper-paper-meta">
          <span>राष्ट्रीय हिंदी समाचार पत्र</span>
          <span>भारत सरकार से पंजीकृत • Reg. No.: UPBIL/2016/71409</span>
          <span>उरई (जालौन) संस्करण • ${esc(displayDate)}</span>
        </div>
        <div class="epaper-paper-title-row">
          <img src="assets/train-logo.jpg" alt="रेलवॉच" class="epaper-logo-thumb" onerror="this.style.display='none'" />
          <div>
            <div class="epaper-paper-brand">रेलवॉच</div>
            <div class="epaper-paper-sub">RAIL WATCH E-PAPER • प्रधान संपादक : अनिल शर्मा • समाचार संपादक : बृज मोहन निरंजन</div>
          </div>
        </div>
      </div>

      <div class="epaper-columns">
        ${list
          .map(
            (a, idx) => `
          <article class="epaper-clip ${idx === 0 ? "epaper-lead" : ""}">
            <div class="epaper-clip-head">
              <span class="cat-badge">${esc(a.category)}</span>
              <button type="button" class="epaper-cut-btn" data-cut-id="${esc(a.id)}">✂️ कटिंग बनाएँ</button>
            </div>
            <h3 class="epaper-clip-title">${esc(a.title)}</h3>
            <div class="epaper-clip-meta">📅 ${esc(window.RailWatch.formatDisplayDate(a.date))} • ✍️ ${esc(a.author || "रेलवॉच")}</div>
            ${a.summary ? `<p class="epaper-clip-summary epaper-yellow-strap">${esc(a.summary)}</p>` : ""}
            ${window.RailWatch.photoStripMarkup ? window.RailWatch.photoStripMarkup(a) : a.image ? `<img src="${esc(a.image)}" alt="${esc(a.title)}" class="epaper-clip-img" />` : ""}
            <p class="epaper-clip-body" style="white-space:pre-wrap;">${esc(a.content || "")}</p>
          </article>
        `
          )
          .join("")}
      </div>
    `;

    sheet.querySelectorAll("[data-cut-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const art = window.RailWatch.state.articles.find((x) => x.id === btn.dataset.cutId);
        generateArticleCutting(art);
      });
    });

    sheet.style.transform = `scale(${zoomLevel})`;
    sheet.style.transformOrigin = "top center";
  }

  function openEpaperModal(tab = "epaperSheetTab") {
    $("epaperModal").hidden = false;
    switchEpaperTab(tab);
    renderEpaperSheet();
  }

  function closeEpaperModal() {
    $("epaperModal").hidden = true;
  }

  function switchEpaperTab(tabId) {
    document.querySelectorAll("[data-epaper-tab]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.epaperTab === tabId);
    });
    $("epaperSheetTab").hidden = tabId !== "epaperSheetTab";
    $("epaperClipperTab").hidden = tabId !== "epaperClipperTab";
  }

  // ============ CUSTOM NEWSPAPER PAGE PHOTO CLIPPER ============
  function redrawClipperCanvas() {
    const canvas = $("clipperCanvas");
    if (!canvas || !pageImg) return;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(pageImg, 0, 0, canvas.width, canvas.height);

    if (cropRect && cropRect.w > 10 && cropRect.h > 10) {
      ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(
        pageImg,
        cropRect.x,
        cropRect.y,
        cropRect.w,
        cropRect.h,
        cropRect.x,
        cropRect.y,
        cropRect.w,
        cropRect.h
      );
      ctx.strokeStyle = "#ffdd1a";
      ctx.lineWidth = 3;
      ctx.strokeRect(cropRect.x, cropRect.y, cropRect.w, cropRect.h);
    }
  }

  function getCanvasPos(canvas, clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (clientX - rect.left) * (canvas.width / rect.width),
      y: (clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  async function buildCustomCropCutting() {
    if (!pageImg || !cropRect || cropRect.w < 20 || cropRect.h < 20) {
      window.RailWatch.showToast("कृपया फोटो पर उंगली/माउस से एक हिस्सा चुनें।");
      return;
    }

    const outW = 900;
    const pad = 20;
    const cropScale = (outW - pad * 2) / cropRect.w;
    const drawnH = Math.round(cropRect.h * cropScale);
    const headerH = 188;
    const footerH = 58;
    const totalH = headerH + pad + drawnH + pad + footerH;

    const SCALE = 2; // 2x Retina HD (1800px wide) for crisp clipped cuttings on WhatsApp
    const canvas = document.createElement("canvas");
    canvas.width = outW * SCALE;
    canvas.height = totalH * SCALE;
    const ctx = canvas.getContext("2d");
    ctx.scale(SCALE, SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, outW, totalH);

    const logoImg = await loadImageSafe("assets/train-logo.jpg");
    const dateLabel = window.RailWatch.formatDisplayDate(
      $("epaperDateFilter").value || new Date().toISOString().slice(0, 10)
    );
    drawCuttingMasthead(ctx, outW, dateLabel, logoImg);

    ctx.drawImage(
      pageImg,
      cropRect.x,
      cropRect.y,
      cropRect.w,
      cropRect.h,
      pad,
      headerH + pad,
      outW - pad * 2,
      drawnH
    );

    drawCuttingFooter(ctx, outW, totalH - footerH);

    currentCuttingDataUrl = canvas.toDataURL("image/png");
    currentCuttingTitle = `rail-watch-clip-${new Date().toISOString().slice(0, 10)}.png`;
    openCuttingPreview("अख़बार कटिंग (Rail Watch)");
  }

  window.RailWatchEpaper = {
    openEpaperModal,
    generateArticleCutting,
  };

  document.addEventListener("DOMContentLoaded", () => {
    ["openEpaperNavBtn", "openEpaperDrawerBtn", "openEpaperTopBtn", "sidebarEpaperBtn"].forEach(
      (id) => {
        const el = $(id);
        if (el) {
          el.addEventListener("click", (e) => {
            e.preventDefault();
            openEpaperModal("epaperSheetTab");
          });
        }
      }
    );

    $("epaperCloseBtn").addEventListener("click", closeEpaperModal);
    $("epaperModal").addEventListener("click", (e) => {
      if (e.target === $("epaperModal")) closeEpaperModal();
    });

    document.querySelectorAll("[data-epaper-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchEpaperTab(btn.dataset.epaperTab));
    });

    $("epaperDateFilter").addEventListener("change", renderEpaperSheet);
    $("epaperAllDatesBtn").addEventListener("click", () => {
      $("epaperDateFilter").value = "";
      renderEpaperSheet();
    });

    $("epaperZoomInBtn").addEventListener("click", () => {
      zoomLevel = Math.min(1.5, Number((zoomLevel + 0.1).toFixed(1)));
      $("epaperZoomLabel").textContent = `${Math.round(zoomLevel * 100)}%`;
      renderEpaperSheet();
    });
    $("epaperZoomOutBtn").addEventListener("click", () => {
      zoomLevel = Math.max(0.6, Number((zoomLevel - 0.1).toFixed(1)));
      $("epaperZoomLabel").textContent = `${Math.round(zoomLevel * 100)}%`;
      renderEpaperSheet();
    });

    // Cutting preview modal actions
    $("cuttingCloseBtn").addEventListener("click", () => {
      $("cuttingModal").hidden = true;
    });
    $("cuttingModal").addEventListener("click", (e) => {
      if (e.target === $("cuttingModal")) $("cuttingModal").hidden = true;
    });
    $("downloadCuttingBtn").addEventListener("click", downloadCutting);
    $("shareCuttingBtn").addEventListener("click", shareCutting);

    // Custom clipper upload & drag selection
    const clipperCanvas = $("clipperCanvas");
    $("clipperFileInput").addEventListener("change", (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          const maxW = 1600; // Keep uploaded printed newspaper page sharp for HD cutting crops
          const scale = img.width > maxW ? maxW / img.width : 1;
          clipperCanvas.width = Math.round(img.width * scale);
          clipperCanvas.height = Math.round(img.height * scale);
          pageImg = img;
          cropRect = null;
          $("clipperCanvasWrap").hidden = false;
          $("makeCustomClipBtn").disabled = false;
          redrawClipperCanvas();
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    });

    const startDrag = (clientX, clientY) => {
      if (!pageImg) return;
      isDragging = true;
      dragStart = getCanvasPos(clipperCanvas, clientX, clientY);
      cropRect = { x: dragStart.x, y: dragStart.y, w: 0, h: 0 };
    };
    const moveDrag = (clientX, clientY) => {
      if (!isDragging || !pageImg) return;
      const pos = getCanvasPos(clipperCanvas, clientX, clientY);
      cropRect = {
        x: Math.min(dragStart.x, pos.x),
        y: Math.min(dragStart.y, pos.y),
        w: Math.abs(pos.x - dragStart.x),
        h: Math.abs(pos.y - dragStart.y),
      };
      redrawClipperCanvas();
    };
    const endDrag = () => {
      isDragging = false;
    };

    clipperCanvas.addEventListener("mousedown", (e) => startDrag(e.clientX, e.clientY));
    window.addEventListener("mousemove", (e) => moveDrag(e.clientX, e.clientY));
    window.addEventListener("mouseup", endDrag);

    clipperCanvas.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches[0]) {
          e.preventDefault();
          startDrag(e.touches[0].clientX, e.touches[0].clientY);
        }
      },
      { passive: false }
    );
    clipperCanvas.addEventListener(
      "touchmove",
      (e) => {
        if (e.touches[0] && isDragging) {
          e.preventDefault();
          moveDrag(e.touches[0].clientX, e.touches[0].clientY);
        }
      },
      { passive: false }
    );
    clipperCanvas.addEventListener("touchend", endDrag);

    $("makeCustomClipBtn").addEventListener("click", buildCustomCropCutting);
    $("resetClipSelectionBtn").addEventListener("click", () => {
      cropRect = null;
      redrawClipperCanvas();
    });
  });
})();
