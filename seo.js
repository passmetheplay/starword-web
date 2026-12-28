(function () {
  const THEME_KEY = "starword_theme_v1";
  const themeBtn = document.getElementById("themeBtn");

  function applyTheme(theme) {
    const valid = theme === "night" ? "night" : "washi";
    document.documentElement.dataset.theme = valid;
    if (themeBtn) {
      themeBtn.textContent = valid === "washi" ? "夜色" : "和纸";
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", valid === "washi" ? "#F5EFE0" : "#0D192B");
    }
  }

  let initial = "washi";
  try {
    initial = localStorage.getItem(THEME_KEY) || "washi";
  } catch (_) {}
  applyTheme(initial);

  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      const next = document.documentElement.dataset.theme === "washi" ? "night" : "washi";
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch (_) {}
      applyTheme(next);
    });
  }

  // Shared audio playback for UK / US / example MP3 buttons
  let activeBtn = null;
  const player = new Audio();

  function clearActive() {
    if (activeBtn) {
      activeBtn.classList.remove("is-playing");
      activeBtn = null;
    }
  }

  player.addEventListener("ended", clearActive);
  player.addEventListener("error", clearActive);

  document.querySelectorAll("button[data-audio]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const src = btn.getAttribute("data-audio");
      if (!src) return;
      if (activeBtn === btn && !player.paused) {
        player.pause();
        player.currentTime = 0;
        clearActive();
        return;
      }
      clearActive();
      activeBtn = btn;
      btn.classList.add("is-playing");
      player.src = src;
      const playPromise = player.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => clearActive());
      }
    });
  });

  // Confusables search filter (/confusables.html)
  const confuseSearch = document.getElementById("confuseSearch");
  const confuseCount = document.getElementById("confuseCount");
  if (confuseSearch) {
    const rows = Array.from(document.querySelectorAll("[data-confuse-row]"));
    const groups = Array.from(document.querySelectorAll("[data-confuse-group]"));
    const updateFilter = () => {
      const q = confuseSearch.value.trim().toLowerCase();
      let visible = 0;
      rows.forEach((row) => {
        const hay = (row.getAttribute("data-search") || "").toLowerCase();
        const match = !q || hay.includes(q);
        row.hidden = !match;
        if (match) visible += 1;
      });
      groups.forEach((g) => {
        const hasVisible = g.querySelector("[data-confuse-row]:not([hidden])") !== null;
        g.hidden = !hasVisible;
      });
      if (confuseCount) {
        confuseCount.textContent = q ? `匹配 ${visible} / ${rows.length} 组` : `共 ${rows.length} 组`;
      }
    };
    confuseSearch.addEventListener("input", updateFilter);
    updateFilter();
  }

  // Printable A4 sheet controls (/print.html)
  const printSheet = document.getElementById("printSheet");
  const modeBtns = Array.from(document.querySelectorAll(".print-mode-btn[data-print-mode]"));
  if (printSheet && modeBtns.length) {
    modeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.getAttribute("data-print-mode") || "full";
        modeBtns.forEach((b) => b.classList.toggle("active", b === btn));
        printSheet.classList.remove("mode-hide-zh", "mode-hide-en");
        if (mode === "hide-zh") printSheet.classList.add("mode-hide-zh");
        if (mode === "hide-en") printSheet.classList.add("mode-hide-en");
      });
    });
  }

  const clusterSelect = document.getElementById("printClusterSelect");
  const printWordCount = document.getElementById("printWordCount");
  if (clusterSelect) {
    const sections = Array.from(document.querySelectorAll("[data-print-cluster]"));
    const applyCluster = () => {
      const val = clusterSelect.value;
      let total = 0;
      sections.forEach((sec) => {
        const match = val === "all" || sec.getAttribute("data-print-cluster") === val;
        sec.hidden = !match;
        if (match) total += sec.querySelectorAll("tbody tr").length;
      });
      if (printWordCount) {
        printWordCount.textContent = `${total} 词`;
      }
    };
    clusterSelect.addEventListener("change", applyCluster);
    applyCluster();
  }

  const printNowBtn = document.getElementById("printNowBtn");
  if (printNowBtn) {
    printNowBtn.addEventListener("click", () => window.print());
  }

  // Roots & Collocations filter (/roots.html)
  const rootsSearch = document.getElementById("rootsSearch");
  const rootsClusterSelect = document.getElementById("rootsClusterSelect");
  const rootsCount = document.getElementById("rootsCount");
  if (rootsSearch) {
    const rows = Array.from(document.querySelectorAll("[data-root-row]"));
    const groups = Array.from(document.querySelectorAll("[data-root-group]"));
    const updateRoots = () => {
      const q = rootsSearch.value.trim().toLowerCase();
      const cluster = rootsClusterSelect ? rootsClusterSelect.value : "all";
      let visible = 0;
      rows.forEach((row) => {
        const hay = (row.getAttribute("data-search") || "").toLowerCase();
        const cid = row.getAttribute("data-cluster") || "";
        const matchCluster = cluster === "all" || cid === cluster;
        const matchQuery = !q || hay.includes(q);
        const show = matchCluster && matchQuery;
        row.hidden = !show;
        if (show) visible += 1;
      });
      groups.forEach((g) => {
        const hasVisible = g.querySelector("[data-root-row]:not([hidden])") !== null;
        g.hidden = !hasVisible;
      });
      if (rootsCount) {
        rootsCount.textContent = q || cluster !== "all" ? `匹配 ${visible} / ${rows.length} 词` : `共 ${rows.length} 词`;
      }
    };
    rootsSearch.addEventListener("input", updateRoots);
    if (rootsClusterSelect) rootsClusterSelect.addEventListener("change", updateRoots);
    updateRoots();
  }

  // Interactive 10-question vocabulary self-test (/quiz.html)
  const quizDataEl = document.getElementById("quizData");
  const quizStage = document.getElementById("quizStage");
  const quizResult = document.getElementById("quizResult");
  if (quizDataEl && quizStage && quizResult) {
    const allWords = JSON.parse(quizDataEl.textContent || "[]");
    const quizScope = document.getElementById("quizScope");
    const quizMode = document.getElementById("quizMode");
    const quizStartBtn = document.getElementById("quizStartBtn");

    function shuffle(arr) {
      const copy = arr.slice();
      for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    }

    function escHtml(s) {
      return String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    let questions = [];
    let currentIdx = 0;
    let score = 0;
    let misses = [];

    function buildQuestion(w, qType) {
      const cf = (w.confusables || [])[0] || null;
      if (qType === "confusable" && cf) {
        const distractorPool = shuffle(
          allWords.filter((x) => x.id !== w.id && x.word.toLowerCase() !== cf.word.toLowerCase())
        ).slice(0, 2);
        const rawOptions = [
          { label: w.word, isCorrect: true },
          { label: cf.word, isCorrect: false },
          ...distractorPool.map((d) => ({ label: d.word, isCorrect: false })),
        ];
        return {
          word: w,
          type: "confusable",
          promptLabel: `易混词辨析 · 选出对应「${w.meaningZh}」的准确单词`,
          heading: w.pos + " · 易混辨析",
          options: shuffle(rawOptions),
          note: cf.noteZh || "",
          showAudio: false,
        };
      }
      const distractors = shuffle(allWords.filter((x) => x.id !== w.id)).slice(0, 3);
      const rawOptions = [
        { label: w.meaningZh, isCorrect: true },
        ...distractors.map((d) => ({ label: d.meaningZh, isCorrect: false })),
      ];
      return {
        word: w,
        type: "meaning",
        promptLabel: `${w.constellationNameZh} · 选出该词最贴切的中文释义`,
        heading: w.word,
        options: shuffle(rawOptions),
        note: cf ? `易混提示：${cf.word} — ${cf.noteZh}` : "",
        showAudio: !!w.audioUk,
      };
    }

    function startQuiz() {
      const scope = quizScope ? quizScope.value : "all";
      const mode = quizMode ? quizMode.value : "mixed";
      const pool = scope === "all" ? allWords : allWords.filter((w) => w.constellationId === scope);
      const picked = shuffle(pool).slice(0, Math.min(10, pool.length));
      questions = picked.map((w, idx) => {
        if (mode === "meaning") return buildQuestion(w, "meaning");
        if (mode === "confusable") return buildQuestion(w, "confusable");
        return buildQuestion(w, idx % 3 === 2 ? "confusable" : "meaning");
      });
      currentIdx = 0;
      score = 0;
      misses = [];
      quizResult.hidden = true;
      quizStage.hidden = false;
      renderQuestion();
    }

    function renderQuestion() {
      const q = questions[currentIdx];
      if (!q) return renderResult();
      const pct = Math.round((currentIdx / questions.length) * 100);
      const audioBtn = q.showAudio
        ? `<button class="audio-btn mini-audio-btn" type="button" id="quizAudioBtn" data-audio="./${escHtml(q.word.audioUk)}">英音 ${escHtml(q.word.ipaUk)}</button>`
        : `<span class="pill pill-gold">${escHtml(q.word.band)}</span>`;
      const optionsHtml = q.options
        .map(
          (opt, i) =>
            `<button class="quiz-option" type="button" data-opt-idx="${i}">${String.fromCharCode(65 + i)}. ${escHtml(opt.label)}</button>`
        )
        .join("");
      quizStage.innerHTML = `
        <div class="quiz-top">
          <span class="quiz-progress-text">第 ${currentIdx + 1} / ${questions.length} 题</span>
          <span class="count-badge">当前得分 ${score}</span>
        </div>
        <div class="quiz-progress-track"><div class="quiz-progress-fill" style="width:${pct}%"></div></div>
        <div class="quiz-prompt-label">${escHtml(q.promptLabel)}</div>
        <div class="quiz-question-word">
          <h2>${escHtml(q.heading)}</h2>
          ${audioBtn}
        </div>
        <div class="quiz-options">${optionsHtml}</div>
        <div class="quiz-explain" id="quizExplain" hidden></div>
      `;

      const qAudio = document.getElementById("quizAudioBtn");
      if (qAudio) {
        qAudio.addEventListener("click", () => {
          const src = qAudio.getAttribute("data-audio");
          if (!src) return;
          clearActive();
          activeBtn = qAudio;
          qAudio.classList.add("is-playing");
          player.src = src;
          const pp = player.play();
          if (pp && typeof pp.catch === "function") pp.catch(() => clearActive());
        });
      }

      const optBtns = Array.from(quizStage.querySelectorAll(".quiz-option"));
      const explainEl = document.getElementById("quizExplain");
      optBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
          const idx = Number(btn.getAttribute("data-opt-idx"));
          const chosen = q.options[idx];
          optBtns.forEach((b, j) => {
            b.disabled = true;
            if (q.options[j].isCorrect) b.classList.add("is-correct");
          });
          if (chosen && chosen.isCorrect) {
            score += 1;
          } else {
            btn.classList.add("is-wrong");
            misses.push(q.word);
          }
          const isLast = currentIdx + 1 >= questions.length;
          explainEl.hidden = false;
          explainEl.innerHTML = `
            <div><strong>${chosen && chosen.isCorrect ? "回答正确！" : "答错了："}</strong> ${escHtml(q.word.word)} — ${escHtml(q.word.meaningZh)}</div>
            <div><strong>词根助记：</strong>${escHtml(q.word.mnemonicZh)}</div>
            ${q.note ? `<div><strong>${escHtml(q.type === "confusable" ? "辨析要点：" : "")}</strong>${escHtml(q.note)}</div>` : ""}
            <div style="color:var(--muted);">例句：${escHtml(q.word.exampleEn)}（${escHtml(q.word.exampleZh)}）</div>
            <div class="quiz-explain-actions">
              <a class="word-pill" href="./words/${escHtml(q.word.id)}.html">看「${escHtml(q.word.word)}」浮世绘助记 →</a>
              <button class="btn btn-primary" type="button" id="quizNextBtn">${isLast ? "查看成绩与薄弱星座" : "下一题 →"}</button>
            </div>
          `;
          const nextBtn = document.getElementById("quizNextBtn");
          if (nextBtn) {
            nextBtn.addEventListener("click", () => {
              currentIdx += 1;
              renderQuestion();
            });
          }
        });
      });
    }

    function renderResult() {
      quizStage.hidden = true;
      quizResult.hidden = false;
      const total = questions.length;
      let bandMsg = "建议先从词根搭配表和 A4 打印表打一遍基础，再回来重测。";
      if (score >= 9) bandMsg = "Band 7.5+ 词汇手感稳健！可以去易混词辨析表清扫剩余死角。";
      else if (score >= 6) bandMsg = "Band 6.5–7 区间，核心释义大致掌握，重点回炉下方薄弱星座与易混词。";

      const clusterMiss = {};
      misses.forEach((w) => {
        if (!clusterMiss[w.constellationId]) {
          clusterMiss[w.constellationId] = { id: w.constellationId, nameZh: w.constellationNameZh, count: 0 };
        }
        clusterMiss[w.constellationId].count += 1;
      });
      const weakest = Object.values(clusterMiss).sort((a, b) => b.count - a.count)[0] || null;
      const weakHtml = weakest
        ? `<p style="margin:6px 0 0;">最薄弱星座：<strong>${escHtml(weakest.nameZh)}</strong>（错 ${weakest.count} 词） · <a href="./constellations/${escHtml(weakest.id)}.html" style="color:var(--vermilion);font-weight:600;">去刷该星座浮世绘词卡 →</a></p>`
        : `<p style="margin:6px 0 0;">本次全部答对！可以切到「易混词陷阱辨析」再挑战一轮。</p>`;

      const missHtml = misses.length
        ? `<ul class="quiz-miss-list">${misses
            .map(
              (w) =>
                `<li><span><strong>${escHtml(w.word)}</strong> — ${escHtml(w.meaningZh)}</span><a href="./words/${escHtml(w.id)}.html">浮世绘助记 →</a></li>`
            )
            .join("")}</ul>`
        : "";

      quizResult.innerHTML = `
        <div class="quiz-score-hero">
          <span class="quiz-score-num">${score} / ${total}</span>
          <span class="pill pill-gold">${Math.round((score / Math.max(1, total)) * 100)}% 正确率</span>
        </div>
        <p style="margin:0 0 6px;font-weight:600;">${escHtml(bandMsg)}</p>
        ${weakHtml}
        ${missHtml}
        <div class="cta-row">
          <button class="btn btn-primary" type="button" id="quizRestartBtn">再测一组 10 题</button>
          <a class="btn btn-outline" href="./roots.html">看词根搭配速查表</a>
          <a class="btn btn-outline" href="./print.html">打印 A4 默写表</a>
        </div>
      `;
      const restartBtn = document.getElementById("quizRestartBtn");
      if (restartBtn) restartBtn.addEventListener("click", startQuiz);
    }

    if (quizStartBtn) quizStartBtn.addEventListener("click", startQuiz);
    if (quizScope) quizScope.addEventListener("change", startQuiz);
    if (quizMode) quizMode.addEventListener("change", startQuiz);
    startQuiz();
  }
})();
