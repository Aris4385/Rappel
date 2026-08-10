const OFFSETS = [1, 3, 7, 16, 30];
const STORAGE_KEY = "srs-lessons";

function todayISO() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

function addDays(iso, n) {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function daysBetween(a, b) {
  const A = new Date(a + "T00:00:00");
  const B = new Date(b + "T00:00:00");
  return Math.round((B - A) / 86400000);
}

function formatFR(iso) {
  const d = new Date(iso + "T00:00:00");
  return d.toLocaleDateString("fr-FR", { day: "2-digit", month: "short" });
}

function uid() {
  return (crypto.randomUUID && crypto.randomUUID()) ||
    "id-" + Date.now() + "-" + Math.random().toString(16).slice(2);
}

function makeLesson(title, subject, dateLearned) {
  return {
    id: uid(),
    title,
    subject,
    dateLearned,
    checkpoints: OFFSETS.map((offset) => ({
      offset,
      dueDate: addDays(dateLearned, offset),
      done: false,
      doneDate: null,
    })),
  };
}

function loadLessons() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error("Erreur de lecture du stockage", e);
    return [];
  }
}

function saveLessons(lessons) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lessons));
  } catch (e) {
    console.error("Erreur de sauvegarde", e);
  }
}

function lessonStatus(lesson, today) {
  const next = lesson.checkpoints.find((c) => !c.done);
  if (!next) return { kind: "complete" };
  const delta = daysBetween(today, next.dueDate);
  if (delta <= 0) return { kind: "due", checkpoint: next, lateBy: -delta };
  return { kind: "upcoming", checkpoint: next, inDays: delta };
}

function statusRank(status) {
  if (status.kind === "due") return 0 - status.lateBy;
  if (status.kind === "upcoming") return 1000 + status.inDays;
  return 100000;
}

let lessons = loadLessons();

const els = {
  title: document.getElementById("title"),
  subject: document.getElementById("subject"),
  dateLearned: document.getElementById("dateLearned"),
  addBtn: document.getElementById("add-btn"),
  grid: document.getElementById("grid"),
  empty: document.getElementById("empty"),
  dueBanner: document.getElementById("due-banner"),
  dueCount: document.getElementById("due-count"),
};

els.dateLearned.value = todayISO();
els.dateLearned.max = todayISO();

function addLesson() {
  const title = els.title.value.trim();
  const subject = els.subject.value.trim() || "Général";
  const dateLearned = els.dateLearned.value || todayISO();
  if (!title) return;
  lessons.unshift(makeLesson(title, subject, dateLearned));
  saveLessons(lessons);
  els.title.value = "";
  els.subject.value = "";
  els.dateLearned.value = todayISO();
  render();
}

function deleteLesson(id) {
  lessons = lessons.filter((l) => l.id !== id);
  saveLessons(lessons);
  render();
}

function markReviewed(lessonId, offset, stubEl) {
  const stampAnim = document.createElement("span");
  stampAnim.className = "stamp-anim";
  stampAnim.textContent = "RÉVISÉ";
  stubEl.appendChild(stampAnim);

  setTimeout(() => {
    const lesson = lessons.find((l) => l.id === lessonId);
    if (lesson) {
      const cp = lesson.checkpoints.find((c) => c.offset === offset);
      if (cp) {
        cp.done = true;
        cp.doneDate = todayISO();
      }
      saveLessons(lessons);
    }
    render();
  }, 480);
}

function render() {
  const today = todayISO();
  const sorted = [...lessons].sort(
    (a, b) => statusRank(lessonStatus(a, today)) - statusRank(lessonStatus(b, today))
  );
  const dueCount = lessons.filter((l) => lessonStatus(l, today).kind === "due").length;

  els.dueBanner.classList.toggle("show", dueCount > 0);
  els.dueCount.textContent = dueCount;

  els.empty.classList.toggle("show", lessons.length === 0);
  els.grid.innerHTML = "";

  sorted.forEach((lesson) => {
    const status = lessonStatus(lesson, today);
    const card = document.createElement("div");
    card.className = "card" + (status.kind === "due" ? " due" : status.kind === "complete" ? " complete" : "");

    const topRow = document.createElement("div");
    topRow.className = "card-top-row";
    topRow.innerHTML = `
      <div>
        <div class="card-subject">${escapeHtml(lesson.subject)}</div>
        <div class="card-title">${escapeHtml(lesson.title)}</div>
      </div>
    `;
    const delBtn = document.createElement("button");
    delBtn.className = "delete-btn";
    delBtn.setAttribute("aria-label", "Supprimer la fiche");
    delBtn.textContent = "✕";
    delBtn.addEventListener("click", () => deleteLesson(lesson.id));
    topRow.appendChild(delBtn);
    card.appendChild(topRow);

    const meta = document.createElement("div");
    meta.className = "card-meta";
    meta.textContent = "Appris le " + formatFR(lesson.dateLearned);
    card.appendChild(meta);

    const stubRow = document.createElement("div");
    stubRow.className = "stub-row";
    lesson.checkpoints.forEach((c) => {
      const stub = document.createElement("div");
      let cls = "stub";
      const isNext = !c.done && status.checkpoint && status.checkpoint.offset === c.offset;
      if (c.done) cls += " done";
      else if (isNext && status.kind === "due") cls += " due-next";
      else if (isNext && status.kind === "upcoming" && status.inDays <= 1) cls += " soon-next";
      stub.className = cls;
      stub.innerHTML = `
        <span class="stub-label">J+${c.offset}</span>
        <span class="stub-date">${formatFR(c.dueDate)}</span>
        ${c.done ? '<span class="stamp-mark">✓</span>' : ""}
      `;
      stubRow.appendChild(stub);
    });
    card.appendChild(stubRow);

    const footer = document.createElement("div");
    if (status.kind === "complete") {
      footer.innerHTML = `<span class="footer-text complete">Cycle terminé — bien ancré ✓</span>`;
    } else if (status.kind === "upcoming") {
      footer.innerHTML = `<span class="footer-text">Prochaine révision dans ${status.inDays} jour${status.inDays > 1 ? "s" : ""} (J+${status.checkpoint.offset})</span>`;
    } else if (status.kind === "due") {
      const btn = document.createElement("button");
      btn.className = "review-btn";
      btn.textContent = `Marquer révisé — J+${status.checkpoint.offset}`;
      btn.addEventListener("click", () => {
        const targetStub = [...stubRow.children].find(
          (s) => s.querySelector(".stub-label").textContent === `J+${status.checkpoint.offset}`
        );
        markReviewed(lesson.id, status.checkpoint.offset, targetStub || stubRow);
      });
      footer.appendChild(btn);
    }
    card.appendChild(footer);

    els.grid.appendChild(card);
  });
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

els.addBtn.addEventListener("click", addLesson);
[els.title, els.subject].forEach((el) =>
  el.addEventListener("keydown", (e) => {
    if (e.key === "Enter") addLesson();
  })
);

render();

// Enregistrement du service worker pour le mode hors-ligne
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch((err) => {
      console.error("Échec de l'enregistrement du service worker", err);
    });
  });
}

// Bannière d'installation (Android/Chrome)
let deferredPrompt = null;
const installBanner = document.getElementById("install-banner");
const installBtn = document.getElementById("install-btn");

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  installBanner.classList.add("show");
});

installBtn.addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  installBanner.classList.remove("show");
});

window.addEventListener("appinstalled", () => {
  installBanner.classList.remove("show");
});
