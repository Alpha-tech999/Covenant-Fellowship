/* =========================================================
   ADMIN — dual-mode authentication.

   • If Supabase is configured (js/supabase-client.js), admin
     unlock uses REAL Supabase Auth (email + password) and the
     database/storage RLS policies from README.md are what
     actually block everyone else — not just the UI. This is
     the recommended, secure mode.

   • If Supabase is NOT configured yet, the site falls back to
     the simple local password gate (default "1234", changeable),
     matching the original request — but as noted in the README,
     that mode only hides/shows buttons and isn't real security.
   ========================================================= */

const AdminState = {
  isUnlocked: false,
  PASSWORD_KEY: "cf_admin_password_hash",
  SESSION_KEY: "cf_admin_session",

  // ---------- local demo-mode password (fallback only) ----------
  async hash(text) {
    const enc = new TextEncoder().encode(text);
    const buf = await crypto.subtle.digest("SHA-256", enc);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  },
  async getStoredHash() {
    let h = localStorage.getItem(this.PASSWORD_KEY);
    if (!h) {
      h = await this.hash("1234"); // default password
      localStorage.setItem(this.PASSWORD_KEY, h);
    }
    return h;
  },
  async verifyLocal(password) {
    return (await this.hash(password)) === (await this.getStoredHash());
  },
  async setLocalPassword(newPassword) {
    localStorage.setItem(this.PASSWORD_KEY, await this.hash(newPassword));
  },

  // ---------- unified login entry point ----------
  async login(email, password) {
    if (IS_SUPABASE_CONFIGURED) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      if (error || !data.session) throw new Error(error ? error.message : "Sign-in failed.");
      this.unlock();
      return true;
    }
    const ok = await this.verifyLocal(password);
    if (!ok) throw new Error("Incorrect password.");
    this.unlock();
    return true;
  },

  async logout() {
    if (IS_SUPABASE_CONFIGURED && sb) {
      try { await sb.auth.signOut(); } catch (e) { /* ignore */ }
    }
    this.lock();
  },

  async changePassword(newPassword) {
    if (IS_SUPABASE_CONFIGURED) {
      const { error } = await sb.auth.updateUser({ password: newPassword });
      if (error) throw new Error(error.message);
    } else {
      await this.setLocalPassword(newPassword);
    }
  },

  unlock() {
    this.isUnlocked = true;
    sessionStorage.setItem(this.SESSION_KEY, "1");
    document.querySelectorAll(".admin-only").forEach(el => el.classList.remove("hidden"));
    document.getElementById("adminBadge").classList.remove("hidden");
    document.body.classList.add("admin-unlocked");
  },

  lock() {
    this.isUnlocked = false;
    sessionStorage.removeItem(this.SESSION_KEY);
    document.querySelectorAll(".admin-only").forEach(el => el.classList.add("hidden"));
    document.getElementById("adminBadge").classList.add("hidden");
    document.body.classList.remove("admin-unlocked");
  },

  // Restores admin UI on page load/refresh. In Supabase mode this checks
  // the real (secure) session; in local mode it checks the simple flag.
  async restoreSession() {
    if (IS_SUPABASE_CONFIGURED && sb) {
      const { data } = await sb.auth.getSession();
      if (data.session) {
        this.unlock();
        // main.js has already run its initial render by the time this
        // (network-dependent) promise resolves — re-render so delete
        // buttons and upload controls reflect the now-known admin state.
        if (typeof renderSermons === "function") renderSermons();
        if (typeof renderBooks === "function") renderBooks();
        if (typeof renderTeam === "function") renderTeam();
      }
    } else if (sessionStorage.getItem(this.SESSION_KEY)) {
      this.unlock();
    }
  }
};

function openModal(id) { document.getElementById(id).classList.remove("hidden"); }
function closeModal(id) { document.getElementById(id).classList.add("hidden"); }

// Kick off session restore immediately (DOM already exists — scripts sit
// at the end of <body>). Local-mode restore is synchronous; Supabase-mode
// restore resolves shortly after and re-renders as noted above.
AdminState.restoreSession();

