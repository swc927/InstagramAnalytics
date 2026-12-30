
// InstaGlow Analytics by SWC
// Everything happens in memory. No cookies and no storage.
// This parser aims to support common Instagram data export formats.
// It uses best effort matching to find timestamps and engagement counts.

const state = {
  posts: [],             // {ts: number, like_count: number, comment_count: number}
  likes_made: [],        // {ts: number}
  comments_made: [],     // {ts: number}
  followers: new Set(),  // usernames
  following: new Set()   // usernames
};

const qs = sel => document.querySelector(sel);
const qsa = sel => Array.from(document.querySelectorAll(sel));

function setText(id, value) {
  qs(id).textContent = value.toLocaleString();
}

function info(msg) {
  qs("#load_status").textContent = msg;
}

function normaliseUsername(s) {
  if (!s) return "";
  return String(s).trim().toLowerCase();
}

function toHour(ts) {
  const d = new Date(ts * 1000);
  return d.getHours();
}

function toDOW(ts) {
  const d = new Date(ts * 1000);
  return d.getDay(); // 0 Sun to 6 Sat
}

function sumEng(p) {
  return (p.like_count || 0) + (p.comment_count || 0);
}

async function readFiles(fileList) {
  const files = Array.from(fileList).filter(f => f.name.toLowerCase().endsWith(".json"));
  if (files.length === 0) {
    info("No JSON files detected");
    return;
  }
  resetState();

  for (const f of files) {
    try {
      const text = await f.text();
      const data = JSON.parse(text);
      routeFile(f.name.toLowerCase(), data);
    } catch (e) {
      console.warn("Failed to parse", f.name, e);
    }
  }

  renderAll();
}

function resetState() {
  state.posts = [];
  state.likes_made = [];
  state.comments_made = [];
  state.followers = new Set();
  state.following = new Set();
}

function routeFile(name, data) {
  if (name.includes("followers") || name.includes("following")) {
    parseFollowersFollowing(name, data);
    return;
  }
  if (name.includes("media") || name.includes("posts")) {
    parsePosts(data);
    return;
  }
  if (name.includes("likes")) {
    parseLikes(data);
    return;
  }
  if (name.includes("comments")) {
    parseComments(data);
    return;
  }
  // Some exports store everything in one big file
  // Try generic deep scan
  deepScan(data);
}

function parsePosts(data) {
  // Try a few structures
  const pushPost = (ts, likes, comments) => {
    if (!ts) return;
    state.posts.push({
      ts: Number(ts),
      like_count: Number(likes || 0),
      comment_count: Number(comments || 0)
    });
  };

  const tryArray = arr => {
    for (const it of arr) {
      // new export example: { creation_timestamp: 1690000000, media_type: "IMAGE", like_count: 12, comment_count: 2 }
      if ("creation_timestamp" in it) {
        pushPost(it.creation_timestamp, it.like_count || it.likes || 0, it.comment_count || 0);
        continue;
      }
      // legacy style: { taken_at: 1690000000, title: "...", likes: 10, comments: [..] }
      if ("taken_at" in it) {
        const c = Array.isArray(it.comments) ? it.comments.length : (it.comment_count || 0);
        pushPost(it.taken_at, it.like_count || it.likes || 0, c);
        continue;
      }
      // nested string timestamp
      if ("timestamp" in it && typeof it.timestamp === "string") {
        const parsed = Date.parse(it.timestamp);
        if (!isNaN(parsed)) pushPost(Math.floor(parsed / 1000), it.like_count || it.likes || 0, it.comment_count || 0);
      }
    }
  };

  if (Array.isArray(data)) tryArray(data);
  if (data && typeof data === "object") {
    for (const k of Object.keys(data)) {
      if (Array.isArray(data[k])) tryArray(data[k]);
    }
  }
}

