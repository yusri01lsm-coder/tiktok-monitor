// Endpoint serverless: ambil data publik TikTok live tiap halaman dibuka.
// Cache CDN 10 menit agar tidak membebani TikTok. Read-only.
// Akun TIDAK BOLEH hilang dari respons: fetch profil di-retry, dan bila
// tetap gagal akun dikembalikan dengan data cadangan dari data.json
// (stale:true) + cache dipendekkan agar cepat pulih.
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ACCOUNTS = [
  { username: "celinedion4k", label: "CH2", videos: ["7720230687269211444", "7720229630644391189", "7720228565903478068", "7719835689348615445", "7719798609646128404"] },
  { username: "miminona8711", label: "CH3", videos: ["7719836086234533140", "7719811772332444948", "7719594552054533383", "7719585535156686087"] },
  { username: "celineee4k", label: "CH4", videos: ["7719836510719200533", "7719812148829932852"] },
  { username: "khairanita4k", label: "CH6", videos: ["7719844518660525333", "7719812590980861185"] },
];
let FALLBACK = { accounts: [] };
try { FALLBACK = require("../data.json"); } catch (e) { /* data cadangan opsional */ }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getScopeOnce(url) {
  const r = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "id-ID,id;q=0.9" } });
  if (!r.ok) throw new Error("HTTP " + r.status + " " + url);
  const html = await r.text();
  const m = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error("data rehydration tidak ditemukan: " + url);
  return JSON.parse(m[1])["__DEFAULT_SCOPE__"];
}

async function getScope(url, tries = 3) {
  let err;
  for (let i = 0; i < tries; i++) {
    try { return await getScopeOnce(url); }
    catch (e) { err = e; if (i < tries - 1) await sleep(400 * (i + 1)); }
  }
  throw err;
}

function fallbackAccount(cfg) {
  const saved = (FALLBACK.accounts || []).find((a) => a.username === cfg.username) || {};
  return {
    username: cfg.username, nickname: saved.nickname || "",
    avatar: saved.avatar || "", signature: saved.signature || "",
    label: cfg.label, profileUrl: `https://www.tiktok.com/@${cfg.username}`,
    followers: saved.followers || 0, following: saved.following || 0,
    likes: saved.likes || 0, videoCount: saved.videoCount || 0,
    videos: [], stale: true,
  };
}

async function fetchVideos(cfg) {
  const u = cfg.username;
  const results = await Promise.allSettled(cfg.videos.map(async (vid) => {
    const vs = await getScope(`https://www.tiktok.com/@${u}/video/${vid}`);
    const item = vs["webapp.video-detail"].itemInfo.itemStruct;
    const st = item.stats || {};
    return {
      id: item.id, desc: item.desc || "",
      cover: (item.video && item.video.cover) || "",
      createTime: parseInt(item.createTime || 0, 10),
      plays: st.playCount || 0, likes: st.diggCount || 0,
      comments: st.commentCount || 0, shares: st.shareCount || 0,
      url: `https://www.tiktok.com/@${u}/video/${vid}`,
    };
  }));
  const videos = results.filter(r => r.status === "fulfilled").map(r => r.value)
    .sort((a, b) => b.createTime - a.createTime);
  return { videos, complete: videos.length === cfg.videos.length };
}

async function fetchAccount(cfg) {
  const u = cfg.username;
  let acct, stale = false;
  try {
    const scope = await getScope(`https://www.tiktok.com/@${u}`);
    const info = scope["webapp.user-detail"].userInfo;
    const user = info.user, stats = info.stats;
    acct = {
      username: user.uniqueId, nickname: user.nickname || "",
      avatar: user.avatarMedium || "", signature: user.signature || "",
      label: cfg.label, profileUrl: `https://www.tiktok.com/@${u}`,
      followers: stats.followerCount || 0, following: stats.followingCount || 0,
      likes: stats.heartCount || 0, videoCount: stats.videoCount || 0,
      videos: [],
    };
  } catch (e) {
    acct = fallbackAccount(cfg);
    stale = true;
  }
  // Statistik video diambil terpisah: tetap dicoba walau profil gagal.
  const { videos, complete } = await fetchVideos(cfg);
  if (videos.length) acct.videos = videos;
  else if (stale) {
    const saved = (FALLBACK.accounts || []).find((a) => a.username === u);
    acct.videos = (saved && saved.videos) || [];
  }
  if (stale || !complete) acct.stale = true;
  return acct;
}

async function handler(req, res) {
  try {
    // fetchAccount tidak pernah throw: akun gagal jadi data cadangan.
    const accounts = await Promise.all(ACCOUNTS.map(fetchAccount));
    const incomplete = accounts.some((a) => a.stale);
    const now = new Date();
    const label = now.toLocaleString("en-GB", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).replace(",", "") + " WIB";
    res.setHeader("Cache-Control", incomplete
      ? "public, s-maxage=60, stale-while-revalidate=300"
      : "public, s-maxage=600, stale-while-revalidate=1800");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.status(200).send(JSON.stringify({ updatedAt: now.toISOString(), updatedAtLabel: label, live: true, accounts }));
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    res.status(502).json({ error: String(e && e.message || e) });
  }
}

module.exports = handler;
module.exports._test = { ACCOUNTS, fetchAccount, fallbackAccount, getScope };
