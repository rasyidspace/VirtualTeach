# Mini Quiz Sistem Operasi

Aplikasi web untuk belajar dan simulasi ujian praktikum Sistem Operasi. Dibuat dengan HTML, CSS, dan Vanilla JavaScript tanpa framework, backend, database, atau API eksternal.

## Menjalankan aplikasi

Jalankan folder proyek dengan local development server karena browser tidak mengizinkan `fetch()` membaca file JSON melalui `file://`. Contoh menggunakan Python:

```bash
python -m http.server 8000
```

Buka `http://localhost:8000` di browser.

## Fitur

- Bank soal dimuat otomatis satu kali dari `data/bank_soal_sistem_operasi.json`.
- Study Mode dan Exam Mode menggunakan 10 soal acak, dengan sebaran praktikum yang beragam.
- Study Mode memeriksa jawaban langsung dan menampilkan pembahasan dari bank soal.
- Exam Mode memberi waktu 60 detik untuk setiap soal dan tidak menampilkan feedback sampai ujian selesai.
- Result menampilkan nilai, durasi, kategori, dan review semua jawaban.
- Riwayat dan ringkasan sesi tersimpan di LocalStorage dengan key `miniQuizSO.sessionHistory`.
- Landing page hanya menampilkan tombol STUDY MODE dan EXAM MODE.

Pemeriksaan jawaban membandingkan jawaban dengan `acceptedAnswers` setelah normalisasi whitespace. Kapitalisasi, tanda baca, kutip, dan karakter command tidak diubah. Tidak ada pencocokan fuzzy.

## Struktur

```text
mini-quiz-so/
├── index.html
├── css/
│   └── style.css
├── js/
│   └── app.js
├── data/
│   └── bank_soal_sistem_operasi.json
└── README.md
```

File sumber yang tersedia di workspace bernama `bank_soal_sistem_operasi_v1.json` dengan metadata versi `1.1-audit-pass-1`. File tersebut disalin tanpa perubahan ke `data/bank_soal_sistem_operasi.json`.
