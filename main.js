/* =========================================================
   MAIN — rendering, uploads, search, and small interactions.
   ========================================================= */

document.getElementById("footerYear").textContent = new Date().getFullYear();

/* ---------- ambient embers ---------- */
(function emitEmbers() {
  const field = document.getElementById("emberField");
  const count = window.innerWidth < 700 ? 10 : 20;
  for (let i = 0; i < count; i++) {
    const e = document.createElement("div");
    e.className = "ember";
    const size = 3 + Math.random() * 6;
    e.style.width = size + "px";
    e.style.height = size + "px";
    e.style.left = Math.random() * 100 + "vw";
    e.style.animationDuration = 6 + Math.random() * 10 + "s";
    e.style.animationDelay = Math.random() * 10 + "s";
    field.appendChild(e);
  }
})();

/* ---------- scroll reveal ---------- */
const revealObserver = new IntersectionObserver(entries => {
  entries.forEach(entry => { if (entry.isIntersecting) entry.target.classList.add("in-view"); });
}, { threshold: 0.15 });
document.querySelectorAll(".reveal").forEach(el => revealObserver.observe(el));

/* ---------- mobile nav ---------- */
const nav = document.getElementById("mainNav");
document.getElementById("navBurger").addEventListener("click", () => nav.classList.toggle("open"));
nav.querySelectorAll("a").forEach(a => a.addEventListener("click", () => nav.classList.remove("open")));

/* ---------- visit tracking (once per browser session) ---------- */
DataStore.registerVisitIfNewSession();

/* ---------- next service / live-now badge ---------- */
(function nextServiceBadge() {
  const el = document.getElementById("nextServiceBadge");
  if (!el) return;
  // 0=Sun ... 4=Thu. Both services run 4:00 PM–6:00 PM local time.
  const SCHEDULE = [
    { day: 0, label: "Sunday Worship" },
    { day: 4, label: "Thursday Prayer" }
  ];
  const now = new Date();
  const todayMatch = SCHEDULE.find(s => s.day === now.getDay());
  const startsAt = new Date(now); startsAt.setHours(16, 0, 0, 0);
  const endsAt = new Date(now); endsAt.setHours(18, 0, 0, 0);

  if (todayMatch && now >= startsAt && now <= endsAt) {
    el.textContent = `🔴 Live now — ${todayMatch.label}`;
    el.classList.add("live");
    return;
  }

  let best = null;
  for (let i = 0; i < 8; i++) {
    const d = new Date(now); d.setDate(now.getDate() + i); d.setHours(16, 0, 0, 0);
    const match = SCHEDULE.find(s => s.day === d.getDay());
    if (match && d > now) { best = { date: d, label: match.label }; break; }
  }
  if (best) {
    const days = Math.round((best.date - now) / 86400000);
    const when = days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
    el.textContent = `Next: ${best.label}, ${when} at 4:00 PM`;
  }
})();

/* ---------- back to top ---------- */
(function backToTop() {
  const btn = document.getElementById("backToTop");
  window.addEventListener("scroll", () => {
    btn.classList.toggle("hidden", window.scrollY < 500);
  });
  btn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
})();

/* ============ SERMONS ============ */
let allSermons = [];

async function renderSermons() {
  const grid = document.getElementById("sermonGrid");
  const empty = document.getElementById("sermonEmpty");
  try {
    allSermons = await DataStore.listSermons();
  } catch (err) {
    console.error("[Covenant Fellowship] Failed to load sermons:", err);
    empty.classList.add("hidden");
    grid.innerHTML = `<p class="empty-state">⚠️ Couldn't load sermons${IS_SUPABASE_CONFIGURED ? " from Supabase" : ""}: ${escapeHTML(err.message || "unknown error")}.${IS_SUPABASE_CONFIGURED ? " Check that your \"sermons\" table and its RLS policies are set up — see README.md." : ""}</p>`;
    return;
  }
  applySermonFilter();
}

