# PLAN 06: alur jurnal terpandu

Disetujui maintainer pada 1 Januari 2027. [Spec](spec.md) · [TASKS](tasks.md) ·
[ADR-013](../../reference/decisions/ADR-013-journal-flow.md).

- **Pembaca hari** `src/cm6/journal-day.ts` adalah fungsi murni. Ia mengembalikan kegiatan berjalan,
  akhir entri terakhir, titik sisip, dan sub-poin refleksi yang kosong, atau alasan penolakan.
- **Aksi** `journaling/flow.ts` memakai guard dan dispatch dari `action.ts`. Setiap aksi satu undo.
- **Dock** mendapat satu kontrol tetap seperti tombol fokus. Pembaruan durasi memakai satu timer per
  jendela, berhenti saat tidak ada kegiatan berjalan, dan dilepas saat unload.
- **Catatan hari ini** ditentukan oleh `resolveDate`. Dari catatan lain, Open Today dijalankan
  lebih dulu dan target diperiksa ulang sebelum menulis.
- **Jam otomatis** dikerjakan terakhir karena menyentuh input. Ia dapat dimatikan sendiri tanpa
  memengaruhi alur tombol. Mobile tetap mati sampai JF-A5 lulus.