function parseLikes(data) {
  // detect entries where the user liked posts
  const tryArray = arr => {
    for (const it of arr) {
      let ts = null;
      if ("timestamp" in it && typeof it.timestamp === "number") ts = it.timestamp;
      if ("created_at" in it) ts = it.created_at;
      if (!ts && typeof it.timestamp === "string") {
        const parsed = Date.parse(it.timestamp);
        if (!isNaN(parsed)) ts = Math.floor(parsed / 1000);
      }
      if (ts) state.likes_made.push({ ts });
    }
  };
  if (Array.isArray(data)) tryArray(data);
  if (data && typeof data === "object") {
    for (const k of Object.keys(data)) {
      if (Array.isArray(data[k])) tryArray(data[k]);
    }
  }
}

function parseComments(data) {
  const tryArray = arr => {
    for (const it of arr) {
      let ts = null;
      if ("timestamp" in it && typeof it.timestamp === "number") ts = it.timestamp;
      if ("created_at" in it) ts = it.created_at;
      if (!ts && typeof it.timestamp === "string") {
        const parsed = Date.parse(it.timestamp);
        if (!isNaN(parsed)) ts = Math.floor(parsed / 1000);
      }
      if (ts) state.comments_made.push({ ts });
    }
  };
  if (Array.isArray(data)) tryArray(data);
  if (data && typeof data === "object") {
    for (const k of Object.keys(data)) {
      if (Array.isArray(data[k])) tryArray(data[k]);
    }
  }
}

function parseFollowersFollowing(name, data) {
  const addUser = uname => {
    if (!uname) return;
    const u = normaliseUsername(uname);
    if (name.includes("followers")) state.followers.add(u);
    if (name.includes("following")) state.following.add(u);
  };

  const pullFromStringList = arr => {
    for (const it of arr) {
      if (it && it.string_list_data && Array.isArray(it.string_list_data) && it.string_list_data[0] && it.string_list_data[0].value) {
        addUser(it.string_list_data[0].value);
        continue;
      }
      if (it && it.value) addUser(it.value);
      if (it && it.username) addUser(it.username);
      if (typeof it === "string") addUser(it);
    }
  };

  if (Array.isArray(data)) pullFromStringList(data);
  if (data && typeof data === "object") {
    for (const k of Object.keys(data)) {
      if (Array.isArray(data[k])) pullFromStringList(data[k]);
    }
  }
}

function deepScan(data) {
  // try to find posts and relationships in an unknown structure
  const walk = val => {
    if (Array.isArray(val)) {
      val.forEach(walk);
      return;
    }
    if (val && typeof val === "object") {
      // detect follower lists
      if (val.string_list_data && Array.isArray(val.string_list_data) && val.string_list_data[0] && val.string_list_data[0].value) {
        const maybeUser = val.string_list_data[0].value;
        if (typeof maybeUser === "string") {
          // cannot know if follower or following in a big file
          // skip here, followers usually live in specific files we already route
        }
      }
      // detect posts
      if (("creation_timestamp" in val) || ("taken_at" in val) || ("like_count" in val) || ("comment_count" in val)) {
        parsePosts([val]);
        return;
      }
      for (const k of Object.keys(val)) walk(val[k]);
    }
  };
  walk(data);
}

function aggAverageByHour(posts) {
  const sums = Array(24).fill(0);
  const counts = Array(24).fill(0);
  for (const p of posts) {
    const h = toHour(p.ts);
    sums[h] += sumEng(p);
    counts[h] += 1;
  }
  return sums.map((sum, h) => counts[h] ? Math.round(sum / counts[h]) : 0);
}

function aggAverageByDay(posts) {
  const sums = Array(7).fill(0);
  const counts = Array(7).fill(0);
  for (const p of posts) {
    const d = toDOW(p.ts);
    sums[d] += sumEng(p);
    counts[d] += 1;
  }
  return sums.map((sum, d) => counts[d] ? Math.round(sum / counts[d]) : 0);
}

