# Sistem Pembuatan Dokumen FPPP & Prescreening — Konekta (OSC OAS)

Aplikasi web pembuatan, penyimpanan arsip *cloud*, pengunduhan PDF langsung, dan pencetakan presisi untuk dokumen pembayaran standar **Konekta**:

1. **Form Prescreening Dokumen Pembayaran FPPP** (dengan Header Kop berlogo Konekta & format presisi 1 halaman A4).
2. **Form Pengajuan Pembayaran & Pembukuan (FPPP) — Dengan Verifikasi OSC** (sesuai template Excel resmi + logo Konekta).
3. **Form Pengajuan Pembayaran & Pembukuan (FPPP) — Tanpa Verifikasi OSC** (sesuai template Excel langsung ke PAG & Finance Team).

## Fitur Utama
- **Dashboard Dokumen Diproses & Status Pembayaran Finance**: Setiap dokumen yang selesai **dicetak**, **diunduh PDF**, atau **disimpan** otomatis masuk ke halaman **Dashboard Dokumen** secara *real-time* beserta ringkasan KPI nominal dan status pembayaran oleh **Tim Finance** (*Sedang Diproses*, *Verifikasi Finance*, **✓ Sudah Terbayarkan**, atau *Dikembalikan / Revisi*).
- **Live Print Preview 1:1**: Pratinjau kertas A4 langsung berubah saat data diketik.
- **Save / Download PDF Langsung**: Unduh file `.pdf` ukuran A4 satu halaman beresolusi tinggi dengan 1 klik (sekaligus otomatis tercatat di Dashboard).
- **Cetak Langsung (`window.print()`)**: Seluruh warna latar (`#00B0F0`, `#9DD7EB`, `#BDEBC0`), garis batas, dan logo Konekta tercetak utuh.
- **Sinkronisasi Real-Time Cloud Firestore**: Terhubung dengan **Firebase Authentication** & **Cloud Firestore** (`asia-southeast2` Jakarta) sehingga pembaruan status pembayaran dari Tim Finance langsung terlihat di semua perangkat.
- **Salin Data Umum Antar-Form**: Menyalin data Vendor, Rekening, No. SPK, dan Nomor Invoice antar dokumen agar tidak perlu mengetik dua kali.

## Teknologi
- HTML5, Modern CSS Grid, Vanilla JavaScript (ES Modules)
- `html2canvas` + `jsPDF` (lokal tanpa ketergantungan eksternal untuk ekspor PDF)
- Firebase Hosting, Firebase Authentication (Anonymous), & Cloud Firestore (`fppp-osc-oas`)
