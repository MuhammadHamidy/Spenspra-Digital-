-- ==============================================================================
-- Migration: 20261223000011_import_cp_bind_fase_d_official.up.sql
-- Database: presdig_kesiswaan
-- Description: Mengimpor teks persis CP Bahasa Indonesia Fase D dari PDF resmi
--              docs/cp/KepKaBSKAP-046_2025-ttg-CP.pdf (halaman 96-97)
--              dengan status 'menunggu_verifikasi' dan is_active = FALSE.
--              Admin harus mencocokkan dan memverifikasi sebelum aktif.
-- ==============================================================================

INSERT INTO kurikulum.cp_references (
    id, subject_code, subject_name, fase, elemen, cp_text, source_ref, source_page,
    verification_status, is_active, created_at, updated_at
) VALUES
(
    'cp-official-bi-d-1',
    'BI',
    'Bahasa Indonesia',
    'D',
    'Menyimak',
    'Menganalisis gagasan, pandangan, arahan, dan/atau pesan dari teks nonsastra berbentuk teks aural (teks yang dibacakan dan/atau didengarkan); dan menganalisis unsur intrinsik teks sastra berbentuk teks aural.',
    'Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — III.1. Bahasa Indonesia Fase D)',
    '96-97',
    'menunggu_verifikasi',
    FALSE,
    NOW(),
    NOW()
),
(
    'cp-official-bi-d-2',
    'BI',
    'Bahasa Indonesia',
    'D',
    'Membaca dan Memirsa',
    'Menganalisis informasi berupa gagasan, pandangan, arahan, dan/atau pesan dari berbagai tipe teks berwujud teks visual dan/atau audiovisual untuk menemukan makna yang tersurat dan tersirat; menginterpretasi informasi untuk mengungkapkan kepedulian dan/atau pendapat pro/kontra dari berbagai tipe teks berwujud teks visual dan/atau audiovisual; dan mengevaluasi kualitas dan/atau kredibilitas dari berbagai tipe teks berwujud teks visual dan/atau audiovisual menggunakan sumber informasi lain.',
    'Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — III.1. Bahasa Indonesia Fase D)',
    '97',
    'menunggu_verifikasi',
    FALSE,
    NOW(),
    NOW()
),
(
    'cp-official-bi-d-3',
    'BI',
    'Bahasa Indonesia',
    'D',
    'Berbicara dan Mempresentasikan',
    'Mempresentasikan gagasan, pandangan, arahan, dan/atau pesan untuk tujuan pengajuan usul dan pemberian solusi dalam bentuk monolog, dialog logis, dan/atau berbagai tipe teks secara kritis dan kreatif; dan menyajikan ungkapan kepedulian dari berbagai tipe teks dan/atau teks multimodal.',
    'Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — III.1. Bahasa Indonesia Fase D)',
    '97',
    'menunggu_verifikasi',
    FALSE,
    NOW(),
    NOW()
),
(
    'cp-official-bi-d-4',
    'BI',
    'Bahasa Indonesia',
    'D',
    'Menulis',
    'Menulis gagasan, pandangan, arahan, pesan, pengalaman, dan/atau imajinasi dalam berbagai tipe teks secara logis, kritis, kreatif, menarik, dan/atau indah; menulis ungkapan kepedulian dan/atau pendapat pro/kontra dalam berbagai tipe teks berbentuk teks multimodal; dan menggunakan kosakata baru yang memiliki makna denotatif, konotatif, dan kiasan untuk menulis.',
    'Kepka BSKAP Nomor 046/H/KR/2025 (Lampiran II — III.1. Bahasa Indonesia Fase D)',
    '97',
    'menunggu_verifikasi',
    FALSE,
    NOW(),
    NOW()
)
ON CONFLICT (id) DO NOTHING;
