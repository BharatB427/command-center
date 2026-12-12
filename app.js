(() => {
  "use strict";

  const STORAGE_KEYS = {
    SETTINGS: "cc_settings_v1",
    SHORTCUTS: "cc_shortcuts_v1",
    TASKS: "cc_tasks_v1",
    SCRATCHPAD: "cc_scratchpad_v1",
    ENGINE: "cc_search_engine_v1",
    POMODORO: "cc_pomodoro_v1",
    CACHE: "cc_github_cache_v1",
  };

  const CACHE_TTL_MS = 5 * 60 * 1000;
  const RING_CIRCUMFERENCE = 2 * Math.PI * 52; // 326.73

  const DEFAULT_SETTINGS = {
    owner: "BharatB427",
    repos: ["viral-shorts-generator", "etf-analyzer", "agent-tollbooth"],
    token: "",
    name: "Bharat",
  };

  const DEFAULT_SHORTCUTS = [
    { label: "GitHub Profile", url: "https://github.com/BharatB427", badge: "GH" },
    { label: "Shorts Actions", url: "https://github.com/BharatB427/viral-shorts-generator/actions", badge: "VS" },
    { label: "ETF Actions", url: "https://github.com/BharatB427/etf-analyzer/actions", badge: "ETF" },
    { label: "AgentTollbooth", url: "https://github.com/BharatB427/agent-tollbooth", badge: "AT" },
    { label: "YouTube Studio", url: "https://studio.youtube.com", badge: "YT" },
    { label: "Local Tollbooth Docs", url: "http://localhost:8000/docs", badge: "API" },
    { label: "Gmail", url: "https://mail.google.com", badge: "GM" },
    { label: "Amazon Associates", url: "https://affiliate-program.amazon.com", badge: "AMZ" },
  ];

  const SEARCH_ENGINES = {
    google: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
    github: (q) => `https://github.com/search?q=${encodeURIComponent(q)}`,
    youtube: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
    perplexity: (q) => `https://www.perplexity.ai/search?q=${encodeURIComponent(q)}`,
  };

  // ---------- Utilities ----------
  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(raw) {
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.href;
      }
    } catch (_) {
      return null;
    }
    return null;
  }

  function readStorage(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {
      // Ignore storage quota errors
    }
  }

  function relativeTime(isoString) {
    if (!isoString) return "—";
    const diffSec = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
    if (Number.isNaN(diffSec)) return "—";
    if (diffSec < 60) return `${diffSec}s ago`;
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  }

  function showToast(message) {
    const el = document.getElementById("toast");
    el.textContent = message;
    el.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.add("hidden"), 3200);
  }

  // ---------- State ----------
  let settings = { ...DEFAULT_SETTINGS, ...readStorage(STORAGE_KEYS.SETTINGS, {}) };
  let shortcuts = readStorage(STORAGE_KEYS.SHORTCUTS, DEFAULT_SHORTCUTS);
  let tasks = readStorage(STORAGE_KEYS.TASKS, []);
  let activeEngine = localStorage.getItem(STORAGE_KEYS.ENGINE) || "google";

  // ---------- Clock & Greeting ----------
  function updateClock() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    const ss = String(now.getSeconds()).padStart(2, "0");

    document.getElementById("live-clock").textContent = `${hh}:${mm}`;
    document.getElementById("live-seconds").textContent = `:${ss}`;
    document.getElementById("live-date").textContent = now.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });

    const hour = now.getHours();
    const part = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    const name = (settings.name || "").trim();
    document.getElementById("greeting-text").textContent = name ? `${part}, ${name}` : part;
  }

  // ---------- Search ----------
  function initSearch() {
    const form = document.getElementById("search-form");
    const input = document.getElementById("search-input");
    const pills = document.querySelectorAll(".engine-pill");

    function setEngine(engine) {
      if (!SEARCH_ENGINES[engine]) return;
      activeEngine = engine;
      localStorage.setItem(STORAGE_KEYS.ENGINE, engine);
      pills.forEach((btn) => btn.classList.toggle("active", btn.dataset.engine === engine));
    }

    setEngine(activeEngine);

    pills.forEach((btn) => {
      btn.addEventListener("click", () => {
        setEngine(btn.dataset.engine);
        input.focus();
      });
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      const directUrl = safeUrl(q.includes("://") ? q : (q.includes(".") && !q.includes(" ") ? `https://${q}` : ""));
      if (directUrl && !q.includes(" ")) {
        window.open(directUrl, "_blank", "noopener");
      } else {
        window.open(SEARCH_ENGINES[activeEngine](q), "_blank", "noopener");
      }
      input.value = "";
    });
  }

  // ---------- Focus / Pomodoro Timer ----------
  function initTimer() {
    const clockEl = document.getElementById("timer-clock");
    const stateEl = document.getElementById("timer-state-label");
    const toggleBtn = document.getElementById("timer-toggle-btn");
    const resetBtn = document.getElementById("timer-reset-btn");
    const ringEl = document.getElementById("timer-ring-progress");
    const countEl = document.getElementById("pomodoro-count");
    const modeBtns = document.querySelectorAll(".mode-btn");

    const todayKey = new Date().toISOString().slice(0, 10);
    let pomoStats = readStorage(STORAGE_KEYS.POMODORO, { date: todayKey, count: 0 });
    if (pomoStats.date !== todayKey) {
      pomoStats = { date: todayKey, count: 0 };
      writeStorage(STORAGE_KEYS.POMODORO, pomoStats);
    }

    let mode = "focus";
    let totalSeconds = 25 * 60;
    let remaining = totalSeconds;
    let intervalId = null;

    function playChime() {
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        [523.25, 659.25, 783.99].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.value = freq;
          gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.14);
          gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + idx * 0.14 + 0.03);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.45);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(ctx.currentTime + idx * 0.14);
          osc.stop(ctx.currentTime + idx * 0.14 + 0.48);
        });
      } catch (_) {
        // Ignore audio context restriction
      }
    }

    function renderTimer() {
      const m = String(Math.floor(remaining / 60)).padStart(2, "0");
      const s = String(remaining % 60).padStart(2, "0");
      clockEl.textContent = `${m}:${s}`;
      const progress = totalSeconds > 0 ? (totalSeconds - remaining) / totalSeconds : 0;
      ringEl.style.strokeDashoffset = String(RING_CIRCUMFERENCE * progress);
      countEl.textContent = `${pomoStats.count} session${pomoStats.count === 1 ? "" : "s"}`;
    }

    function stopTimer(label) {
      clearInterval(intervalId);
      intervalId = null;
      toggleBtn.textContent = "Start";
      stateEl.textContent = label;
    }

    function startTimer() {
      if (intervalId) return;
      toggleBtn.textContent = "Pause";
      stateEl.textContent = mode.toUpperCase();
      intervalId = setInterval(() => {
        remaining -= 1;
        if (remaining <= 0) {
          remaining = 0;
          renderTimer();
          stopTimer("DONE");
          playChime();
          if (mode === "focus") {
            pomoStats.count += 1;
            writeStorage(STORAGE_KEYS.POMODORO, pomoStats);
            renderTimer();
          }
          showToast(mode === "focus" ? "Focus session complete!" : "Break finished!");
          return;
        }
        renderTimer();
      }, 1000);
    }

    modeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        stopTimer("READY");
        modeBtns.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        mode = btn.dataset.mode;
        totalSeconds = Number(btn.dataset.minutes) * 60;
        remaining = totalSeconds;
        renderTimer();
      });
    });

    toggleBtn.addEventListener("click", () => {
      if (intervalId) {
        stopTimer("PAUSED");
      } else {
        if (remaining <= 0) remaining = totalSeconds;
        startTimer();
      }
    });

    resetBtn.addEventListener("click", () => {
      stopTimer("READY");
      remaining = totalSeconds;
      renderTimer();
    });

    renderTimer();
  }

  // ---------- Quick Launcher ----------
  function renderShortcuts() {
    const grid = document.getElementById("launcher-grid");
    grid.innerHTML = shortcuts
      .map((item, idx) => {
        const href = safeUrl(item.url) || "#";
        let host = "";
        try {
          host = new URL(href).host;
        } catch (_) {
          host = item.url;
        }
        const badge = (item.badge || item.label.slice(0, 2)).toUpperCase();
        return `
          <a class="shortcut-tile" href="${escapeHtml(href)}" target="_blank" rel="noopener">
            <span class="shortcut-badge">${escapeHtml(badge)}</span>
            <span class="shortcut-meta">
              <span class="shortcut-title">${escapeHtml(item.label)}</span>
              <span class="shortcut-host">${escapeHtml(host)}</span>
            </span>
            <button type="button" class="shortcut-del" data-del-idx="${idx}" title="Remove shortcut" aria-label="Remove ${escapeHtml(item.label)}">✕</button>
          </a>
        `;
      })
      .join("");

    grid.querySelectorAll(".shortcut-del").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const idx = Number(btn.dataset.delIdx);
        shortcuts.splice(idx, 1);
        writeStorage(STORAGE_KEYS.SHORTCUTS, shortcuts);
        renderShortcuts();
      });
    });
  }

  function initLauncherModal() {
    const modal = document.getElementById("link-modal");
    const form = document.getElementById("link-form");

    document.getElementById("add-link-btn").addEventListener("click", () => {
      form.reset();
      modal.showModal();
    });
    document.getElementById("close-link-btn").addEventListener("click", () => modal.close());
    document.getElementById("cancel-link-btn").addEventListener("click", () => modal.close());

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const label = document.getElementById("link-label").value.trim();
      const url = safeUrl(document.getElementById("link-url").value.trim());
      const badge = document.getElementById("link-badge").value.trim() || label.slice(0, 2);
      if (!label || !url) {
        showToast("Please enter a valid http/https URL.");
        return;
      }
      shortcuts.push({ label, url, badge });
      writeStorage(STORAGE_KEYS.SHORTCUTS, shortcuts);
      renderShortcuts();
      modal.close();
    });
  }

  // ---------- Scratchpad & Tasks ----------
  function initNotesAndTasks() {
    const tabBtns = document.querySelectorAll(".tab-btn");
    const panels = {
      tasks: document.getElementById("tab-tasks"),
      pad: document.getElementById("tab-pad"),
    };

    tabBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab;
        tabBtns.forEach((b) => {
          const active = b.dataset.tab === target;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", String(active));
        });
        Object.entries(panels).forEach(([k, p]) => p.classList.toggle("active", k === target));
      });
    });

    const taskForm = document.getElementById("task-form");
    const taskInput = document.getElementById("task-input");
    const taskList = document.getElementById("task-list");
    const taskCounter = document.getElementById("task-counter");

    function renderTasks() {
      const openCount = tasks.filter((t) => !t.done).length;
      taskCounter.textContent = `${openCount} open`;
      if (tasks.length === 0) {
        taskList.innerHTML = `<li class="muted-note">No tasks yet.</li>`;
        return;
      }
      taskList.innerHTML = tasks
        .map(
          (t, i) => `
          <li class="task-item ${t.done ? "done" : ""}">
            <input type="checkbox" data-task-toggle="${i}" ${t.done ? "checked" : ""} aria-label="Toggle task" />
            <span>${escapeHtml(t.text)}</span>
            <button type="button" class="task-del" data-task-del="${i}" aria-label="Delete task">✕</button>
          </li>`
        )
        .join("");

      taskList.querySelectorAll("[data-task-toggle]").forEach((cb) => {
        cb.addEventListener("change", () => {
          const idx = Number(cb.dataset.taskToggle);
          tasks[idx].done = cb.checked;
          writeStorage(STORAGE_KEYS.TASKS, tasks);
          renderTasks();
        });
      });

      taskList.querySelectorAll("[data-task-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          tasks.splice(Number(btn.dataset.taskDel), 1);
          writeStorage(STORAGE_KEYS.TASKS, tasks);
          renderTasks();
        });
      });
    }

    taskForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = taskInput.value.trim();
      if (!text) return;
      tasks.unshift({ text, done: false });
      writeStorage(STORAGE_KEYS.TASKS, tasks);
      taskInput.value = "";
      renderTasks();
    });

    document.getElementById("clear-done-btn").addEventListener("click", () => {
      tasks = tasks.filter((t) => !t.done);
      writeStorage(STORAGE_KEYS.TASKS, tasks);
      renderTasks();
    });

    const pad = document.getElementById("scratchpad");
    const padStatus = document.getElementById("pad-status");
    pad.value = localStorage.getItem(STORAGE_KEYS.SCRATCHPAD) || "";

    let saveTimer = null;
    pad.addEventListener("input", () => {
      padStatus.textContent = "Saving...";
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        localStorage.setItem(STORAGE_KEYS.SCRATCHPAD, pad.value);
        padStatus.textContent = "Saved locally";
      }, 250);
    });

    document.getElementById("copy-pad-btn").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(pad.value);
        showToast("Scratchpad copied to clipboard.");
      } catch (_) {
        showToast("Clipboard copy blocked by browser.");
      }
    });

    renderTasks();
  }

  // ---------- GitHub API & Raw Data ----------
  function ghHeaders(extra = {}) {
    const h = { Accept: "application/vnd.github+json", ...extra };
    if (settings.token) {
      h.Authorization = `Bearer ${settings.token}`;
    }
    return h;
  }

  async function fetchJson(url, options = {}) {
    const res = await fetch(url, options);
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return res.json();
  }

  async function fetchRepoFileJson(owner, repo, path) {
    if (settings.token) {
      return fetchJson(
        `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${path}`,
        { headers: ghHeaders({ Accept: "application/vnd.github.raw+json" }) }
      );
    }
    return fetchJson(
      `https://raw.githubusercontent.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/HEAD/${path}`
    );
  }

  async function fetchRepoSummary(owner, repo) {
    const base = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
    const [repoRes, runsRes, commitsRes] = await Promise.allSettled([
      fetchJson(base, { headers: ghHeaders() }),
      fetchJson(`${base}/actions/runs?per_page=1`, { headers: ghHeaders() }),
      fetchJson(`${base}/commits?per_page=1`, { headers: ghHeaders() }),
    ]);

    return {
      repo,
      ok: repoRes.status === "fulfilled",
      errorStatus: repoRes.status === "rejected" ? repoRes.reason?.status : null,
      meta: repoRes.status === "fulfilled" ? repoRes.value : null,
      latestRun: runsRes.status === "fulfilled" ? runsRes.value?.workflow_runs?.[0] || null : null,
      latestCommit: commitsRes.status === "fulfilled" ? commitsRes.value?.[0] || null : null,
    };
  }

  function mapRunBadge(run) {
    if (!run) return { cls: "neutral", text: "NO RUNS" };
    if (run.status === "in_progress" || run.status === "queued") {
      return { cls: "running", text: run.status === "queued" ? "QUEUED" : "RUNNING" };
    }
    if (run.conclusion === "success") return { cls: "success", text: "PASS" };
    if (run.conclusion === "failure" || run.conclusion === "timed_out") {
      return { cls: "failure", text: run.conclusion.toUpperCase() };
    }
    return { cls: "neutral", text: (run.conclusion || run.status || "IDLE").toUpperCase() };
  }

  function renderRepos(repoSummaries) {
    const container = document.getElementById("repos-list");
    document.getElementById("gh-owner-badge").textContent = `@${settings.owner}`;

    if (!repoSummaries || repoSummaries.length === 0) {
      container.innerHTML = `<div class="skeleton-card">No repositories configured.</div>`;
      return;
    }

    container.innerHTML = repoSummaries
      .map((item) => {
        const repoUrl = `https://github.com/${encodeURIComponent(settings.owner)}/${encodeURIComponent(item.repo)}`;
        if (!item.ok) {
          const msg =
            item.errorStatus === 404
              ? "Private or not found (add PAT in Settings)"
              : item.errorStatus === 403
              ? "GitHub API rate limit reached (add PAT)"
              : "Could not reach GitHub API";
          return `
            <div class="repo-tile">
              <div class="repo-top">
                <a class="repo-name" href="${repoUrl}" target="_blank" rel="noopener">${escapeHtml(item.repo)}</a>
                <span class="status-badge neutral">OFFLINE</span>
              </div>
              <div class="muted-note">${escapeHtml(msg)}</div>
            </div>
          `;
        }

        const badge = mapRunBadge(item.latestRun);
        const wfName = item.latestRun ? item.latestRun.name : "No workflows";
        const wfUrl = item.latestRun ? item.latestRun.html_url : `${repoUrl}/actions`;
        const wfTime = item.latestRun ? relativeTime(item.latestRun.updated_at || item.latestRun.created_at) : "—";

        const commitMsg = item.latestCommit?.commit?.message?.split("\n")[0] || "No recent commit";
        const commitTime = item.latestCommit?.commit?.author?.date
          ? relativeTime(item.latestCommit.commit.author.date)
          : "";

        return `
          <div class="repo-tile">
            <div class="repo-top">
              <a class="repo-name" href="${repoUrl}" target="_blank" rel="noopener">${escapeHtml(item.repo)}</a>
              <span class="status-badge ${badge.cls}">${escapeHtml(badge.text)}</span>
            </div>
            <div class="repo-wf">
              <a href="${escapeHtml(wfUrl)}" target="_blank" rel="noopener" title="${escapeHtml(wfName)}">${escapeHtml(wfName)}</a>
              <span>${escapeHtml(wfTime)}</span>
            </div>
            <div class="repo-commit" title="${escapeHtml(commitMsg)}">
              ${escapeHtml(commitTime ? `${commitTime} · ` : "")}${escapeHtml(commitMsg)}
            </div>
          </div>
        `;
      })
      .join("");
  }

  function renderShortsPanel({ series, history, affiliates }) {
    const owner = settings.owner;
    document.getElementById("shorts-actions-link").href =
      `https://github.com/${encodeURIComponent(owner)}/viral-shorts-generator/actions`;

    document.getElementById("shorts-total").textContent =
      history?.total_videos_tracked ?? "—";
    document.getElementById("shorts-topics").textContent =
      Array.isArray(history?.used_topics) ? history.used_topics.length : "—";
    document.getElementById("shorts-media").textContent =
      Array.isArray(history?.used_media_hashes) ? history.used_media_hashes.length : "—";

    if (affiliates && affiliates.offers) {
      const offerList = Object.values(affiliates.offers);
      const configured = offerList.filter((o) => o && o.url).length;
      const hasStore = Boolean(affiliates.storefront_url);
      document.getElementById("shorts-affiliates").textContent = hasStore
        ? `${configured}/${offerList.length}+`
        : `${configured}/${offerList.length}`;
    } else {
      document.getElementById("shorts-affiliates").textContent = "0/7";
    }

    const seriesEl = document.getElementById("series-chips");
    if (series && typeof series === "object") {
      const entries = Object.entries(series);
      seriesEl.innerHTML = entries
        .map(
          ([name, ep]) => `
          <span class="series-chip">
            <span>${escapeHtml(name)}</span>
            <span class="series-ep">Ep ${escapeHtml(ep)}</span>
          </span>`
        )
        .join("");
    } else {
      seriesEl.innerHTML = `<span class="muted-note">Unavailable (check repo visibility / PAT)</span>`;
    }

    const recentEl = document.getElementById("recent-shorts-list");
    const records = Array.isArray(history?.records) ? history.records.slice(-5).reverse() : [];
    if (records.length === 0) {
      recentEl.innerHTML = `<li class="muted-note">No tracked records found.</li>`;
    } else {
      recentEl.innerHTML = records
        .map(
          (r) => `
          <li class="compact-item">
            <span class="compact-item-title" title="${escapeHtml(r.title || r.topic)}">${escapeHtml(r.title || r.topic)}</span>
            <span class="compact-item-meta">${escapeHtml(relativeTime(r.timestamp))}</span>
          </li>`
        )
        .join("");
    }
  }

  function renderEtfPanel({ portfolio, etfSummary }) {
    const owner = settings.owner;
    document.getElementById("etf-actions-link").href =
      `https://github.com/${encodeURIComponent(owner)}/etf-analyzer/actions`;

    const wrap = document.getElementById("etf-portfolio-wrap");
    const banner = document.getElementById("etf-workflow-note");

    const positions = portfolio && typeof portfolio === "object" ? Object.values(portfolio) : [];
    document.getElementById("etf-positions-count").textContent = String(positions.length);

    if (positions.length === 0) {
      document.getElementById("etf-total-value").textContent = "$0";
      document.getElementById("etf-total-pnl").textContent = "—";
      wrap.innerHTML = `<p class="muted-note">portfolio.json is empty (no open tracked positions on GitHub).</p>`;
    } else {
      let totalCost = 0;
      let totalValue = 0;
      const rows = positions
        .map((p) => {
          const entry = Number(p.entry_price || 0);
          const cur = Number(p.current_price || entry);
          const shares = Number(p.shares || 0);
          const cost = entry * shares;
          const val = cur * shares;
          const pnlDollar = val - cost;
          const pnlPct = cost > 0 ? (pnlDollar / cost) * 100 : 0;
          totalCost += cost;
          totalValue += val;
          const cls = pnlDollar >= 0 ? "pos-green" : "pos-red";
          const sign = pnlDollar >= 0 ? "+" : "";
          return `
            <tr>
              <td><strong>${escapeHtml(p.ticker)}</strong></td>
              <td>${shares.toFixed(2)}</td>
              <td>$${cur.toFixed(2)}</td>
              <td class="${cls}">${sign}${pnlPct.toFixed(1)}%</td>
            </tr>
          `;
        })
        .join("");

      const netPnl = totalValue - totalCost;
      const netPct = totalCost > 0 ? (netPnl / totalCost) * 100 : 0;
      const pnlEl = document.getElementById("etf-total-pnl");
      pnlEl.textContent = `${netPnl >= 0 ? "+" : ""}${netPct.toFixed(1)}%`;
      pnlEl.className = `kpi-val ${netPnl >= 0 ? "pos-green" : "pos-red"}`;
      document.getElementById("etf-total-value").textContent = `$${totalValue.toFixed(0)}`;

      wrap.innerHTML = `
        <table class="etf-table">
          <thead>
            <tr><th>Ticker</th><th>Shares</th><th>Price</th><th>P&amp;L</th></tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      `;
    }

    const run = etfSummary?.latestRun;
    if (run) {
      const badge = mapRunBadge(run);
      banner.innerHTML = `
        <span>Latest run: <strong>${escapeHtml(relativeTime(run.updated_at || run.created_at))}</strong></span>
        <a href="${escapeHtml(run.html_url)}" target="_blank" rel="noopener" class="status-badge ${badge.cls}">${escapeHtml(badge.text)} ↗</a>
      `;
    } else {
      banner.innerHTML = `<span>Daily ETF Analysis runs weekdays 07:00 Berlin</span><a href="https://github.com/${encodeURIComponent(owner)}/etf-analyzer/actions" target="_blank" rel="noopener" class="link-subtle">Open ↗</a>`;
    }
  }

  function updateDispatchButtons() {
    const hasToken = Boolean((settings.token || "").trim());
    document.getElementById("dispatch-shorts-btn").classList.toggle("hidden", !hasToken);
    document.getElementById("dispatch-etf-btn").classList.toggle("hidden", !hasToken);
  }

  async function triggerWorkflow(repo, workflowFile, inputs = {}) {
    if (!settings.token) {
      showToast("Add a GitHub PAT in Settings to trigger workflows.");
      return;
    }
    try {
      const res = await fetch(
        `https://api.github.com/repos/${encodeURIComponent(settings.owner)}/${encodeURIComponent(repo)}/actions/workflows/${workflowFile}/dispatches`,
        {
          method: "POST",
          headers: ghHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ ref: "main", inputs }),
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      showToast(`Triggered ${workflowFile} on ${repo}!`);
      setTimeout(() => syncGitHubData(true), 2500);
    } catch (err) {
      showToast(`Dispatch failed (${err.message}). Check PAT workflow permissions.`);
    }
  }

  async function syncGitHubData(force = false) {
    const syncPill = document.getElementById("sync-status");
    const syncLabel = document.getElementById("sync-label");
    const refreshBtn = document.getElementById("refresh-btn");

    const cached = readStorage(STORAGE_KEYS.CACHE, null);
    if (
      !force &&
      cached &&
      cached.owner === settings.owner &&
      JSON.stringify(cached.repos) === JSON.stringify(settings.repos) &&
      Date.now() - cached.fetchedAt < CACHE_TTL_MS
    ) {
      renderRepos(cached.repoSummaries);
      renderShortsPanel(cached.shortsData);
      renderEtfPanel({
        portfolio: cached.portfolio,
        etfSummary: cached.repoSummaries.find((r) => r.repo === "etf-analyzer"),
      });
      syncPill.className = "sync-pill";
      syncLabel.textContent = `Cached · ${relativeTime(new Date(cached.fetchedAt).toISOString())}`;
      return;
    }

    syncPill.className = "sync-pill syncing";
    syncLabel.textContent = "Syncing...";
    refreshBtn.classList.add("spinning");

    try {
      const repoList = settings.repos.filter(Boolean);
      const [repoSummaries, seriesRes, historyRes, affRes, portfolioRes] = await Promise.all([
        Promise.all(repoList.map((r) => fetchRepoSummary(settings.owner, r))),
        fetchRepoFileJson(settings.owner, "viral-shorts-generator", "assets/series_tracker.json").catch(() => null),
        fetchRepoFileJson(settings.owner, "viral-shorts-generator", "assets/history_tracker.json").catch(() => null),
        fetchRepoFileJson(settings.owner, "viral-shorts-generator", "assets/affiliate_offers.json").catch(() => null),
        fetchRepoFileJson(settings.owner, "etf-analyzer", "portfolio.json").catch(() => null),
      ]);

      const shortsData = { series: seriesRes, history: historyRes, affiliates: affRes };
      const etfSummary = repoSummaries.find((r) => r.repo === "etf-analyzer");

      renderRepos(repoSummaries);
      renderShortsPanel(shortsData);
      renderEtfPanel({ portfolio: portfolioRes, etfSummary });

      writeStorage(STORAGE_KEYS.CACHE, {
        owner: settings.owner,
        repos: settings.repos,
        fetchedAt: Date.now(),
        repoSummaries,
        shortsData,
        portfolio: portfolioRes,
      });

      const anyError = repoSummaries.some((r) => !r.ok);
      syncPill.className = anyError ? "sync-pill error" : "sync-pill";
      syncLabel.textContent = anyError ? "Partial sync" : "Synced";
    } catch (_) {
      syncPill.className = "sync-pill error";
      syncLabel.textContent = "Sync error";
    } finally {
      refreshBtn.classList.remove("spinning");
    }
  }

  // ---------- Settings Modal ----------
  function initSettingsModal() {
    const modal = document.getElementById("settings-modal");
    const form = document.getElementById("settings-form");

    document.getElementById("settings-btn").addEventListener("click", () => {
      document.getElementById("cfg-owner").value = settings.owner;
      document.getElementById("cfg-repos").value = settings.repos.join(", ");
      document.getElementById("cfg-token").value = settings.token || "";
      document.getElementById("cfg-name").value = settings.name || "";
      modal.showModal();
    });

    document.getElementById("close-settings-btn").addEventListener("click", () => modal.close());

    document.getElementById("reset-defaults-btn").addEventListener("click", () => {
      settings = { ...DEFAULT_SETTINGS };
      writeStorage(STORAGE_KEYS.SETTINGS, settings);
      localStorage.removeItem(STORAGE_KEYS.CACHE);
      updateDispatchButtons();
      updateClock();
      modal.close();
      syncGitHubData(true);
      showToast("Reset to defaults.");
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const owner = document.getElementById("cfg-owner").value.trim() || DEFAULT_SETTINGS.owner;
      const repos = document
        .getElementById("cfg-repos")
        .value.split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const token = document.getElementById("cfg-token").value.trim();
      const name = document.getElementById("cfg-name").value.trim();

      settings = {
        owner,
        repos: repos.length > 0 ? repos : DEFAULT_SETTINGS.repos,
        token,
        name,
      };
      writeStorage(STORAGE_KEYS.SETTINGS, settings);
      localStorage.removeItem(STORAGE_KEYS.CACHE);
      updateDispatchButtons();
      updateClock();
      modal.close();
      syncGitHubData(true);
      showToast("Settings saved & syncing.");
    });
  }

  // ---------- Keyboard Shortcuts ----------
  function initKeyboardShortcuts() {
    document.addEventListener("keydown", (e) => {
      const tag = document.activeElement?.tagName;
      const inInput = tag === "INPUT" || tag === "TEXTAREA";
      if (e.key === "/" && !inInput) {
        e.preventDefault();
        document.getElementById("search-input").focus();
      } else if ((e.key === "r" || e.key === "R") && !inInput && !e.ctrlKey && !e.metaKey) {
        syncGitHubData(true);
      }
    });
  }

  // ---------- Bootstrap ----------
  function init() {
    updateClock();
    setInterval(updateClock, 1000);

    initSearch();
    initTimer();
    renderShortcuts();
    initLauncherModal();
    initNotesAndTasks();
    initSettingsModal();
    initKeyboardShortcuts();
    updateDispatchButtons();

    document.getElementById("refresh-btn").addEventListener("click", () => syncGitHubData(true));
    document.getElementById("dispatch-shorts-btn").addEventListener("click", () =>
      triggerWorkflow("viral-shorts-generator", "daily_short.yml", { count: "1", privacy: "public" })
    );
    document.getElementById("dispatch-etf-btn").addEventListener("click", () =>
      triggerWorkflow("etf-analyzer", "daily-analysis.yml")
    );

    syncGitHubData(false);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