function aggCountsByHour(events) {
  const arr = Array(24).fill(0);
  for (const e of events) {
    arr[toHour(e.ts)] += 1;
  }
  return arr;
}

let chartHours, chartDays, chartInteraction;

function renderAll() {
  // stats
  const totalLikes = state.posts.reduce((a, p) => a + (p.like_count || 0), 0);
  const totalComments = state.posts.reduce((a, p) => a + (p.comment_count || 0), 0);
  setText("#stat_posts", state.posts.length);
  setText("#stat_likes", totalLikes);
  setText("#stat_comments", totalComments);
  setText("#stat_followers", state.followers.size);
  setText("#stat_following", state.following.size);

  // follow diffs
  const notBack = [...state.following].filter(u => !state.followers.has(u)).sort();
  const youNotBack = [...state.followers].filter(u => !state.following.has(u)).sort();
  setText("#stat_not_back", notBack.length);
  fillTable("#table_not_back tbody", notBack);
  fillTable("#table_you_not_back tbody", youNotBack);

  // charts
  const hours = aggAverageByHour(state.posts);
  const days = aggAverageByDay(state.posts);
  const interact = aggCountsByHour([...state.likes_made, ...state.comments_made]);
  drawCharts(hours, days, interact);

  // top slots
  const topHourIdx = rankIndexes(hours).slice(0, 3);
  const topDayIdx = rankIndexes(days).slice(0, 3);
  qs("#top_slots").innerHTML = `Top hours: ${topHourIdx.map(h => h + ":00").join(", ")} | Top days: ${topDayIdx.map(dayName).join(", ")}`;
}

function fillTable(sel, arr) {
  const tbody = qs(sel);
  tbody.replaceChildren();
  for (const username of arr) tbody.insertRow().insertCell().textContent = username;
}

function rankIndexes(values) {
  return values.map((v, i) => [i, v]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
}

function dayName(i) {
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][i];
}

function drawCharts(hours, days, interact) {
  const hourLabels = Array.from({length: 24}, (_, i) => i + ":00");
  const dayLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  if (chartHours) chartHours.destroy();
  if (chartDays) chartDays.destroy();
  if (chartInteraction) chartInteraction.destroy();

  chartHours = new Chart(qs("#chart_hours"), {
    type: "bar",
    data: { labels: hourLabels, datasets: [{ label: "Average engagement", data: hours }] },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true }
      }
    }
  });

  chartDays = new Chart(qs("#chart_days"), {
    type: "bar",
    data: { labels: dayLabels, datasets: [{ label: "Average engagement", data: days }] },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true }
      }
    }
  });

  chartInteraction = new Chart(qs("#chart_interaction"), {
    type: "line",
    data: { labels: hourLabels, datasets: [{ label: "Number of actions", data: interact, tension: 0.3 }] },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { grid: { display: false } },
        y: { beginAtZero: true }
      }
    }
  });
}

// tab switch
qsa(".tab_btn").forEach(btn => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    qsa(".table_wrap").forEach(el => el.classList.add("hidden"));
    qs("#" + tab).classList.remove("hidden");
  });
});

// inputs
qs("#file_input").addEventListener("change", e => {
  info("Reading files");
  readFiles(e.target.files).then(() => info("Loaded"));
});
qs("#dir_input").addEventListener("change", e => {
  info("Reading folder files");
  readFiles(e.target.files).then(() => info("Loaded"));
});

// sample data
qs("#load_sample_btn").addEventListener("click", async () => {
  info("Loading sample data");
  const sampleFiles = ["sample_data/media.json", "sample_data/likes.json", "sample_data/comments.json", "sample_data/followers_1.json", "sample_data/following_1.json"];
  resetState();
  for (const path of sampleFiles) {
    const res = await fetch(path);
    const data = await res.json();
    routeFile(path, data);
  }
  renderAll();
  info("Sample data loaded");
});
