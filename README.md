# Pantau TikTok Celine

Aplikasi web pemantau (read-only) 4 akun TikTok: @celinedion4k, @miminona8711,
@celineee4k, @khairanita4k. Menampilkan statistik akun dan statistik video yang
terdaftar. Mobile-first, bisa ditambah ke layar utama Android.

## Cara update data

```bash
python3 scripts/fetch_data.py   # menulis ulang data.json dari data publik TikTok
git add data.json && git commit -m "update data" && git push
```

Vercel otomatis deploy ulang setiap push ke branch utama.

Video baru yang ingin ikut terpantau: tambahkan ID videonya di daftar `ACCOUNTS`
dalam `scripts/fetch_data.py`, lalu jalankan ulang fetch.

Catatan: daftar video otomatis dari profil tidak tersedia lewat jalur publik
tanpa login, jadi video yang dipantau adalah yang ID-nya terdaftar di script.
Statistik akun selalu diambil langsung dari halaman profil publik.