function applySermonFilter() {
  const q = document.getElementById("sermonSearch").value.trim().toLowerCase();
  const filtered = !q ? allSermons : allSermons.filter(s =>
    (s.title || "").toLowerCase().includes(q) ||
    (s.preacher || "").toLowerCase().includes(q) ||
    (s.tags || "").toLowerCase().includes(q)
  );
  const grid = document.getElementById("sermonGrid");
  const empty = document.getElementById("sermonEmpty");
  grid.innerHTML = "";
  empty.classList.toggle("hidden", filtered.length > 0);

  filtered.forEach(s => {
    const card = document.createElement("div");
    card.className = "item-card reveal in-view";
    const tags = (s.tags || "").split(",").map(t => t.trim()).filter(Boolean);
    card.innerHTML = `
      <h3>${escapeHTML(s.title)}</h3>
      <p class="item-meta">${escapeHTML(s.preacher)} · ${new Date(s.created_at).toLocaleDateString()}</p>
      <div class="item-tags">${tags.map(t => `<span class="tag">${escapeHTML(t)}</span>`).join("")}</div>
      ${s.audio_url ? `<audio class="item-audio" controls preload="none" src="${s.audio_url}"></audio>` : ""}
      <div class="item-actions">
        ${s.pdf_url ? `<a href="${s.pdf_url}" download target="_blank" rel="noopener">⬇ Text (PDF)</a>` : ""}
        ${s.audio_url ? `<a href="${s.audio_url}" download target="_blank" rel="noopener">⬇ Audio (MP3)</a>` : ""}
        <button class="danger admin-only ${AdminState.isUnlocked ? "" : "hidden"}" data-delete-sermon="${s.id}">Delete</button>
      </div>
    `;
    grid.appendChild(card);
  });

  grid.querySelectorAll("[data-delete-sermon]").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (!confirm("Delete this sermon permanently?")) return;
      const sermon = allSermons.find(s => s.id === btn.dataset.deleteSermon);
      try {
        await DataStore.deleteSermon(sermon);
        renderSermons();
      } catch (err) {
        alert("Couldn't delete this sermon: " + (err.message || "unknown error"));
      }
    });
  });
}

document.getElementById("sermonSearch").addEventListener("input", applySermonFilter);
document.getElementById("uploadSermonBtn").addEventListener("click", () => openModal("uploadSermonModal"));

document.getElementById("uploadSermonForm").addEventListener("submit", async e => {
  e.preventDefault();
  const errorEl = document.getElementById("uploadSermonError");
  const submitBtn = document.getElementById("uploadSermonSubmit");
  errorEl.classList.add("hidden");

  const title = document.getElementById("sermonTitle").value.trim();
  const preacher = document.getElementById("sermonPreacher").value.trim();
  const tags = document.getElementById("sermonTags").value.trim();
  const pdfFile = document.getElementById("sermonPdfFile").files[0];
  const audioFile = document.getElementById("sermonAudioFile").files[0];

  if (!pdfFile && !audioFile) {
    errorEl.textContent = "Please attach at least a PDF or an MP3 file.";
    errorEl.classList.remove("hidden");
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Uploading…";
  try {
    const sermon = { title, preacher, tags };
    if (pdfFile) {
      const up = await DataStore.uploadFile(BUCKETS.sermonTexts, pdfFile);
      sermon.pdf_path = up.path; sermon.pdf_url = up.url;
    }
    if (audioFile) {
      const up = await DataStore.uploadFile(BUCKETS.sermonAudio, audioFile);
      sermon.audio_path = up.path; sermon.audio_url = up.url;
    }
    await DataStore.addSermon(sermon);
    e.target.reset();
    closeModal("uploadSermonModal");
    renderSermons();
  } catch (err) {
    errorEl.textContent = err.message || "Upload failed. Please try again.";
    errorEl.classList.remove("hidden");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Upload Sermon";
  }
});

/* ============ BOOKS ============ */
let allBooks = [];

async function renderBooks() {
  const grid = document.getElementById("bookGrid");
  const empty = document.getElementById("bookEmpty");
  try {
    allBooks = await DataStore.listBooks();
  } catch (err) {
    console.error("[Covenant Fellowship] Failed to load books:", err);
    empty.classList.add("hidden");
    grid.innerHTML = `<p class="empty-state">⚠️ Couldn't load books${IS_SUPABASE_CONFIGURED ? " from Supabase" : ""}: ${escapeHTML(err.message || "unknown error")}.${IS_SUPABASE_CONFIGURED ? " Check that your \"books\" table and its RLS policies are set up — see README.md." : ""}</p>`;
    return;
  }
  grid.innerHTML = "";
  empty.classList.toggle("hidden", allBooks.length > 0);

  allBooks.forEach(b => {
    const card = document.createElement("div");
    card.className = "item-card reveal in-view";
    card.innerHTML = `
      <h3>${escapeHTML(b.title)}</h3>
      <p class="item-meta">by ${escapeHTML(b.author)}</p>
      <div class="item-actions">
        <a href="${b.pdf_url}" download target="_blank" rel="noopener">⬇ Download (PDF)</a>
        <button class="danger admin-only ${AdminState.isUnlocked ? "" : "hidden"}" data-delete-book="${b.id}">Delete</button>
      </div>
    `;
    grid.appendChild(card);
  });

  grid.querySelectorAll("[data-delete-book]").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (!confirm("Delete this book permanently?")) return;
      const book = allBooks.find(b => b.id === btn.dataset.deleteBook);
      try {
        await DataStore.deleteBook(book);
        renderBooks();
      } catch (err) {
        alert("Couldn't delete this book: " + (err.message || "unknown error"));
      }
    });
  });
}

