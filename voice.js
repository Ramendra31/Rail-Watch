// Rail Watch (रेलवॉच) - 1-Tap Hindi Voice News Reader (Text-to-Speech)
(() => {
  let isSpeaking = false;
  let isPaused = false;
  let chunkQueue = [];
  let chunkIndex = 0;
  let playbackRate = 0.95;

  function $(id) {
    return document.getElementById(id);
  }

  function hasSpeech() {
    return "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  }

  function pickHindiVoice() {
    const voices = window.speechSynthesis.getVoices() || [];
    return (
      voices.find((v) => v.lang && v.lang.toLowerCase() === "hi-in") ||
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith("hi")) ||
      voices.find((v) => /hindi/i.test(v.name || "")) ||
      null
    );
  }

  // Split text into clean chunks so Android Chrome never stops mid-article
  function splitIntoChunks(text) {
    const clean = String(text || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!clean) return [];
    const parts = clean.split(/(?<=[।.!?])\s+/);
    const chunks = [];
    let current = "";
    for (const p of parts) {
      if ((current + " " + p).length > 180 && current) {
        chunks.push(current.trim());
        current = p;
      } else {
        current = current ? `${current} ${p}` : p;
      }
    }
    if (current.trim()) chunks.push(current.trim());
    return chunks;
  }

  function updateVoiceUI() {
    const playBtn = $("voicePlayBtn");
    const stopBtn = $("voiceStopBtn");
    const shareVoiceBtn = $("articleVoiceBtn");
    const statusEl = $("voiceStatusText");

    if (playBtn) {
      if (!isSpeaking) {
        playBtn.textContent = "🔊 ख़बर सुनें";
        playBtn.classList.remove("is-playing");
      } else if (isPaused) {
        playBtn.textContent = "▶️ आगे सुनें";
        playBtn.classList.remove("is-playing");
      } else {
        playBtn.textContent = "⏸️ रोकें";
        playBtn.classList.add("is-playing");
      }
    }
    if (shareVoiceBtn) {
      shareVoiceBtn.textContent = isSpeaking && !isPaused ? "⏸️ आवाज़ रोकें" : "🔊 ख़बर सुनें";
      shareVoiceBtn.classList.toggle("is-playing", isSpeaking && !isPaused);
    }
    if (stopBtn) stopBtn.hidden = !isSpeaking;
    if (statusEl) {
      if (!isSpeaking) {
        statusEl.textContent = "";
      } else if (isPaused) {
        statusEl.textContent = "रुका हुआ है";
      } else {
        statusEl.textContent = `बोल रहा है... (${chunkIndex + 1}/${chunkQueue.length})`;
      }
    }
  }

  function stopVoice() {
    if (!hasSpeech()) return;
    isSpeaking = false;
    isPaused = false;
    chunkQueue = [];
    chunkIndex = 0;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
    updateVoiceUI();
  }

  function speakNextChunk() {
    if (!isSpeaking || isPaused) return;
    if (chunkIndex >= chunkQueue.length) {
      stopVoice();
      if (window.RailWatch) {
        window.RailWatch.showToast("पूरी ख़बर सुना दी गई!");
      }
      return;
    }

    const utter = new SpeechSynthesisUtterance(chunkQueue[chunkIndex]);
    utter.lang = "hi-IN";
    utter.rate = playbackRate;
    utter.pitch = 1;
    const hindiVoice = pickHindiVoice();
    if (hindiVoice) utter.voice = hindiVoice;

    utter.onend = () => {
      if (!isSpeaking || isPaused) return;
      chunkIndex += 1;
      speakNextChunk();
    };
    utter.onerror = () => {
      if (!isSpeaking) return;
      chunkIndex += 1;
      if (chunkIndex < chunkQueue.length) {
        speakNextChunk();
      } else {
        stopVoice();
      }
    };

    updateVoiceUI();
    window.speechSynthesis.speak(utter);
  }

  function toggleVoice() {
    if (!hasSpeech()) {
      if (window.RailWatch) {
        window.RailWatch.showToast("आपका ब्राउज़र वॉइस सुविधा सपोर्ट नहीं करता।");
      }
      return;
    }

    if (isSpeaking && !isPaused) {
      isPaused = true;
      window.speechSynthesis.pause();
      updateVoiceUI();
      return;
    }
    if (isSpeaking && isPaused) {
      isPaused = false;
      window.speechSynthesis.resume();
      updateVoiceUI();
      return;
    }

    const state = window.RailWatch && window.RailWatch.state;
    const article = state && state.articles.find((a) => a.id === state.activeArticleId);
    if (!article) return;

    stopVoice();
    const fullText = [
      `रेलवॉच समाचार।`,
      article.title || "",
      article.summary || "",
      article.content || "",
    ]
      .filter(Boolean)
      .join("। ");

    chunkQueue = splitIntoChunks(fullText);
    if (chunkQueue.length === 0) return;

    chunkIndex = 0;
    isSpeaking = true;
    isPaused = false;
    speakNextChunk();
  }

  function startFromBeginning() {
    if (!hasSpeech()) return;
    if (isSpeaking && isPaused) {
      isPaused = false;
      window.speechSynthesis.resume();
      updateVoiceUI();
      return;
    }
    if (!isSpeaking) {
      toggleVoice();
    }
  }

  function pauseIfSpeaking() {
    if (!hasSpeech()) return;
    if (isSpeaking && !isPaused) {
      isPaused = true;
      try {
        window.speechSynthesis.pause();
      } catch {
        // ignore
      }
      updateVoiceUI();
    }
  }

  window.RailWatchVoice = {
    start: startFromBeginning,
    pause: pauseIfSpeaking,
    stop: stopVoice,
    toggle: toggleVoice,
    isSpeaking: () => isSpeaking && !isPaused,
  };

  document.addEventListener("DOMContentLoaded", () => {
    if (hasSpeech()) {
      // Pre-load voices on Chrome/Edge
      window.speechSynthesis.getVoices();
      window.speechSynthesis.onvoiceschanged = () => {
        window.speechSynthesis.getVoices();
      };
    }

    const playBtn = $("voicePlayBtn");
    const shareVoiceBtn = $("articleVoiceBtn");
    const stopBtn = $("voiceStopBtn");
    const speedSelect = $("voiceSpeedSelect");
    const backBtn = $("backToFeedBtn");

    if (playBtn) playBtn.addEventListener("click", toggleVoice);
    if (shareVoiceBtn) shareVoiceBtn.addEventListener("click", toggleVoice);
    if (stopBtn) stopBtn.addEventListener("click", stopVoice);
    if (backBtn) backBtn.addEventListener("click", stopVoice);

    if (speedSelect) {
      speedSelect.addEventListener("change", () => {
        playbackRate = Number(speedSelect.value) || 0.95;
        if (isSpeaking && !isPaused) {
          window.speechSynthesis.cancel();
          speakNextChunk();
        }
      });
    }

    // Stop speaking if user navigates away or closes page
    window.addEventListener("hashchange", stopVoice);
    window.addEventListener("beforeunload", stopVoice);
  });
})();
