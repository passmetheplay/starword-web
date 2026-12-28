/* StarWord (star.mateby.com) — Ukiyo-e Open-Book Folio client (zero deps) */
(function () {
  "use strict";

  const STORAGE_KEY = "starword_progress_v1";
  const THEME_KEY = "starword_theme_v1";
  const QUIZ_MODE_KEY = "starword_quiz_mode_v1";
  const AUDIO_VER = "20261226-neural1";
  const DAY_MS = 86400000;

  function audioUrl(rel) {
    return rel ? "./" + rel + "?v=" + AUDIO_VER : "";
  }

  let pack = null;
  let state = loadState();
  let currentWordId = null;
  let currentView = "study";
  let selectedConstellationId = null;
  let atlasFilter = "all";
  let quizMode = localStorage.getItem(QUIZ_MODE_KEY) === "1";
  let revealed = false;
  let spellMode = false;
  let lastSnapshot = null;
  let toastTimer = null;
  let currentAudio = null;

  const ICO_AUDIO = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 4.8L5.6 8H3v4h2.6l3.9 3.2V4.8z"></path><path d="M13.2 7.2a4 4 0 0 1 0 5.6M15.6 4.8a7.4 7.4 0 0 1 0 10.4"></path></svg>';
  const ICO_QUOTE = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h12M4 10h9M4 14h6"></path></svg>';
  const ICO_EYE = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.2 10s3-5.2 7.8-5.2S17.8 10 17.8 10s-3 5.2-7.8 5.2S2.2 10 2.2 10z"></path><circle cx="10" cy="10" r="2.2"></circle></svg>';
  const ICO_EYE_OFF = '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l14 14"></path><path d="M8.5 5.1A8.3 8.3 0 0 1 10 4.8c4.8 0 7.8 5.2 7.8 5.2a13.2 13.2 0 0 1-2.5 3"></path><path d="M12.6 14.7A7.9 7.9 0 0 1 10 15.2C5.2 15.2 2.2 10 2.2 10a13.4 13.4 0 0 1 3.1-3.6"></path></svg>';
  const ICO_STAR = '<svg class="star-ornament" viewBox="0 0 36 36" fill="currentColor" aria-hidden="true"><path d="M18 2l3.1 10.9L32 16l-10.9 3.1L18 30l-3.1-10.9L4 16l10.9-3.1L18 2z"></path></svg>';

  function shouldShowDetails() {
    if (spellMode) return revealed;
    if (quizMode) return revealed;
    return true;
  }

  function toggleQuizMode() {
    quizMode = !quizMode;
    localStorage.setItem(QUIZ_MODE_KEY, quizMode ? "1" : "0");
    revealed = false;
    renderStudy();
    showToast(quizMode ? "已开启自测遮罩（先想词义再展开）" : "已切回直显模式（打开即看中文释义）");
  }

  function defaultState() {
    return {
      records: {},
      streakDays: 0,
      lastStudyDate: null,
      examDate: "",
      knownTotal: 0,
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      return Object.assign(defaultState(), JSON.parse(raw));
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function bumpStreak() {
    const t = todayStr();
    if (state.lastStudyDate === t) return;
    if (state.lastStudyDate) {
      const prev = new Date(state.lastStudyDate + "T00:00:00");
      const cur = new Date(t + "T00:00:00");
      const diff = Math.round((cur - prev) / DAY_MS);
      state.streakDays = diff === 1 ? state.streakDays + 1 : 1;
    } else {
      state.streakDays = 1;
    }
    state.lastStudyDate = t;
  }

  function getRec(id) {
    return state.records[id] || { status: "unseen", reps: 0, stability: 0, dueAt: 0 };
  }

  function playAudio(src) {
    window.StarWordMesmTTS?.stop();
    if (!src) return;
    try {
      if (currentAudio) currentAudio.pause();
      currentAudio = new Audio(src);
      currentAudio.play().catch(() => {});
    } catch {}
  }

  function playUsWord(w) {
    if (!w) return;
    if (currentAudio) {
      try { currentAudio.pause(); } catch {}
      currentAudio = null;
    }
    const fallback = audioUrl(w.audioUs);
    if (window.StarWordMesmTTS) {
      window.StarWordMesmTTS.speakWord(w.word, fallback, (a) => { currentAudio = a; });
    } else {
      playAudio(fallback);
    }
  }

  function showToast(msg, allowUndo = false) {
    const el = document.getElementById("toast");
    const txt = document.getElementById("toastText");
    const undoBtn = document.getElementById("undoBtn");
    txt.textContent = msg;
    undoBtn.style.display = allowUndo ? "inline-flex" : "none";
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove("show");
      lastSnapshot = null;
    }, allowUndo ? 3600 : 2200);
  }

  function nextDueWordId() {
    const now = Date.now();
    const words = pack.words;
    const dueLearning = words.filter((w) => {
      const r = getRec(w.id);
      return r.status === "learning" && r.dueAt <= now;
    });
    if (dueLearning.length) return dueLearning[0].id;
    const unseen = words.filter((w) => getRec(w.id).status === "unseen");
    if (unseen.length) return unseen[0].id;
    const learning = words.filter((w) => getRec(w.id).status === "learning");
    if (learning.length) return learning[0].id;
    return words[0].id;
  }

  function rateWord(id, grade) {
    lastSnapshot = { id, prev: JSON.parse(JSON.stringify(state)) };
    const r = Object.assign({}, getRec(id));
    const now = Date.now();
    bumpStreak();

    if (grade === "again") {
      r.status = "learning";
      r.reps = 0;
      r.stability = 0.25;
      r.dueAt = now + 5 * 60 * 1000;
      showToast("已安排 5 分钟后重见", true);
    } else if (grade === "hard") {
      r.status = "learning";
      r.reps = Math.max(1, r.reps + 1);
      r.stability = Math.max(0.5, r.stability * 1.4 || 0.8);
      r.dueAt = now + r.stability * DAY_MS;
      showToast(`已安排约 ${r.stability.toFixed(1)} 天后复习`, true);
    } else if (grade === "good") {
      r.reps += 1;
      r.stability = r.reps >= 2 ? Math.max(3, r.stability * 2.3) : 1.5;
      r.status = r.reps >= 1 ? "mastered" : "learning";
      r.dueAt = now + r.stability * DAY_MS;
      showToast(`已点亮「${id}」星芒`, true);
    } else if (grade === "master_now") {
      r.status = "mastered";
      r.reps = Math.max(3, r.reps + 1);
      r.stability = 30;
      r.dueAt = now + 30 * DAY_MS;
      showToast(`已一键标熟并点亮「${id}」`, true);
    }

    state.records[id] = r;
    saveState();
    revealed = false;
    currentWordId = nextDueWordId();
    renderAll();
  }

  function countStats() {
    const words = pack.words;
    const now = Date.now();
    let mastered = 0;
    let learning = 0;
    let due = 0;
    for (const w of words) {
      const r = getRec(w.id);
      if (r.status === "mastered") mastered += 1;
      else if (r.status === "learning") learning += 1;
      if (r.status === "unseen" || (r.status === "learning" && r.dueAt <= now)) due += 1;
    }
    return { mastered, learning, due, total: words.length };
  }

  function renderStats() {
    const { mastered, learning, due, total } = countStats();
    const headerPill = document.getElementById("headerProgress");
    if (headerPill) headerPill.textContent = `✦ ${mastered} / ${total}`;
    const elM = document.getElementById("statMastered");
    if (elM) elM.textContent = `${mastered} / ${total}`;
    const elL = document.getElementById("statLearning");
    if (elL) elL.textContent = String(learning);
    const elD = document.getElementById("statDue");
    if (elD) elD.textContent = String(due);
    const elS = document.getElementById("statStreak");
    if (elS) elS.textContent = `${state.streakDays} 天`;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
  }

  function renderV2Extras(w) {
    const extraSenses = Array.isArray(w.senses) && w.senses.length > 1 ? w.senses.slice(1) : [];
    const extraSensesHtml = extraSenses.length
      ? `<div class="extra-senses" aria-label="其他义项">${extraSenses.map((s, i) => `
          <div class="sense-item">
            <span class="sense-num">${i + 2}</span>
            <span class="sense-pos">${escapeHtml(s.pos)}</span>
            <span class="sense-zh">${escapeHtml(s.zh)}</span>
          </div>`).join("")}</div>`
      : "";

    const dailyEx = Array.isArray(w.examples) ? w.examples.find((ex) => ex && ex.kind === "daily") : null;
    const ieltsExHtml = `
      <blockquote class="example-box">
        <span>${dailyEx ? '<span class="ex-tag ex-tag-ielts">雅思</span>' : ""}${escapeHtml(w.exampleEn)}</span>
        <span class="zh">${escapeHtml(w.exampleZh)}</span>
      </blockquote>`;
    const dailyExHtml = dailyEx
      ? `<blockquote class="example-box example-daily">
          <span><span class="ex-tag ex-tag-daily">日常</span>${escapeHtml(dailyEx.en)}</span>
          <span class="zh">${escapeHtml(dailyEx.zh)}</span>
        </blockquote>`
      : "";

    const sceneHtml = w.sceneZh
      ? `<span class="scene-note">画面：${escapeHtml(w.sceneZh)}</span>`
      : "";

    const collocs = Array.isArray(w.collocations) ? w.collocations : [];
    const forms = Array.isArray(w.wordForms) ? w.wordForms : [];
    const confs = Array.isArray(w.confusables) ? w.confusables : [];
    const parts = [];
    if (collocs.length) parts.push("搭配");
    if (forms.length) parts.push("词形");
    if (confs.length) parts.push("辨析");

    const moreHtml = parts.length
      ? `<details class="word-more">
          <summary><span>更多：${parts.join(" · ")}</span><svg class="more-chevron" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 7.5l5 5 5-5"></path></svg></summary>
          <div class="word-more-body">
            ${collocs.length ? `<div class="more-group"><div class="more-title">常用搭配</div>${collocs.map((c) => `<div class="more-row"><strong>${escapeHtml(c.en)}</strong><span>${escapeHtml(c.zh)}</span></div>`).join("")}</div>` : ""}
            ${forms.length ? `<div class="more-group"><div class="more-title">词形变化</div>${forms.map((f) => `<div class="more-row"><strong>${escapeHtml(f.word)} <em>${escapeHtml(f.pos)}</em></strong><span>${escapeHtml(f.zh)}</span></div>`).join("")}</div>` : ""}
            ${confs.length ? `<div class="more-group"><div class="more-title">易混辨析</div>${confs.map((c) => `<div class="more-confusable"><strong>${escapeHtml(c.word)}</strong><span>${escapeHtml(c.noteZh)}</span></div>`).join("")}</div>` : ""}
          </div>
        </details>`
      : "";

    return `
      ${extraSensesHtml}
      ${ieltsExHtml}
      ${dailyExHtml}
      <div class="mnemonic-box">
        <span class="mnemonic-tag">助记</span>
        <div class="mnemonic-body">
          <span>${escapeHtml(w.mnemonicZh)}</span>
          ${sceneHtml}
        </div>
      </div>
      ${moreHtml}
    `;
  }

  function stepWord(delta) {
    const idx = pack.words.findIndex((x) => x.id === currentWordId);
    const nextIdx = (idx + delta + pack.words.length) % pack.words.length;
    currentWordId = pack.words[nextIdx].id;
    revealed = false;
    renderStudy();
  }

  function renderStudy() {
    const host = document.getElementById("studyContent");
    const w = pack.words.find((x) => x.id === currentWordId) || pack.words[0];
    const r = getRec(w.id);
    const { mastered, total } = countStats();
    const pct = total > 0 ? Math.round((mastered / total) * 100) : 0;
    const statusText = r.status === "mastered" ? "已掌握" : (r.status === "learning" ? "学习中" : "未学");
    const statusTagCls = r.status === "mastered" ? "tag-status-mastered" : (r.status === "learning" ? "tag-status-learning" : "tag-status-unseen");
    const statusPillCls = r.status === "mastered" ? "pill-gold" : (r.status === "learning" ? "pill-vermilion" : "pill-dark");
    const showDetails = shouldShowDetails();

    host.innerHTML = `
      <article class="folio-card">
        <div class="folio-art" id="folioArt" title="点击画片朗读英音" aria-label="点击画片朗读英音">
          <img src="./${escapeHtml(w.imageWebp)}" alt="${escapeHtml(w.word)} 浮世绘插画">
          <div class="art-overlay" aria-hidden="true">
            <div class="art-scrim"></div>
            <div class="art-top">
              <span class="pill pill-dark">${escapeHtml(w.band)} · ${escapeHtml(w.constellationNameZh)}</span>
              <span class="pill ${statusPillCls}">${statusText}</span>
            </div>
            <div class="art-bottom">
              <div class="art-word-row">
                <span class="art-word">${spellMode && !revealed ? "••••••" : escapeHtml(w.word)}</span>
                <span class="art-pos">${escapeHtml(w.pos)}</span>
              </div>
              <div class="art-ipa">UK ${escapeHtml(w.ipaUk)} · US ${escapeHtml(w.ipaUs)}</div>
            </div>
          </div>
        </div>

        <div class="folio-body">
          <div class="folio-head-cluster">
            <div class="folio-top-bar">
              <div class="folio-tags">
                <span class="tag-band"><span class="band-prefix">${escapeHtml(w.band)} · </span>${escapeHtml(w.constellationNameZh)}</span>
                <span class="tag-status ${statusTagCls}">${statusText}</span>
              </div>
              <div class="mode-group">
                <button class="btn btn-sm btn-outline btn-toggle ${quizMode ? "active" : ""}" id="toggleQuizBtn" type="button" aria-pressed="${quizMode}">${quizMode ? ICO_EYE_OFF + "遮罩中" : ICO_EYE + '<span class="quiz-prefix">自测</span>遮罩'}</button>
                <button class="btn btn-sm btn-outline btn-toggle ${spellMode ? "active" : ""}" id="toggleSpellBtn" type="button" aria-pressed="${spellMode}">${spellMode ? "退出拼写" : "拼写"}</button>
                <button class="btn btn-sm btn-gold" id="masterNowBtn" type="button">标熟</button>
              </div>
            </div>

            <div class="word-header">
              <div class="word-title-row">
                <h1 class="folio-word">${spellMode && !revealed ? "••••••" : escapeHtml(w.word)}</h1>
                <span class="folio-pos">${escapeHtml(w.pos)}</span>
              </div>
              <div class="audio-row">
                <button class="audio-pill" id="playUkBtn" type="button" aria-label="播放英音">${ICO_AUDIO}<span class="audio-lang">英<span class="mobile-only-inline">音</span></span><span class="audio-ipa">${escapeHtml(w.ipaUk)}</span></button>
                <button class="audio-pill" id="playUsBtn" type="button" aria-label="播放美音">${ICO_AUDIO}<span class="audio-lang">美<span class="mobile-only-inline">音</span></span><span class="audio-ipa">${escapeHtml(w.ipaUs)}</span></button>
                <button class="audio-pill audio-pill-ex" id="playExBtn" type="button" aria-label="播放例句">${ICO_QUOTE}<span>例句</span></button>
              </div>
            </div>
          </div>

          <div class="folio-center ${showDetails ? "is-revealed" : ""}">
            ${spellMode && !revealed ? `
              <div class="spell-box">
                <input class="spell-input" id="spellInput" type="text" placeholder="听发音或看画面，输入英文拼写…" autocomplete="off">
                <button class="btn btn-sm btn-primary" id="checkSpellBtn" type="button">校验</button>
                <div class="spell-feedback" id="spellFeedback"></div>
              </div>
              <button class="btn btn-outline btn-sm spell-reveal-btn" id="revealBtn" type="button">直接查看释义</button>
            ` : (!showDetails ? `
              <div class="contemplate-box">
                ${ICO_STAR}
                <h2 class="contemplate-title">自测回忆中 · 观画想词义</h2>
                <p class="contemplate-desc">先凭北斋木刻画面回忆释义与用法，再翻开查看答案。</p>
                <button class="btn btn-primary reveal-cta" id="revealBtn" type="button">展开释义、例句与助记</button>
              </div>
            ` : `
              <div class="reveal-block">
                <h2 class="meaning-zh">${escapeHtml(w.meaningZh)}</h2>
                <p class="meaning-en">${escapeHtml(w.meaningEn)}</p>
                ${renderV2Extras(w)}
              </div>
            `)}
          </div>

          <div class="folio-footer">
            <div class="rate-row">
              <button class="rate-btn rate-again" data-grade="again" type="button">不认识<small>5 分钟后</small></button>
              <button class="rate-btn rate-hard" data-grade="hard" type="button">模糊<small>短期巩固</small></button>
              <button class="rate-btn rate-good" data-grade="good" type="button">认识<small>点亮星芒</small></button>
            </div>
            <div class="folio-meta">
              <span>第 ${pack.words.indexOf(w) + 1} / ${pack.words.length} 词</span>
              <div class="folio-progress-track" aria-label="掌握进度 ${pct}%">
                <div class="folio-progress-fill" id="cardProgressBar" style="width:${pct}%"></div>
              </div>
              <div class="nav-arrows">
                <button class="btn btn-sm btn-outline" id="prevWordBtn" type="button" aria-label="上一张">←</button>
                <button class="btn btn-sm btn-outline" id="nextWordBtn" type="button">下一张 →</button>
              </div>
            </div>
            <div class="kbd-inline" aria-hidden="true">${showDetails ? "1/2/3 评分 · A 英音 · S 美音 · H 自测遮罩 · → 下张" : "Space 展开 · 1/2/3 评分 · A 英音 · H 关闭遮罩 · → 下张"}</div>
          </div>
        </div>
      </article>
    `;

    document.getElementById("folioArt").onclick = () => playAudio(audioUrl(w.audioUk));
    document.getElementById("playUkBtn").onclick = () => playAudio(audioUrl(w.audioUk));
    document.getElementById("playUsBtn").onclick = () => playUsWord(w);
    document.getElementById("playExBtn").onclick = () => playAudio(audioUrl(w.exampleAudioUs));
    document.getElementById("toggleQuizBtn").onclick = toggleQuizMode;
    document.getElementById("toggleSpellBtn").onclick = () => {
      spellMode = !spellMode;
      revealed = false;
      renderStudy();
    };
    document.getElementById("masterNowBtn").onclick = () => rateWord(w.id, "master_now");

    const revBtn = document.getElementById("revealBtn");
    if (revBtn) revBtn.onclick = () => { revealed = true; renderStudy(); };

    const checkBtn = document.getElementById("checkSpellBtn");
    if (checkBtn) {
      const checkSpell = () => {
        const val = document.getElementById("spellInput").value.trim().toLowerCase();
        const fb = document.getElementById("spellFeedback");
        if (val === w.word.toLowerCase()) {
          revealed = true;
          renderStudy();
          showToast("拼写完全正确");
        } else {
          fb.style.color = "var(--vermilion)";
          fb.textContent = `还差一点（提示：${w.word[0]}…${w.word[w.word.length - 1]}，共 ${w.word.length} 个字母）`;
        }
      };
      checkBtn.onclick = checkSpell;
      document.getElementById("spellInput").onkeydown = (e) => {
        if (e.key === "Enter") checkSpell();
      };
    }

    host.querySelectorAll("[data-grade]").forEach((btn) => {
      btn.onclick = () => rateWord(w.id, btn.dataset.grade);
    });
    document.getElementById("prevWordBtn").onclick = () => stepWord(-1);
    document.getElementById("nextWordBtn").onclick = () => stepWord(1);
  }

  function clampNorm(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function balancedRowCounts(total, isLandscape) {
    const maxCols = isLandscape ? (total <= 6 ? 3 : 5) : (total <= 4 ? 2 : 4);
    const rows = Math.max(1, Math.ceil(total / maxCols));
    const base = Math.floor(total / rows);
    const extra = total % rows;
    const counts = Array(rows).fill(base);
    if (extra > 0) {
      const start = Math.floor((rows - extra) / 2);
      for (let i = 0; i < extra; i++) counts[start + i] += 1;
    }
    return counts;
  }

  const ARC_TEMPLATE_10 = [
    [0.14, 0.30], [0.34, 0.18], [0.56, 0.24], [0.78, 0.19], [0.86, 0.44],
    [0.68, 0.54], [0.44, 0.48], [0.20, 0.60], [0.36, 0.80], [0.72, 0.78],
  ];

  function computeDetailPoints(cWords, isLandscape) {
    const pts = {};
    const count = cWords.length;
    if (!count) return pts;
    if (count === 1) {
      pts[cWords[0].id] = [0.5, 0.5];
      return pts;
    }
    if (count <= ARC_TEMPLATE_10.length) {
      let arr;
      if (count === 2) arr = [[0.30, 0.44], [0.70, 0.56]];
      else if (count === 3) arr = [[0.22, 0.62], [0.50, 0.32], [0.78, 0.60]];
      else arr = ARC_TEMPLATE_10.slice(0, count);
      cWords.forEach((w, i) => { pts[w.id] = arr[i]; });
      return pts;
    }
    const cols = isLandscape ? 6 : 5;
    const rows = Math.ceil(count / cols);
    const minX = 0.10, maxX = 0.90, minY = 0.14, maxY = 0.86;
    const waveAmp = isLandscape ? 0.016 : 0.012;
    cWords.forEach((w, idx) => {
      const row = Math.floor(idx / cols);
      const rawCol = idx % cols;
      const col = row % 2 === 0 ? rawCol : cols - 1 - rawCol;
      const x = cols === 1 ? 0.5 : minX + (maxX - minX) * col / (cols - 1);
      const baseY = rows === 1 ? 0.5 : minY + (maxY - minY) * row / (rows - 1);
      const waveY = Math.sin(col * 1.1 + row * 0.9) * waveAmp;
      pts[w.id] = [clampNorm(x, 0.09, 0.91), clampNorm(baseY + waveY, 0.11, 0.88)];
    });
    return pts;
  }

  function computeOverviewNodes(constellations, words, isLandscape) {
    if (!constellations.length) return [];
    const countsPerRow = balancedRowCounts(constellations.length, isLandscape);
    const rowCount = countsPerRow.length;
    const minY = rowCount <= 2 ? 0.28 : 0.15;
    const maxY = rowCount <= 2 ? 0.72 : 0.85;
    const nodes = [];
    let cursor = 0;

    countsPerRow.forEach((cols, rowIdx) => {
      const baseY = rowCount === 1 ? 0.5 : minY + (maxY - minY) * rowIdx / (rowCount - 1);
      const rowMinX = cols <= 2 ? 0.28 : 0.13;
      const rowMaxX = cols <= 2 ? 0.72 : 0.87;
      for (let colIdx = 0; colIdx < cols; colIdx++) {
        const c = constellations[cursor];
        const baseX = cols === 1 ? 0.5 : rowMinX + (rowMaxX - rowMinX) * colIdx / (cols - 1);
        const waveAmp = constellations.length > 12 ? 0.016 : 0.022;
        const cx = clampNorm(baseX, 0.11, 0.89);
        const cy = clampNorm(baseY + Math.sin(cursor * 1.7) * waveAmp, 0.12, 0.88);
        const cWords = words.filter((w) => w.constellationId === c.id);
        let mastered = 0, learning = 0;
        for (const w of cWords) {
          const st = getRec(w.id).status;
          if (st === "mastered") mastered += 1;
          else if (st === "learning") learning += 1;
        }
        const raw = computeDetailPoints(cWords, true);
        const mini = {};
        for (const [wid, [px, py]] of Object.entries(raw)) {
          mini[wid] = [
            clampNorm((px - 0.5) / 0.42 * 0.82, -0.85, 0.85),
            clampNorm((py - 0.5) / 0.40 * 0.82, -0.85, 0.85),
          ];
        }
        nodes.push({
          constellation: c,
          cx,
          cy,
          cWords,
          wordCount: cWords.length,
          mastered,
          learning,
          progress: cWords.length ? mastered / cWords.length : 0,
          isComplete: cWords.length > 0 && mastered === cWords.length,
          mini,
        });
        cursor += 1;
      }
    });
    return nodes;
  }

  function svgArcPath(cx, cy, r, progress) {
    if (progress <= 0) return "";
    if (progress >= 0.999) {
      return `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r}`;
    }
    const endAngle = -Math.PI / 2 + progress * Math.PI * 2;
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const largeArc = progress > 0.5 ? 1 : 0;
    return `M ${cx} ${cy - r} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }

  function stepConstellation(delta) {
    const all = pack.constellations;
    if (!all.length) return;
    const idx = Math.max(0, all.findIndex((c) => c.id === selectedConstellationId));
    selectedConstellationId = all[(idx + delta + all.length) % all.length].id;
    renderStarMap();
  }

  function renderStarMap() {
    const svg = document.getElementById("starmapSvg");
    const titleEl = document.getElementById("skyTitle");
    const subEl = document.getElementById("skySub");
    const toolbar = document.getElementById("skyToolbar");
    const posterBtn = document.getElementById("openPosterBtn");
    const activeConst = selectedConstellationId
      ? pack.constellations.find((c) => c.id === selectedConstellationId)
      : null;

    if (selectedConstellationId && !activeConst) {
      selectedConstellationId = null;
    }

    const W = 1080;
    const H = 560;
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);

    const parts = [
      `<defs>
        <radialGradient id="ukiyoSky" cx="50%" cy="38%" r="72%">
          <stop offset="0%" stop-color="#1E3A5F"/>
          <stop offset="68%" stop-color="#102037"/>
          <stop offset="100%" stop-color="#091322"/>
        </radialGradient>
        <radialGradient id="goldGlow">
          <stop offset="0%" stop-color="rgba(229,184,91,0.78)"/>
          <stop offset="60%" stop-color="rgba(229,184,91,0.18)"/>
          <stop offset="100%" stop-color="rgba(229,184,91,0)"/>
        </radialGradient>
      </defs>
      <rect width="${W}" height="${H}" rx="12" fill="url(#ukiyoSky)"/>`,
    ];

    for (let i = 0; i < 84; i++) {
      const sx = ((i * 197 + 41) % (W - 24)) + 12;
      const sy = ((i * 113 + 23) % (H - 24)) + 12;
      const r = i % 4 === 0 ? 1.3 : 0.75;
      parts.push(`<circle cx="${sx}" cy="${sy}" r="${r}" fill="#F5EFE0" opacity="${(0.14 + (i % 5) * 0.07).toFixed(2)}"/>`);
    }

    if (!activeConst) {
      if (titleEl) titleEl.textContent = `浮世星图 · ${pack.constellations.length} 星座总览`;
      if (subEl) subEl.textContent = "点选任意星座放大查看单词星芒，每掌握一词永久点亮金箔星芒与朱砂连线。";
      if (toolbar) toolbar.hidden = true;
      if (posterBtn) posterBtn.textContent = "生成 3:4 星空总图";

      const nodes = computeOverviewNodes(pack.constellations, pack.words, true);
      if (nodes.length > 1) {
        const d = nodes
          .map((n, i) => `${i === 0 ? "M" : "L"} ${(n.cx * W).toFixed(1)} ${(n.cy * H).toFixed(1)}`)
          .join(" ");
        parts.push(`<path d="${d}" fill="none" stroke="rgba(182,199,220,0.18)" stroke-width="1.2" stroke-dasharray="4 6"/>`);
      }

      const radius = nodes.length > 12 ? 36 : 48;
      for (const n of nodes) {
        const cx = n.cx * W;
        const cy = n.cy * H;
        const miniScale = radius * 0.64;
        const miniParts = [];

        if (n.mastered > 0) {
          miniParts.push(`<circle cx="${cx}" cy="${cy}" r="${radius * (n.isComplete ? 1.48 : 1.28)}" fill="url(#goldGlow)" opacity="${n.isComplete ? 0.55 : 0.28}"/>`);
        }
        miniParts.push(`<circle class="ring-bg" cx="${cx}" cy="${cy}" r="${radius}" fill="rgba(12,26,46,0.78)"/>`);
        miniParts.push(`<circle class="ring-track" cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="rgba(92,116,148,0.58)" stroke-width="1.8"/>`);
        if (n.progress > 0) {
          miniParts.push(`<path d="${svgArcPath(cx, cy, radius, n.progress)}" fill="none" stroke="${n.isComplete ? "#FBE3A1" : "#E5B85B"}" stroke-width="3.2" stroke-linecap="round"/>`);
        }

        for (const [a, b] of n.constellation.edges) {
          if (!n.mini[a] || !n.mini[b]) continue;
          const [ax, ay] = n.mini[a];
          const [bx, by] = n.mini[b];
          const both = getRec(a).status === "mastered" && getRec(b).status === "mastered";
          miniParts.push(
            `<line x1="${(cx + ax * miniScale).toFixed(1)}" y1="${(cy + ay * miniScale).toFixed(1)}" ` +
            `x2="${(cx + bx * miniScale).toFixed(1)}" y2="${(cy + by * miniScale).toFixed(1)}" ` +
            `stroke="${both ? "rgba(229,184,91,0.86)" : "rgba(155,176,201,0.32)"}" stroke-width="${both ? 1.4 : 0.9}"/>`
          );
        }

        for (const [wid, [mx, my]] of Object.entries(n.mini)) {
          const st = getRec(wid).status;
          const dotR = st === "mastered" ? 2.6 : (st === "learning" ? 2.1 : 1.5);
          const fill = st === "mastered" ? "#FBE3A1" : (st === "learning" ? "#A9CFF2" : "#5C7494");
          miniParts.push(`<circle cx="${(cx + mx * miniScale).toFixed(1)}" cy="${(cy + my * miniScale).toFixed(1)}" r="${dotR}" fill="${fill}"/>`);
        }

        const labelY = cy + radius + (nodes.length > 12 ? 17 : 20);
        const countY = labelY + (nodes.length > 12 ? 14 : 16);
        miniParts.push(
          `<text x="${cx.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle" fill="${n.isComplete ? "#FBE3A1" : "#F5EFE0"}" font-size="${nodes.length > 12 ? 12.5 : 14}" font-weight="700">${escapeHtml(n.constellation.nameZh)}</text>` +
          `<text x="${cx.toFixed(1)}" y="${countY.toFixed(1)}" text-anchor="middle" fill="${n.mastered > 0 ? "#E5B85B" : "#A7BBD4"}" font-size="11.5" font-weight="600" font-family="ui-monospace, SFMono-Regular, monospace">${n.mastered}/${n.wordCount}</text>`
        );

        parts.push(
          `<g class="constellation-node" data-constellation="${escapeHtml(n.constellation.id)}"><title>${escapeHtml(n.constellation.nameZh)}（${n.mastered}/${n.wordCount}）</title>${miniParts.join("")}</g>`
        );
      }

      svg.innerHTML = parts.join("");
      svg.querySelectorAll("[data-constellation]").forEach((g) => {
        g.onclick = () => {
          selectedConstellationId = g.dataset.constellation;
          renderStarMap();
        };
      });
      return;
    }

    // Level 2: Single constellation detail
    const cWords = pack.words.filter((w) => w.constellationId === activeConst.id);
    const cMastered = cWords.filter((w) => getRec(w.id).status === "mastered").length;
    if (titleEl) titleEl.textContent = `浮世星图 · ${activeConst.nameZh}`;
    if (subEl) subEl.textContent = `点击任意星点直达「今日背词」研读卡片。`;
    if (posterBtn) posterBtn.textContent = `生成「${activeConst.nameZh}」3:4 海报`;
    if (toolbar) {
      toolbar.hidden = false;
      toolbar.innerHTML = `
        <button class="sky-toolbar-btn" id="skyBackBtn" type="button">← 返回全部星座</button>
        <div class="sky-toolbar-title">
          <strong>${escapeHtml(activeConst.nameZh)} · ${escapeHtml(activeConst.name)}</strong>
          <span>已点亮 ${cMastered} / ${cWords.length} 颗星</span>
        </div>
        <div class="sky-toolbar-nav">
          <button class="sky-toolbar-btn" id="skyPrevBtn" type="button" aria-label="上一个星座">‹</button>
          <button class="sky-toolbar-btn" id="skyNextBtn" type="button" aria-label="下一个星座">›</button>
        </div>
      `;
      document.getElementById("skyBackBtn").onclick = () => {
        selectedConstellationId = null;
        renderStarMap();
      };
      document.getElementById("skyPrevBtn").onclick = () => stepConstellation(-1);
      document.getElementById("skyNextBtn").onclick = () => stepConstellation(1);
    }

    const pts = computeDetailPoints(cWords, true);
    const isDense = cWords.length > 16;
    const labelSize = isDense ? 11.5 : 14;

    for (const [a, b] of activeConst.edges) {
      if (!pts[a] || !pts[b]) continue;
      const x1 = pts[a][0] * W, y1 = pts[a][1] * H;
      const x2 = pts[b][0] * W, y2 = pts[b][1] * H;
      const both = getRec(a).status === "mastered" && getRec(b).status === "mastered";
      parts.push(
        `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" ` +
        `stroke="${both ? "rgba(229,184,91,0.92)" : "rgba(182,199,220,0.34)"}" stroke-width="${both ? 2.4 : 1.5}" ${both ? "" : 'stroke-dasharray="5 5"'}/>`
      );
    }

    for (const w of cWords) {
      const [nx, ny] = pts[w.id];
      const cx = nx * W, cy = ny * H;
      const st = getRec(w.id).status;
      let inner = "";
      let textColor = "#9BB0C9";
      if (st === "mastered") {
        inner = `<circle cx="${cx}" cy="${cy}" r="${isDense ? 18 : 24}" fill="url(#goldGlow)"/>` +
                `<circle cx="${cx}" cy="${cy}" r="${isDense ? 6.5 : 8}" fill="#F9E19C" stroke="#D1493B" stroke-width="1.6"/>`;
        textColor = "#F9E7BE";
      } else if (st === "learning") {
        inner = `<circle cx="${cx}" cy="${cy}" r="${isDense ? 13 : 16}" fill="rgba(107,163,214,0.30)"/>` +
                `<circle cx="${cx}" cy="${cy}" r="${isDense ? 5.2 : 6.4}" fill="#A9CFF2" stroke="#6BA3D6" stroke-width="1.4"/>`;
        textColor = "#CFE4F9";
      } else {
        inner = `<circle cx="${cx}" cy="${cy}" r="${isDense ? 4.4 : 5.4}" fill="#465D7C" stroke="#7B93B2" stroke-width="1.2"/>`;
      }
      const dy = cy < H - 40 ? (isDense ? 20 : 25) : -14;
      parts.push(
        `<g class="star-node" data-star="${escapeHtml(w.id)}"><title>${escapeHtml(w.word)} · ${escapeHtml(w.meaningZh)}</title>${inner}` +
        `<text x="${cx.toFixed(1)}" y="${(cy + dy).toFixed(1)}" text-anchor="middle" fill="${textColor}" font-size="${labelSize}" font-weight="700">${escapeHtml(w.word)}</text></g>`
      );
    }

    svg.innerHTML = parts.join("");
    svg.querySelectorAll("[data-star]").forEach((g) => {
      g.onclick = () => {
        currentWordId = g.dataset.star;
        revealed = true;
        switchView("study");
      };
    });
  }

  function renderAtlas() {
    const heading = document.getElementById("atlasHeading");
    if (heading && pack) {
      heading.textContent = `浮世绘词卡图鉴（${pack.words.length} 词）`;
    }
    const q = document.getElementById("atlasSearch").value.trim().toLowerCase();
    const grid = document.getElementById("atlasGrid");
    const list = pack.words.filter((w) => {
      const st = getRec(w.id).status;
      if (atlasFilter !== "all" && st !== atlasFilter) return false;
      if (!q) return true;
      return w.word.toLowerCase().includes(q) || w.meaningZh.includes(q) || w.constellationNameZh.includes(q);
    });

    const badgeMap = {
      mastered: ["已掌握", "pill-gold"],
      learning: ["学习中", "pill-vermilion"],
      unseen: ["未学", "pill-dark"],
    };

    grid.innerHTML = list.map((w) => {
      const st = getRec(w.id).status;
      const [bt, bc] = badgeMap[st];
      return `
        <article class="atlas-card" data-open="${escapeHtml(w.id)}">
          <div class="atlas-thumb">
            <img src="./${escapeHtml(w.imageWebp)}" alt="${escapeHtml(w.word)}" loading="lazy">
            <span class="pill ${bc}" style="position:absolute;top:9px;right:9px;">${bt}</span>
          </div>
          <div class="atlas-info">
            <strong>${escapeHtml(w.word)}</strong> <em style="color:var(--vermilion);font-size:11px;">${escapeHtml(w.pos)}</em>
            <p>${escapeHtml(w.meaningZh)}</p>
          </div>
        </article>`;
    }).join("") || `<p style="color:var(--muted);font-size:13px;">没有匹配的词卡。</p>`;

    grid.querySelectorAll("[data-open]").forEach((el) => {
      el.onclick = () => {
        currentWordId = el.dataset.open;
        revealed = true;
        switchView("study");
      };
    });
  }

  function updatePlanner() {
    const dStr = document.getElementById("examDateInput").value;
    const known = Math.max(0, Math.min(600, parseInt(document.getElementById("knownCountInput").value || "0", 10)));
    state.examDate = dStr;
    state.knownTotal = known;
    saveState();

    const out = document.getElementById("planResult");
    if (!dStr) {
      out.textContent = "请选择考试日期自动计算每日任务。";
      return;
    }
    const diffDays = Math.ceil((new Date(dStr + "T00:00:00") - new Date(todayStr() + "T00:00:00")) / DAY_MS);
    if (diffDays <= 0) {
      out.textContent = "目标日期需晚于今天。";
      return;
    }
    const remain = Math.max(0, 600 - known);
    const perDay = Math.ceil(remain / diffDays);
    out.textContent = `距考试还有 ${diffDays} 天 · 剩余 ${remain} 词 → 建议每日新学 ${perDay} 词`;
  }

  function drawPoster() {
    const canvas = document.getElementById("posterCanvas");
    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const H = canvas.height;

    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#1E3A5F");
    grad.addColorStop(0.58, "#102037");
    grad.addColorStop(1, "#091322");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = "rgba(216,168,78,0.52)";
    ctx.lineWidth = 2;
    ctx.strokeRect(30, 30, W - 60, H - 60);

    for (let i = 0; i < 80; i++) {
      const sx = ((i * 191 + 57) % (W - 100)) + 50;
      const sy = ((i * 137 + 89) % 520) + 140;
      ctx.fillStyle = `rgba(245,239,224,${0.15 + (i % 5) * 0.08})`;
      ctx.beginPath();
      ctx.arc(sx, sy, i % 4 === 0 ? 1.8 : 1.0, 0, Math.PI * 2);
      ctx.fill();
    }

    const activeConst = selectedConstellationId
      ? pack.constellations.find((c) => c.id === selectedConstellationId)
      : null;

    ctx.fillStyle = "#D8A84E";
    ctx.font = "700 20px -apple-system, BlinkMacSystemFont, PingFang SC, sans-serif";
    ctx.fillText(activeConst ? "STARWORD · 浮世星座打卡" : "STARWORD · 浮世星图打卡", 58, 92);

    const mapX = 56, mapY = 200, mapW = W - 112, mapH = 560;

    if (activeConst) {
      const cWords = pack.words.filter((w) => w.constellationId === activeConst.id);
      const cMastered = cWords.filter((w) => getRec(w.id).status === "mastered").length;
      ctx.fillStyle = "#F5EFE0";
      ctx.font = "800 40px -apple-system, BlinkMacSystemFont, PingFang SC, sans-serif";
      ctx.fillText(`${activeConst.nameZh} · ${cMastered} / ${cWords.length} 颗星`, 58, 152);

      const pts = computeDetailPoints(cWords, false);
      const isDense = cWords.length > 16;
      for (const [a, b] of activeConst.edges) {
        if (!pts[a] || !pts[b]) continue;
        const x1 = mapX + pts[a][0] * mapW, y1 = mapY + pts[a][1] * mapH;
        const x2 = mapX + pts[b][0] * mapW, y2 = mapY + pts[b][1] * mapH;
        const both = getRec(a).status === "mastered" && getRec(b).status === "mastered";
        ctx.strokeStyle = both ? "rgba(229,184,91,0.92)" : "rgba(182,199,220,0.32)";
        ctx.lineWidth = both ? 2.8 : 1.6;
        ctx.setLineDash(both ? [] : [6, 6]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      for (const w of cWords) {
        const cx = mapX + pts[w.id][0] * mapW;
        const cy = mapY + pts[w.id][1] * mapH;
        const st = getRec(w.id).status;
        if (st === "mastered") {
          const glowR = isDense ? 22 : 28;
          const rg = ctx.createRadialGradient(cx, cy, 2, cx, cy, glowR);
          rg.addColorStop(0, "rgba(229,184,91,0.85)");
          rg.addColorStop(1, "rgba(229,184,91,0)");
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(cx, cy, glowR, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#FBE3A1";
          ctx.beginPath();
          ctx.arc(cx, cy, isDense ? 6.5 : 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#D1493B";
          ctx.lineWidth = 2;
          ctx.stroke();
        } else if (st === "learning") {
          ctx.fillStyle = "#7AB5EA";
          ctx.beginPath();
          ctx.arc(cx, cy, isDense ? 5 : 6, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = "#465D7C";
          ctx.beginPath();
          ctx.arc(cx, cy, isDense ? 4 : 5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = st === "mastered" ? "#F9E7BE" : "#A2B7D2";
        ctx.font = isDense
          ? "600 13px -apple-system, BlinkMacSystemFont, sans-serif"
          : "600 16px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(w.word, cx, cy + (cy < mapY + mapH - 28 ? (isDense ? 20 : 25) : -14));
      }
      ctx.textAlign = "left";
    } else if (pack.constellations.length > 1 && pack.words.length > 40) {
      const masteredCount = pack.words.filter((w) => getRec(w.id).status === "mastered").length;
      ctx.fillStyle = "#F5EFE0";
      ctx.font = "800 44px -apple-system, BlinkMacSystemFont, PingFang SC, sans-serif";
      ctx.fillText(`已点亮 ${masteredCount} / ${pack.words.length} 颗星`, 58, 152);

      const nodes = computeOverviewNodes(pack.constellations, pack.words, false);
      const radius = nodes.length > 12 ? 32 : 44;
      for (const n of nodes) {
        const cx = mapX + n.cx * mapW;
        const cy = mapY + n.cy * mapH;
        ctx.fillStyle = "rgba(12,26,46,0.76)";
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(92,116,148,0.58)";
        ctx.lineWidth = 2;
        ctx.stroke();

        if (n.progress > 0) {
          ctx.strokeStyle = n.isComplete ? "#FBE3A1" : "#E5B85B";
          ctx.lineWidth = 4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(cx, cy, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * n.progress);
          ctx.stroke();
        }
        const miniScale = radius * 0.62;
        for (const [a, b] of n.constellation.edges) {
          if (!n.mini[a] || !n.mini[b]) continue;
          const both = getRec(a).status === "mastered" && getRec(b).status === "mastered";
          ctx.strokeStyle = both ? "rgba(229,184,91,0.88)" : "rgba(155,176,201,0.32)";
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(cx + n.mini[a][0] * miniScale, cy + n.mini[a][1] * miniScale);
          ctx.lineTo(cx + n.mini[b][0] * miniScale, cy + n.mini[b][1] * miniScale);
          ctx.stroke();
        }
        for (const [wid, [mx, my]] of Object.entries(n.mini)) {
          const st = getRec(wid).status;
          ctx.fillStyle = st === "mastered" ? "#FBE3A1" : (st === "learning" ? "#A9CFF2" : "#5C7494");
          ctx.beginPath();
          ctx.arc(cx + mx * miniScale, cy + my * miniScale, st === "mastered" ? 3 : 2, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.textAlign = "center";
        ctx.fillStyle = "#F5EFE0";
        ctx.font = nodes.length > 12
          ? "700 13px -apple-system, BlinkMacSystemFont, PingFang SC, sans-serif"
          : "700 16px -apple-system, BlinkMacSystemFont, PingFang SC, sans-serif";
        ctx.fillText(n.constellation.nameZh, cx, cy + radius + 19);
        ctx.fillStyle = n.mastered > 0 ? "#E5B85B" : "#A7BBD4";
        ctx.font = "600 13px ui-monospace, SFMono-Regular, monospace";
        ctx.fillText(`${n.mastered}/${n.wordCount}`, cx, cy + radius + 36);
      }
      ctx.textAlign = "left";
    } else {
      const masteredCount = pack.words.filter((w) => getRec(w.id).status === "mastered").length;
      ctx.fillStyle = "#F5EFE0";
      ctx.font = "800 44px -apple-system, BlinkMacSystemFont, PingFang SC, sans-serif";
      ctx.fillText(`已点亮 ${masteredCount} / ${pack.words.length} 颗星`, 58, 152);
      const byId = Object.fromEntries(pack.words.map((w) => [w.id, w]));
      const pt = (c) => [mapX + c.x * mapW, mapY + c.y * mapH];
      for (const c of pack.constellations) {
        for (const [a, b] of c.edges) {
          if (!byId[a] || !byId[b]) continue;
          const [x1, y1] = pt(byId[a].starCoord);
          const [x2, y2] = pt(byId[b].starCoord);
          const both = getRec(a).status === "mastered" && getRec(b).status === "mastered";
          ctx.strokeStyle = both ? "rgba(229,184,91,0.9)" : "rgba(182,199,220,0.28)";
          ctx.lineWidth = both ? 2.8 : 1.5;
          ctx.setLineDash(both ? [] : [6, 6]);
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
      }
      ctx.setLineDash([]);
      for (const w of pack.words) {
        const [cx, cy] = pt(w.starCoord);
        const st = getRec(w.id).status;
        ctx.fillStyle = st === "mastered" ? "#FBE3A1" : (st === "learning" ? "#7AB5EA" : "#465D7C");
        ctx.beginPath();
        ctx.arc(cx, cy, st === "mastered" ? 7.5 : 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = st === "mastered" ? "#F9E7BE" : "#A2B7D2";
        ctx.font = "600 15px -apple-system, BlinkMacSystemFont, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(w.word, cx, cy + 23);
      }
      ctx.textAlign = "left";
    }

    ctx.fillStyle = "rgba(245,239,224,0.08)";
    ctx.fillRect(56, 804, W - 112, 128);
    ctx.fillStyle = "#F5EFE0";
    ctx.font = "700 24px -apple-system, BlinkMacSystemFont, PingFang SC, sans-serif";
    ctx.fillText(`连续打卡 ${state.streakDays} 天 · 雅思高频核心 600 词`, 82, 856);
    ctx.fillStyle = "#D8A84E";
    ctx.font = "700 22px ui-monospace, SFMono-Regular, monospace";
    ctx.fillText("star.mateby.com", 82, 898);
    ctx.fillStyle = "#9BB0C9";
    ctx.font = "500 18px -apple-system, BlinkMacSystemFont, PingFang SC, sans-serif";
    ctx.fillText("免注册 · 浮世绘插画背单词", 318, 898);
  }

  function switchView(name) {
    currentView = name;
    document.querySelectorAll(".tab-btn, .dock-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === name);
    });
    document.querySelectorAll(".view").forEach((v) => v.classList.toggle("active", v.id === "view-" + name));
    if (name === "starmap") renderStarMap();
    if (name === "atlas") renderAtlas();
    if (name === "study") renderStudy();
    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function renderAll() {
    renderStats();
    renderStudy();
    renderStarMap();
    renderAtlas();
  }

  function initKeyboard() {
    document.addEventListener("keydown", (e) => {
      if (currentView !== "study" || !pack) return;
      const tag = (e.target && e.target.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (document.getElementById("posterModal").classList.contains("open")) return;
      const w = pack.words.find((x) => x.id === currentWordId) || pack.words[0];
      if (!w) return;

      if (e.key === " ") {
        e.preventDefault();
        if (quizMode || spellMode) {
          revealed = !revealed;
          renderStudy();
        } else {
          playAudio(audioUrl(w.audioUk));
        }
      } else if (e.key === "Enter") {
        e.preventDefault();
        if ((quizMode || spellMode) && !revealed) {
          revealed = true;
          renderStudy();
        } else {
          stepWord(1);
        }
      } else if (e.key.toLowerCase() === "h") {
        toggleQuizMode();
      } else if (e.key === "1") {
        rateWord(w.id, "again");
      } else if (e.key === "2") {
        rateWord(w.id, "hard");
      } else if (e.key === "3") {
        rateWord(w.id, "good");
      } else if (e.key.toLowerCase() === "m") {
        rateWord(w.id, "master_now");
      } else if (e.key.toLowerCase() === "a") {
        playAudio(audioUrl(w.audioUk));
      } else if (e.key.toLowerCase() === "s") {
        playUsWord(w);
      } else if (e.key.toLowerCase() === "e") {
        playAudio(audioUrl(w.exampleAudioUs));
      } else if (e.key === "ArrowRight") {
        stepWord(1);
      } else if (e.key === "ArrowLeft") {
        stepWord(-1);
      }
    });
  }

  function initEvents() {
    document.querySelectorAll(".tab-btn, .dock-btn").forEach((b) => {
      b.onclick = () => switchView(b.dataset.view);
    });

    const themeBtn = document.getElementById("themeBtn");
    const savedTheme = localStorage.getItem(THEME_KEY) || "washi";
    document.documentElement.dataset.theme = savedTheme;
    themeBtn.textContent = savedTheme === "washi" ? "夜色" : "和纸";
    themeBtn.onclick = () => {
      const next = document.documentElement.dataset.theme === "washi" ? "night" : "washi";
      document.documentElement.dataset.theme = next;
      localStorage.setItem(THEME_KEY, next);
      themeBtn.textContent = next === "washi" ? "夜色" : "和纸";
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", next === "washi" ? "#F5EFE0" : "#0D192B");
    };

    document.getElementById("undoBtn").onclick = () => {
      if (!lastSnapshot) return;
      state = lastSnapshot.prev;
      currentWordId = lastSnapshot.id;
      revealed = true;
      saveState();
      lastSnapshot = null;
      document.getElementById("toast").classList.remove("show");
      renderAll();
    };

    document.getElementById("examDateInput").value = state.examDate || "";
    document.getElementById("knownCountInput").value = state.knownTotal || 0;
    document.getElementById("examDateInput").onchange = updatePlanner;
    document.getElementById("knownCountInput").oninput = updatePlanner;
    updatePlanner();

    document.getElementById("atlasSearch").oninput = renderAtlas;
    document.querySelectorAll("#atlasFilters .filter-pill").forEach((pill) => {
      pill.onclick = () => {
        atlasFilter = pill.dataset.filter;
        document.querySelectorAll("#atlasFilters .filter-pill").forEach((p) => {
          p.classList.toggle("active", p === pill);
        });
        renderAtlas();
      };
    });

    document.getElementById("exportSyncBtn").onclick = () => {
      const payload = { v: 1, bookId: pack.bookId, streakDays: state.streakDays, records: state.records };
      const code = "SW1:" + btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
      document.getElementById("syncTextarea").value = code;
      navigator.clipboard?.writeText(code).catch(() => {});
      showToast("同步码已生成（并尝试复制）");
    };

    document.getElementById("importSyncBtn").onclick = () => {
      const raw = document.getElementById("syncTextarea").value.trim();
      if (!raw.startsWith("SW1:")) {
        showToast("同步码格式需以 SW1: 开头");
        return;
      }
      try {
        const parsed = JSON.parse(decodeURIComponent(escape(atob(raw.slice(4)))));
        if (!parsed.records) throw new Error("missing records");
        state.records = parsed.records;
        state.streakDays = Math.max(state.streakDays, parsed.streakDays || 0);
        saveState();
        renderAll();
        showToast("已无损导入星图进度");
      } catch {
        showToast("同步码解析失败，请检查完整性");
      }
    };

    document.getElementById("resetProgressBtn").onclick = () => {
      state = defaultState();
      saveState();
      currentWordId = pack.words[0].id;
      revealed = false;
      renderAll();
      showToast("已清空本地体验进度");
    };

    const modal = document.getElementById("posterModal");
    document.getElementById("openPosterBtn").onclick = () => {
      drawPoster();
      modal.classList.add("open");
    };
    document.getElementById("closePosterBtn").onclick = () => modal.classList.remove("open");
    modal.onclick = (e) => { if (e.target === modal) modal.classList.remove("open"); };
    document.getElementById("downloadPosterBtn").onclick = () => {
      const link = document.createElement("a");
      link.download = `starword-ukiyoe-${todayStr()}.png`;
      link.href = document.getElementById("posterCanvas").toDataURL("image/png");
      link.click();
    };

    initKeyboard();
  }

  async function boot() {
    const res = await fetch("./data/pack.json?v=20261227-2");
    pack = await res.json();
    const params = new URLSearchParams(window.location.search);
    const reqWord = (params.get("word") || "").trim().toLowerCase();
    const matched = reqWord
      ? pack.words.find((x) => x.id.toLowerCase() === reqWord || x.word.toLowerCase() === reqWord)
      : null;
    currentWordId = matched ? matched.id : nextDueWordId();
    initEvents();
    renderAll();
    const reqView = (params.get("view") || "").trim().toLowerCase();
    if (["study", "starmap", "atlas", "sync"].includes(reqView)) {
      switchView(reqView);
    }
    setTimeout(() => window.StarWordMesmTTS?.prewarm(), 1500);
  }

  boot().catch((err) => {
    document.getElementById("studyContent").innerHTML = `<p style="color:var(--vermilion);">加载词库失败：${escapeHtml(err.message)}</p>`;
  });
})();
