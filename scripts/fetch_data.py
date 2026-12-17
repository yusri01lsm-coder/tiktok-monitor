#!/usr/bin/env python3
"""Ambil data publik 4 akun TikTok dan tulis data.json. Hanya stdlib, read-only.

Akun TIDAK BOLEH hilang: fetch profil di-retry, dan bila tetap gagal akun
dikembalikan dengan data cadangan dari data.json sebelumnya (stale: true).
"""
import json, re, sys, time, urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
WIB = timezone(timedelta(hours=7))
ROOT = Path(__file__).resolve().parent.parent

# Akun yang dipantau + video yang diketahui URL-nya.
# Tambahkan ID video baru di sini agar ikut terpantau statistiknya.
ACCOUNTS = [
    {"username": "celinedion4k", "label": "CH2", "videos": ["7720230687269211444", "7720229630644391189", "7720228565903478068", "7719835689348615445", "7719798609646128404"]},
    {"username": "miminona8711", "label": "CH3", "videos": ["7719836086234533140", "7719811772332444948", "7719594552054533383", "7719585535156686087"]},
    {"username": "celineee4k", "label": "CH4", "videos": ["7719836510719200533", "7719812148829932852"]},
    {"username": "khairanita4k", "label": "CH6", "videos": ["7719844518660525333", "7719812590980861185"]},
]

def load_fallback():
    try:
        data = json.loads((ROOT / "data.json").read_text(encoding="utf-8"))
        return {a["username"]: a for a in data.get("accounts", [])}
    except Exception:
        return {}

def get_scope_once(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "id-ID,id;q=0.9"})
    html = urllib.request.urlopen(req, timeout=30).read().decode("utf-8", "replace")
    m = re.search(r'<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>(.*?)</script>', html, re.S)
    if not m:
        raise ValueError("data rehydration tidak ditemukan")
    return json.loads(m.group(1))["__DEFAULT_SCOPE__"]

def get_scope(url, tries=3):
    err = None
    for i in range(tries):
        try:
            return get_scope_once(url)
        except Exception as e:
            err = e
            if i < tries - 1:
                time.sleep(0.4 * (i + 1))
    raise err

def fallback_account(cfg, fallback):
    saved = fallback.get(cfg["username"], {})
    return {
        "username": cfg["username"], "nickname": saved.get("nickname", ""),
        "avatar": saved.get("avatar", ""), "signature": saved.get("signature", ""),
        "label": cfg["label"], "profileUrl": f"https://www.tiktok.com/@{cfg['username']}",
        "followers": saved.get("followers", 0), "following": saved.get("following", 0),
        "likes": saved.get("likes", 0), "videoCount": saved.get("videoCount", 0),
        "videos": [], "stale": True,
    }

def fetch_videos(cfg):
    u = cfg["username"]
    videos = []
    for vid in cfg["videos"]:
        try:
            vs = get_scope(f"https://www.tiktok.com/@{u}/video/{vid}")
            item = vs["webapp.video-detail"]["itemInfo"]["itemStruct"]
            st = item.get("stats", {})
            videos.append({
                "id": item["id"], "desc": item.get("desc", ""),
                "cover": item.get("video", {}).get("cover", ""),
                "createTime": int(item.get("createTime", 0)),
                "plays": st.get("playCount", 0), "likes": st.get("diggCount", 0),
                "comments": st.get("commentCount", 0), "shares": st.get("shareCount", 0),
                "url": f"https://www.tiktok.com/@{u}/video/{vid}",
            })
        except Exception as e:
            print(f"  video {vid} gagal: {e}", file=sys.stderr)
    videos.sort(key=lambda v: -v["createTime"])
    return videos, len(videos) == len(cfg["videos"])

def fetch_account(cfg, fallback):
    u = cfg["username"]
    stale = False
    try:
        scope = get_scope(f"https://www.tiktok.com/@{u}")
        info = scope["webapp.user-detail"]["userInfo"]
        user, stats = info["user"], info["stats"]
        acct = {
            "username": user["uniqueId"], "nickname": user.get("nickname", ""),
            "avatar": user.get("avatarMedium", ""), "signature": user.get("signature", ""),
            "label": cfg["label"], "profileUrl": f"https://www.tiktok.com/@{u}",
            "followers": stats.get("followerCount", 0), "following": stats.get("followingCount", 0),
            "likes": stats.get("heartCount", 0), "videoCount": stats.get("videoCount", 0),
            "videos": [],
        }
    except Exception as e:
        print(f"  profil @{u} gagal, pakai data cadangan: {e}", file=sys.stderr)
        acct = fallback_account(cfg, fallback)
        stale = True
    # Statistik video diambil terpisah: tetap dicoba walau profil gagal.
    videos, complete = fetch_videos(cfg)
    if videos:
        acct["videos"] = videos
    elif stale:
        acct["videos"] = fallback.get(u, {}).get("videos", [])
    if stale or not complete:
        acct["stale"] = True
    return acct

def main():
    fallback = load_fallback()
    accounts = []
    for cfg in ACCOUNTS:
        print(f"ambil @{cfg['username']} ...")
        accounts.append(fetch_account(cfg, fallback))
    now = datetime.now(WIB)
    data = {"updatedAt": now.isoformat(), "updatedAtLabel": now.strftime("%d %b %Y %H.%M WIB"),
            "accounts": accounts}
    (ROOT / "data.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"data.json ditulis: {len(accounts)} akun, {sum(len(a['videos']) for a in accounts)} video")

if __name__ == "__main__":
    main()
