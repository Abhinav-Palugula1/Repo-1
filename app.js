const plannerSlots = [
  "Morning (6am - 9am)",
  "Late Morning (9am - 12pm)",
  "Afternoon (12pm - 3pm)",
  "Evening (3pm - 6pm)",
  "Night (7pm - 10pm)",
];
const plannerDays = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

const state = {
  chapters: [],
  tests: [],
  planner: {},
  googleConnected: false,
  demoMode: false,
};

const demoData = {
  chapters: [
    {
      _id: "demo-1",
      subject: "Physics",
      chapter: "Rotational Motion",
      status: "In progress",
      confidence: 3,
      targetDate: new Date(Date.now() + 5 * 86400000).toISOString().split("T")[0],
      notes: "Revise torque formulas and rolling motion problems.",
    },
    {
      _id: "demo-2",
      subject: "Chemistry",
      chapter: "Electrochemistry",
      status: "Not started",
      confidence: 2,
      targetDate: new Date(Date.now() + 10 * 86400000).toISOString().split("T")[0],
      notes: "Create summary sheet of Nernst equation.",
    },
  ],
  tests: [
    {
      _id: "demo-test-1",
      name: "JEE Main Mock 2",
      date: new Date(Date.now() - 7 * 86400000).toISOString().split("T")[0],
      focus: "Full syllabus",
      score: 152,
      maxScore: 300,
      accuracy: 62,
      notes: "Need to improve chemistry speed.",
    },
  ],
  planner: {},
};

const elements = {
  tabs: document.querySelectorAll(".tab"),
  panels: document.querySelectorAll(".tab-panel"),
  chapterTable: document.getElementById("chapter-table"),
  chapterForm: document.getElementById("chapter-form"),
  addChapter: document.getElementById("add-chapter"),
  cancelChapter: document.getElementById("cancel-chapter"),
  testTable: document.getElementById("test-table"),
  testForm: document.getElementById("test-form"),
  addTest: document.getElementById("add-test"),
  cancelTest: document.getElementById("cancel-test"),
  plannerGrid: document.getElementById("planner-grid"),
  summaryTotal: document.getElementById("summary-total"),
  summaryCompleted: document.getElementById("summary-completed"),
  summaryAverage: document.getElementById("summary-average"),
  summaryTargets: document.getElementById("summary-targets"),
  resetData: document.getElementById("reset-data"),
  exportData: document.getElementById("export-data"),
  importData: document.getElementById("import-data"),
  clearPlanner: document.getElementById("clear-planner"),
  googleConnect: document.getElementById("google-connect"),
  googleSync: document.getElementById("google-sync"),
  googleStatus: document.getElementById("google-status"),
};

async function apiFetch(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!response.ok) {
    const message = await response.json().catch(() => ({}));
    throw new Error(message.message || "Request failed");
  }
  if (response.status === 204) return null;
  return response.json();
}

function ensureLive() {
  if (!state.demoMode) return true;
  alert("Live backend is unavailable. Start the server to enable edits.");
  return false;
}

async function loadData() {
  try {
    const data = await apiFetch("/api/bootstrap");
    state.chapters = data.chapters || [];
    state.tests = data.tests || [];
    state.planner = data.planner || {};
    state.demoMode = false;
  } catch (error) {
    state.chapters = demoData.chapters;
    state.tests = demoData.tests;
    state.planner = demoData.planner;
    state.demoMode = true;
  }
}

async function loadGoogleStatus() {
  try {
    const status = await apiFetch("/api/google/status");
    state.googleConnected = status.connected;
  } catch (error) {
    state.googleConnected = false;
  }
  renderGoogleStatus();
}

function renderGoogleStatus() {
  elements.googleStatus.textContent = state.googleConnected
    ? "Connected to Google Calendar"
    : "Not connected";
  elements.googleStatus.className = state.googleConnected ? "badge completed" : "badge not-started";
}

