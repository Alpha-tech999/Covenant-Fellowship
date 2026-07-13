/* =========================================================
   DATA LAYER
   -----------------------------------------------------------
   Fill in SUPABASE_URL and SUPABASE_ANON_KEY below once you've
   created your Supabase project (see README.md for the exact
   SQL + bucket setup). Until you do, the site automatically
   runs in "local demo mode": everything is saved in this
   browser's localStorage so you can test the whole site first.

   IMPORTANT SECURITY NOTE (please read):
   This is a pure front-end site with no server. The admin
   password gate in admin.js is a convenience lock to keep
   casual visitors from clicking upload/delete — it is NOT a
   real security boundary, because anyone can view the page's
   source. If you use Supabase, you MUST also set Row Level
   Security (RLS) policies on your tables/buckets (the README
   gives you copy-pasteable SQL) so that only requests from a
   signed-in Supabase user (i.e. you) can insert/delete data.
   Without RLS, a technically-savvy visitor could still write
   directly to your Supabase project even with the password
   lock in place.
   ========================================================= */

const SUPABASE_URL = "https://vktxczujqnhokrywpgxn.supabase.co"; // e.g. https://xxxxx.supabase.co
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZrdHhjenVqcW5ob2tyeXdwZ3huIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MjMwMDYsImV4cCI6MjA5OTQ5OTAwNn0.GU_xsH0d7YwCQ_qZBpPawChCYN_VPG9yYKvKbRFwWqM";

const BUCKETS = {
  sermonTexts: "sermon-texts",
  sermonAudio: "sermon-audio",
  books: "books"
};

const IS_SUPABASE_CONFIGURED =
  SUPABASE_URL && SUPABASE_URL.startsWith("http") &&
  SUPABASE_ANON_KEY && SUPABASE_ANON_KEY.length > 10;

let sb = null;
if (IS_SUPABASE_CONFIGURED && window.supabase) {
  sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
} else {
  console.warn(
    "[Covenant Fellowship] Supabase is not configured yet — running in local demo mode.\n" +
    "Data is saved only in this browser. See README.md to connect Supabase for real, shared storage."
  );
}

/* ---------- local demo-mode helpers ---------- */
function lsGet(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function lsSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    // Most likely QuotaExceededError from a large file's data URL.
    throw new Error(
      "Could not save — this file is too large for local demo storage " +
      "(the browser's localStorage has a small quota, usually ~5-10MB total). " +
      "Configure Supabase (see README.md) to store larger files, or try a smaller file."
    );
  }
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

// Reads a File into a self-contained base64 data: URL. Unlike
// URL.createObjectURL(), a data: URL is just a string — it's saved as
// part of the record in localStorage and still works after a page
// reload, in a new tab, or for any other visitor on this device.
function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.readAsDataURL(file);
  });
}

/* =========================================================
   PUBLIC DATA API
   Every function below tries Supabase first (if configured),
   otherwise falls back to localStorage so the site is always
   usable end-to-end.
   ========================================================= */