document.getElementById("uploadBookBtn").addEventListener("click", () => openModal("uploadBookModal"));

document.getElementById("uploadBookForm").addEventListener("submit", async e => {
  e.preventDefault();
  const errorEl = document.getElementById("uploadBookError");
  const submitBtn = document.getElementById("uploadBookSubmit");
  errorEl.classList.add("hidden");

  const title = document.getElementById("bookTitle").value.trim();
  const author = document.getElementById("bookAuthor").value.trim();
  const pdfFile = document.getElementById("bookPdfFile").files[0];

  submitBtn.disabled = true;
  submitBtn.textContent = "Uploading…";
  try {
    const up = await DataStore.uploadFile(BUCKETS.books, pdfFile);
    await DataStore.addBook({ title, author, pdf_path: up.path, pdf_url: up.url });
    e.target.reset();
    closeModal("uploadBookModal");
    renderBooks();
  } catch (err) {
    errorEl.textContent = err.message || "Upload failed. Please try again.";
    errorEl.classList.remove("hidden");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "Upload Book";
  }
});

/* ============ TEAM (static — no database, always visible) ============ */
// Edit this array directly to update the team shown on the site.
// No Supabase, no admin login required — it's plain HTML/CSS/JS baked
// into the page, so every visitor sees it immediately.
const TEAM_MEMBERS = [
  { role: "Leader",                         name: "Samuel Olanrewaju",   initials: "SO" },
  { role: "Assistant Leader",               name: "Alonge Praise",  initials: "AP" },
  { role: "Media Head",                     name: "Alagbe Akinsowon",   initials: "AA" },
  { role: "Cook",                           name: "Alonge Grace",     initials: "AG" },
  { role: "Prayer & Intercession Manager",  name: "Alagbe Akinsowon",   initials: "AA"  },
  { role: "Evangelist",                     name: "Brother Richard",       initials: "BR" },
  { role: "Outreach Manager",               name: "Brother Similoluwa",     initials: "BS" }
];

function renderTeam() {
  const grid = document.getElementById("teamGrid");
  if (!grid) return;
  grid.innerHTML = "";
  TEAM_MEMBERS.forEach(member => {
    const card = document.createElement("div");
    card.className = "team-card reveal in-view";
    card.innerHTML = `
      <div class="team-photo">${escapeHTML(member.initials)}</div>
      <h3>${escapeHTML(member.name)}</h3>
      <p class="team-role">${escapeHTML(member.role)}</p>
    `;
    grid.appendChild(card);
  });
}

function escapeHTML(str) {
  const div = document.createElement("div");
  div.textContent = str ?? "";
  return div.innerHTML;
}

/* ---------- initial render ---------- */
renderSermons();
renderBooks();
renderTeam();