function setActiveTab(targetId) {
  elements.tabs.forEach((tab) => {
    const isActive = tab.dataset.tab === targetId;
    tab.classList.toggle("active", isActive);
    tab.setAttribute("aria-selected", String(isActive));
  });
  elements.panels.forEach((panel) => {
    panel.classList.toggle("active", panel.id === targetId);
  });
}

function renderChapters() {
  elements.chapterTable.innerHTML = "";
  state.chapters.forEach((chapter) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${chapter.subject}</td>
      <td>${chapter.chapter}</td>
      <td>${renderStatusBadge(chapter.status)}</td>
      <td>${chapter.confidence}</td>
      <td>${chapter.targetDate || "-"}</td>
      <td>${chapter.notes || "-"}</td>
      <td>
        <div class="action-group">
          <button data-action="edit" data-id="${chapter._id}">Edit</button>
          <button data-action="delete" data-id="${chapter._id}">Delete</button>
        </div>
      </td>
    `;
    elements.chapterTable.appendChild(row);
  });
  updatePlannerOptions();
  updateSummary();
}

function renderStatusBadge(status) {
  const normalized = status.toLowerCase().replace(" ", "-");
  return `<span class="badge ${normalized}">${status}</span>`;
}

function renderTests() {
  elements.testTable.innerHTML = "";
  state.tests.forEach((test) => {
    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${test.date}</td>
      <td>${test.name}</td>
      <td>${test.focus}</td>
      <td>${test.score} / ${test.maxScore}</td>
      <td>${test.accuracy}%</td>
      <td>${test.notes || "-"}</td>
      <td>
        <div class="action-group">
          <button data-action="edit" data-id="${test._id}">Edit</button>
          <button data-action="delete" data-id="${test._id}">Delete</button>
        </div>
      </td>
    `;
    elements.testTable.appendChild(row);
  });
  updateSummary();
}

function renderPlanner() {
  elements.plannerGrid.innerHTML = "";
  plannerDays.forEach((day) => {
    const card = document.createElement("div");
    card.className = "planner-card";
    card.innerHTML = `<h3>${day}</h3>`;

    plannerSlots.forEach((slot) => {
      const slotId = `${day}-${slot}`;
      const entry = state.planner[slotId] || { chapterId: "", notes: "" };
      const slotWrapper = document.createElement("div");
      slotWrapper.className = "slot";
      slotWrapper.innerHTML = `
        <label>${slot}</label>
        <select data-slot="${slotId}">
          ${renderChapterOptions(entry.chapterId)}
        </select>
        <textarea data-note="${slotId}" rows="2" placeholder="Slot notes">${
          entry.notes || ""
        }</textarea>
      `;
      card.appendChild(slotWrapper);
    });

    elements.plannerGrid.appendChild(card);
  });
}

function renderChapterOptions(selectedId) {
  const options = [`<option value="">Unassigned</option>`];
  state.chapters.forEach((chapter) => {
    const label = `${chapter.subject} · ${chapter.chapter}`;
    const selected = chapter._id === selectedId ? "selected" : "";
    options.push(`<option value="${chapter._id}" ${selected}>${label}</option>`);
  });
  return options.join("");
}

function updatePlannerOptions() {
  document.querySelectorAll(".planner-grid select").forEach((select) => {
    const selected = select.value;
    select.innerHTML = renderChapterOptions(selected);
  });
}

function updateSummary() {
  elements.summaryTotal.textContent = state.chapters.length;
  const completed = state.chapters.filter((chapter) => chapter.status === "Completed");
  elements.summaryCompleted.textContent = completed.length;
  const average = state.tests.length
    ? Math.round(
        state.tests.reduce((sum, test) => sum + Number(test.score || 0), 0) /
          state.tests.length
      )
    : 0;
  elements.summaryAverage.textContent = average;
  const upcoming = state.chapters.filter((chapter) => {
    if (!chapter.targetDate) return false;
    const target = new Date(chapter.targetDate);
    const diff = (target - new Date()) / (1000 * 60 * 60 * 24);
    return diff >= 0 && diff <= 7;
  });
  elements.summaryTargets.textContent = upcoming.length;
}