const DataStore = {

  async uploadFile(bucket, file) {
    if (!file) return null;
    const MAX_MB = 50; // Supabase's default per-file limit — see README to raise it.
    if (file.size > MAX_MB * 1024 * 1024) {
      throw new Error(`"${file.name}" is over ${MAX_MB}MB. See the README for how to raise your Supabase upload limit, or compress the file first.`);
    }
    if (sb) {
      const path = `${Date.now()}-${file.name.replace(/\s+/g, "_")}`;
      const { error } = await sb.storage.from(bucket).upload(path, file, { upsert: false });
      if (error) throw error;
      const { data } = sb.storage.from(bucket).getPublicUrl(path);
      return { path, url: data.publicUrl };
    } else {
      const path = uid() + "-" + file.name;
      const url = await fileToDataURL(file);
      return { path, url, localOnly: true };
    }
  },

  async deleteFile(bucket, path) {
    if (!path) return;
    if (sb) {
      await sb.storage.from(bucket).remove([path]);
    }
    // Local demo mode: the file lives inline as a data: URL inside the
    // sermon/book/team record itself, so it's removed automatically when
    // that record is deleted from localStorage — nothing else to clean up.
  },

  // ---------------- SERMONS ----------------
  async listSermons() {
    if (sb) {
      const { data, error } = await sb.from("sermons").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    }
    return lsGet("cf_sermons", []);
  },
  async addSermon(sermon) {
    if (sb) {
      const { data, error } = await sb.from("sermons").insert(sermon).select().single();
      if (error) throw error;
      return data;
    }
    const list = lsGet("cf_sermons", []);
    const record = { id: uid(), created_at: new Date().toISOString(), ...sermon };
    list.unshift(record);
    lsSet("cf_sermons", list);
    return record;
  },
  async deleteSermon(sermon) {
    if (sb) {
      const { error } = await sb.from("sermons").delete().eq("id", sermon.id);
      if (error) throw error;
    } else {
      const list = lsGet("cf_sermons", []).filter(s => s.id !== sermon.id);
      lsSet("cf_sermons", list);
    }
    if (sermon.pdf_path) await this.deleteFile(BUCKETS.sermonTexts, sermon.pdf_path);
    if (sermon.audio_path) await this.deleteFile(BUCKETS.sermonAudio, sermon.audio_path);
  },

  // ---------------- BOOKS ----------------
  async listBooks() {
    if (sb) {
      const { data, error } = await sb.from("books").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    }
    return lsGet("cf_books", []);
  },
  async addBook(book) {
    if (sb) {
      const { data, error } = await sb.from("books").insert(book).select().single();
      if (error) throw error;
      return data;
    }
    const list = lsGet("cf_books", []);
    const record = { id: uid(), created_at: new Date().toISOString(), ...book };
    list.unshift(record);
    lsSet("cf_books", list);
    return record;
  },
  async deleteBook(book) {
    if (sb) {
      const { error } = await sb.from("books").delete().eq("id", book.id);
      if (error) throw error;
    } else {
      const list = lsGet("cf_books", []).filter(b => b.id !== book.id);
      lsSet("cf_books", list);
    }
    if (book.pdf_path) await this.deleteFile(BUCKETS.books, book.pdf_path);
  },

  // ---------------- VISIT STATS ----------------
  // A "visit" is counted once per browser session (sessionStorage),
  // so reloading/refreshing the same tab never double-counts.
  async registerVisitIfNewSession() {
    if (sessionStorage.getItem("cf_session_counted")) return;
    sessionStorage.setItem("cf_session_counted", "1");
    const today = new Date().toISOString().slice(0, 10);

    if (sb) {
      // Expects a Postgres function `increment_visit(day date)` — see README SQL.
      const { error } = await sb.rpc("increment_visit", { day: today });
      if (error) console.warn("Visit tracking failed:", error.message);
    } else {
      const stats = lsGet("cf_stats", { total: 0, byDay: {} });
      stats.total += 1;
      stats.byDay[today] = (stats.byDay[today] || 0) + 1;
      lsSet("cf_stats", stats);
    }
  },
  async getStats() {
    const today = new Date().toISOString().slice(0, 10);
    const last7 = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      return d.toISOString().slice(0, 10);
    });

    if (sb) {
      const { data, error } = await sb.from("site_stats").select("*");
      if (error || !data) return { total: 0, today: 0, last7: last7.map(day => ({ day, visits: 0 })) };
      const total = data.reduce((sum, r) => sum + (r.visits || 0), 0);
      const todayRow = data.find(r => r.day === today);
      const byDay = Object.fromEntries(data.map(r => [r.day, r.visits || 0]));
      return { total, today: todayRow ? todayRow.visits : 0, last7: last7.map(day => ({ day, visits: byDay[day] || 0 })) };
    }
    const stats = lsGet("cf_stats", { total: 0, byDay: {} });
    return {
      total: stats.total,
      today: stats.byDay[today] || 0,
      last7: last7.map(day => ({ day, visits: stats.byDay[day] || 0 }))
    };
  }
};