document.addEventListener("DOMContentLoaded", () => {
  // Toggle the email field depending on which auth mode is active.
  const emailInput = document.getElementById("adminEmailInput");
  const loginSub = document.getElementById("adminLoginSub");
  const passwordModeNote = document.getElementById("passwordModeNote");
  if (IS_SUPABASE_CONFIGURED) {
    emailInput.classList.remove("hidden");
    emailInput.required = true;
    loginSub.textContent = "Sign in with the admin account you created in Supabase.";
    passwordModeNote.textContent = "This updates your real Supabase account password.";
  } else {
    loginSub.textContent = "Enter the admin password to unlock upload & delete controls.";
    passwordModeNote.textContent = "Local demo mode — this password is stored only in this browser.";
  }

  document.getElementById("adminToggle").addEventListener("click", () => {
    if (AdminState.isUnlocked) openModal("dashboardModal");
    else openModal("adminLoginModal");
  });
  document.getElementById("openDashboardBtn").addEventListener("click", () => {
    openModal("dashboardModal");
    renderDashboard();
  });
  document.getElementById("adminLogoutBtn").addEventListener("click", async () => {
    await AdminState.logout();
    renderSermons(); renderBooks(); renderTeam();
  });
  document.getElementById("dashboardLogoutBtn").addEventListener("click", async () => {
    await AdminState.logout();
    renderSermons(); renderBooks(); renderTeam();
    closeModal("dashboardModal");
  });

  // Dashboard tab switching
  document.getElementById("dashboardTabs").addEventListener("click", e => {
    const btn = e.target.closest(".dashboard-tab");
    if (!btn) return;
    const tab = btn.dataset.tab;
    document.querySelectorAll(".dashboard-tab").forEach(t => t.classList.toggle("active", t === btn));
    document.querySelectorAll(".dashboard-panel").forEach(p => p.classList.toggle("hidden", p.dataset.panel !== tab));
  });

  document.querySelectorAll("[data-close]").forEach(btn => {
    btn.addEventListener("click", () => closeModal(btn.dataset.close));
  });
  document.querySelectorAll(".modal-overlay").forEach(overlay => {
    overlay.addEventListener("click", e => { if (e.target === overlay) overlay.classList.add("hidden"); });
  });

  document.getElementById("adminLoginForm").addEventListener("submit", async e => {
    e.preventDefault();
    const passwordInput = document.getElementById("adminPasswordInput");
    const error = document.getElementById("adminLoginError");
    const submitBtn = e.target.querySelector("button[type=submit]");
    error.classList.add("hidden");
    submitBtn.disabled = true;
    try {
      await AdminState.login(emailInput.value.trim(), passwordInput.value);
      closeModal("adminLoginModal");
      passwordInput.value = "";
      renderSermons(); renderBooks(); renderTeam();
    } catch (err) {
      error.textContent = err.message || "Sign-in failed. Please try again.";
      error.classList.remove("hidden");
    } finally {
      submitBtn.disabled = false;
    }
  });

  document.getElementById("changePasswordForm").addEventListener("submit", async e => {
    e.preventDefault();
    const input = document.getElementById("newPasswordInput");
    if (input.value.length < 4) return;
    try {
      await AdminState.changePassword(input.value);
      input.value = "";
      alert("Password updated.");
    } catch (err) {
      alert(err.message || "Could not update password.");
    }
  });
});

async function renderDashboard() {
  const stats = await DataStore.getStats();

  document.getElementById("dashboardStats").innerHTML = `
    <div class="stat-box"><strong>${stats.total}</strong><span>Total visits</span></div>
    <div class="stat-box"><strong>${stats.today}</strong><span>Visits today</span></div>
    <div class="stat-box"><strong>${allSermons.length}</strong><span>Sermons</span></div>
    <div class="stat-box"><strong>${allBooks.length}</strong><span>Books</span></div>
  `;

  // Mini 7-day visits bar chart, pure CSS/HTML — no charting library needed.
  const maxVisits = Math.max(1, ...stats.last7.map(d => d.visits));
  const dayLabel = iso => new Date(iso + "T00:00:00").toLocaleDateString(undefined, { weekday: "short" });
  document.getElementById("dashboardChart").innerHTML = `
    <h4>Last 7 days</h4>
    <div class="mini-chart">
      ${stats.last7.map(d => `
        <div class="mini-chart-col" title="${d.day}: ${d.visits} visit${d.visits === 1 ? "" : "s"}">
          <div class="mini-chart-bar" style="height:${Math.max(6, (d.visits / maxVisits) * 100)}%"></div>
          <span>${dayLabel(d.day)}</span>
        </div>
      `).join("")}
    </div>
  `;

  // ---- Sermons table ----
  const sermonBody = document.querySelector("#sermonAdminTable tbody");
  sermonBody.innerHTML = allSermons.map(s => `
    <tr>
      <td>${escapeHTML(s.title)}</td>
      <td>${escapeHTML(s.preacher)}</td>
      <td>${new Date(s.created_at).toLocaleDateString()}</td>
      <td>${[s.pdf_url ? "PDF" : "", s.audio_url ? "MP3" : ""].filter(Boolean).join(" + ") || "—"}</td>
      <td><button class="danger" data-dash-delete-sermon="${s.id}">Delete</button></td>
    </tr>
  `).join("");
  document.getElementById("sermonCountTag").textContent = allSermons.length;
  document.getElementById("sermonAdminEmpty").classList.toggle("hidden", allSermons.length > 0);
  sermonBody.querySelectorAll("[data-dash-delete-sermon]").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (!confirm("Delete this sermon permanently?")) return;
      const sermon = allSermons.find(s => s.id === btn.dataset.dashDeleteSermon);
      try {
        await DataStore.deleteSermon(sermon);
        await renderSermons();
        renderDashboard();
      } catch (err) {
        alert("Couldn't delete this sermon: " + (err.message || "unknown error"));
      }
    });
  });

  // ---- Books table ----
  const bookBody = document.querySelector("#bookAdminTable tbody");
  bookBody.innerHTML = allBooks.map(b => `
    <tr>
      <td>${escapeHTML(b.title)}</td>
      <td>${escapeHTML(b.author)}</td>
      <td><button class="danger" data-dash-delete-book="${b.id}">Delete</button></td>
    </tr>
  `).join("");
  document.getElementById("bookCountTag").textContent = allBooks.length;
  document.getElementById("bookAdminEmpty").classList.toggle("hidden", allBooks.length > 0);
  bookBody.querySelectorAll("[data-dash-delete-book]").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (!confirm("Delete this book permanently?")) return;
      const book = allBooks.find(b => b.id === btn.dataset.dashDeleteBook);
      try {
        await DataStore.deleteBook(book);
        await renderBooks();
        renderDashboard();
      } catch (err) {
        alert("Couldn't delete this book: " + (err.message || "unknown error"));
      }
    });
  });

  document.getElementById("storageModeNote").textContent = IS_SUPABASE_CONFIGURED
    ? "Files are stored in Supabase Storage. Large audio files? See README.md for how to raise your upload limit beyond 50MB."
    : "Running in local demo mode — everything is saved only in this browser (localStorage), including uploaded files. Configure Supabase (see README.md) for real, shared, persistent storage.";
}