function resetChapterForm() {
  elements.chapterForm.reset();
  document.getElementById("chapter-id").value = "";
  elements.chapterForm.scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetTestForm() {
  elements.testForm.reset();
  document.getElementById("test-id").value = "";
  elements.testForm.scrollIntoView({ behavior: "smooth", block: "start" });
}

async function handleChapterSubmit(event) {
  event.preventDefault();
  if (!ensureLive()) return;
  const id = document.getElementById("chapter-id").value;
  const payload = {
    subject: document.getElementById("chapter-subject").value,
    chapter: document.getElementById("chapter-name").value.trim(),
    status: document.getElementById("chapter-status").value,
    confidence: Number(document.getElementById("chapter-confidence").value),
    targetDate: document.getElementById("chapter-target").value,
    notes: document.getElementById("chapter-notes").value.trim(),
  };

  if (id) {
    await apiFetch(`/api/chapters/${id}`, { method: "PUT", body: JSON.stringify(payload) });
  } else {
    await apiFetch("/api/chapters", { method: "POST", body: JSON.stringify(payload) });
  }
  await refreshData();
  resetChapterForm();
}

async function handleTestSubmit(event) {
  event.preventDefault();
  if (!ensureLive()) return;
  const id = document.getElementById("test-id").value;
  const payload = {
    name: document.getElementById("test-name").value.trim(),
    date: document.getElementById("test-date").value,
    focus: document.getElementById("test-focus").value,
    score: Number(document.getElementById("test-score").value),
    maxScore: Number(document.getElementById("test-max").value),
    accuracy: Number(document.getElementById("test-accuracy").value),
    notes: document.getElementById("test-notes").value.trim(),
  };

  if (id) {
    await apiFetch(`/api/tests/${id}`, { method: "PUT", body: JSON.stringify(payload) });
  } else {
    await apiFetch("/api/tests", { method: "POST", body: JSON.stringify(payload) });
  }
  await refreshData();
  resetTestForm();
}

function handleChapterTableClick(event) {
  const action = event.target.dataset.action;
  if (!action) return;
  const id = event.target.dataset.id;
  const chapter = state.chapters.find((item) => item._id === id);
  if (!chapter) return;

  if (action === "edit") {
    document.getElementById("chapter-id").value = chapter._id;
    document.getElementById("chapter-subject").value = chapter.subject;
    document.getElementById("chapter-name").value = chapter.chapter;
    document.getElementById("chapter-status").value = chapter.status;
    document.getElementById("chapter-confidence").value = chapter.confidence;
    document.getElementById("chapter-target").value = chapter.targetDate;
    document.getElementById("chapter-notes").value = chapter.notes;
    elements.chapterForm.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (action === "delete") {
    if (!ensureLive()) return;
    apiFetch(`/api/chapters/${id}`, { method: "DELETE" }).then(refreshData);
  }
}

function handleTestTableClick(event) {
  const action = event.target.dataset.action;
  if (!action) return;
  const id = event.target.dataset.id;
  const test = state.tests.find((item) => item._id === id);
  if (!test) return;

  if (action === "edit") {
    document.getElementById("test-id").value = test._id;
    document.getElementById("test-name").value = test.name;
    document.getElementById("test-date").value = test.date;
    document.getElementById("test-focus").value = test.focus;
    document.getElementById("test-score").value = test.score;
    document.getElementById("test-max").value = test.maxScore;
    document.getElementById("test-accuracy").value = test.accuracy;
    document.getElementById("test-notes").value = test.notes;
    elements.testForm.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (action === "delete") {
    if (!ensureLive()) return;
    apiFetch(`/api/tests/${id}`, { method: "DELETE" }).then(refreshData);
  }
}

async function handlePlannerChange(event) {
  const slotId = event.target.dataset.slot;
  const noteId = event.target.dataset.note;
  if (!slotId && !noteId) return;
  if (!ensureLive()) return;

  if (slotId) {
    const existing = state.planner[slotId] || { notes: "" };
    state.planner[slotId] = { ...existing, chapterId: event.target.value };
  }

  if (noteId) {
    const existing = state.planner[noteId] || { chapterId: "" };
    state.planner[noteId] = { ...existing, notes: event.target.value };
  }

  await apiFetch("/api/planner", { method: "PUT", body: JSON.stringify(state.planner) });
}

function exportData() {
  const data = {
    chapters: state.chapters,
    tests: state.tests,
    planner: state.planner,
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "jee-universe-data.json";
  link.click();
  URL.revokeObjectURL(url);
}

async function importData(event) {
  const file = event.target.files[0];
  if (!file) return;
  if (!ensureLive()) return;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const parsed = JSON.parse(reader.result);
      if (!parsed.chapters || !parsed.tests || !parsed.planner) {
        throw new Error("Missing keys");
      }
      await Promise.all(
        parsed.chapters.map((chapter) => apiFetch("/api/chapters", { method: "POST", body: JSON.stringify(chapter) }))
      );
      await Promise.all(
        parsed.tests.map((test) => apiFetch("/api/tests", { method: "POST", body: JSON.stringify(test) }))
      );
      await apiFetch("/api/planner", { method: "PUT", body: JSON.stringify(parsed.planner) });
      await refreshData();
    } catch (error) {
      alert("Invalid JSON file. Please upload a valid export.");
    }
  };
  reader.readAsText(file);
}

async function clearPlanner() {
  if (!ensureLive()) return;
  state.planner = {};
  await apiFetch("/api/planner", { method: "PUT", body: JSON.stringify(state.planner) });
  renderPlanner();
}

async function resetData() {
  if (!ensureLive()) return;
  await Promise.all(
    state.chapters.map((chapter) => apiFetch(`/api/chapters/${chapter._id}`, { method: "DELETE" }))
  );
  await Promise.all(
    state.tests.map((test) => apiFetch(`/api/tests/${test._id}`, { method: "DELETE" }))
  );
  await clearPlanner();
  await refreshData();
}

async function connectGoogleCalendar() {
  if (!ensureLive()) return;
  try {
    const response = await apiFetch("/api/google/auth-url");
    window.location.href = response.url;
  } catch (error) {
    alert(error.message);
  }
}

async function syncGoogleCalendar() {
  if (!state.googleConnected || !ensureLive()) return;
  try {
    const planner = await apiFetch("/api/google/sync", { method: "POST" });
    state.planner = planner;
    renderPlanner();
    await loadGoogleStatus();
  } catch (error) {
    alert(error.message);
  }
}

async function refreshData() {
  await loadData();
  renderChapters();
  renderTests();
  renderPlanner();
}

function bindEvents() {
  elements.tabs.forEach((tab) => {
    tab.addEventListener("click", () => setActiveTab(tab.dataset.tab));
  });
  elements.chapterForm.addEventListener("submit", handleChapterSubmit);
  elements.testForm.addEventListener("submit", handleTestSubmit);
  elements.chapterTable.addEventListener("click", handleChapterTableClick);
  elements.testTable.addEventListener("click", handleTestTableClick);
  elements.addChapter.addEventListener("click", resetChapterForm);
  elements.addTest.addEventListener("click", resetTestForm);
  elements.cancelChapter.addEventListener("click", resetChapterForm);
  elements.cancelTest.addEventListener("click", resetTestForm);
  elements.plannerGrid.addEventListener("change", handlePlannerChange);
  elements.plannerGrid.addEventListener("input", handlePlannerChange);
  elements.resetData.addEventListener("click", resetData);
  elements.exportData.addEventListener("click", exportData);
  elements.importData.addEventListener("change", importData);
  elements.clearPlanner.addEventListener("click", clearPlanner);
  elements.googleConnect.addEventListener("click", connectGoogleCalendar);
  elements.googleSync.addEventListener("click", syncGoogleCalendar);
}

async function init() {
  await refreshData();
  await loadGoogleStatus();
  bindEvents();
  setInterval(syncGoogleCalendar, 5 * 60 * 1000);
}

init();
