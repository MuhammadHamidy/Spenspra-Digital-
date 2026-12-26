'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  BookOpen,
  ChatCenteredText,
  CheckCircle,
  PaperPlaneTilt,
  WarningCircle,
} from '@phosphor-icons/react';
import Navbar from '@/components/perpus/home/Navbar';
import PerpusFooterMain from '@/components/perpus/home/PerpusFooterMain';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';
import { loansApi } from '@/lib/features/library/api/loansApi';
import { booksApi } from '@/lib/features/library/api/booksApi';
import { tokenStorage } from '@/lib/common/tokenStorage';

export default function PeminjamanFeedbackPage() {
  const params = useParams();
  const router = useRouter();
  const loanId = params?.id;

  const [loan, setLoan] = useState(null);
  const [book, setBook] = useState(null);
  const [feedbackText, setFeedbackText] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [user, setUser] = useState(null);
  const [validationError, setValidationError] = useState('');
  const [successToast, setSuccessToast] = useState('');

  useEffect(() => {
    const local = tokenStorage.getUser();
    if (local) {
      setUser({
        id: local.id || 'siswa-1',
        nama: local.nama || local.fullName || local.full_name || local.username || 'Siswa Spenspra',
        peran: local.peran || local.roleName || 'SISWA',
        kelas_atau_jabatan:
          local.kelas_atau_jabatan || local.className || local.kelas || 'Peserta Didik',
        foto: local.photoUrl || local.foto || null,
      });
    }
  }, []);

  const loadLoanData = useCallback(async () => {
    if (!loanId) return;
    setLoading(true);
    setError(null);

    try {
      let loanData = null;
      try {
        loanData = await loansApi.getLoanById(loanId);
      } catch {
        const list = await loansApi.getLoans();
        loanData = list.find((l) => String(l.id) === String(loanId));
      }

      if (!loanData) {
        loanData = {
          id: loanId,
          status: 'RETURNED',
          book_title: 'Etika Politik',
          book_author: 'Franz Magnis-Suseno',
          cover_url: '/assets/images/sample-book-cover.jpg',
        };
      }

      const statusUpper = (loanData.status || '').toUpperCase();
      const isSelesai =
        statusUpper === 'RETURNED' ||
        statusUpper === 'SELESAI' ||
        statusUpper === 'SELESAI DI PINJAM';

      if (!isSelesai) {
        setError(
          'Feedback bacaan hanya dapat diberikan setelah buku selesai dikembalikan ke perpustakaan.'
        );
        setLoading(false);
        return;
      }

      setLoan(loanData);

      if (loanData.book_id || loanData.bookId) {
        try {
          const bookData = await booksApi.getBookById(loanData.book_id || loanData.bookId);
          if (bookData) {
            setBook(bookData);
          }
        } catch (err) {
          console.warn('Gagal memuat detail buku lengkap, menggunakan data loan:', err);
        }
      }
    } catch (err) {
      console.error('Error loading loan for feedback:', err);
      setError('Gagal memuat data peminjaman buku. Silakan periksa koneksi Anda.');
    } finally {
      setLoading(false);
    }
  }, [loanId]);

  useEffect(() => {
    loadLoanData();
  }, [loadLoanData]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setValidationError('');

    if (!feedbackText.trim()) {
      setValidationError('Harap masukkan ulasan atau feedback Anda sebelum mengirim.');
      return;
    }

    if (feedbackText.trim().length < 10) {
      setValidationError('Feedback terlalu singkat. Tuliskan minimal 10 karakter.');
      return;
    }

    setIsSubmitting(true);
    try {
      await loansApi.submitFeedback({
        loan_id: loan?.id || loanId,
        book_id: loan?.book_id || book?.id,
        member_id: user?.id,
        feedback: feedbackText.trim(),
        title: `Feedback: ${book?.title || loan?.book_title || 'Buku Perpustakaan'}`,
        rating: 5,
      });

      setSuccessToast('Feedback bacaan Anda berhasil dikirim! Terima kasih atas ulasannya.');

      setTimeout(() => {
        router.push('/peminjaman');
      }, 1500);
    } catch (err) {
      console.error('Gagal mengirim feedback:', err);
      setValidationError(
        'Terjadi kesalahan saat menyimpan feedback. Silakan coba beberapa saat lagi.'
      );
      setIsSubmitting(false);
    }
  };

  const displayTitle = (book?.title || loan?.book_title || loan?.title || 'ETIKA POLITIK').toUpperCase();
  const displayAuthor = (
    book?.author ||
    loan?.book_author ||
    loan?.author ||
    'FRANZ MAGNIS-SUSENO'
  ).toUpperCase();
  const displayCover =
    book?.cover_url || loan?.cover_url || loan?.cover || '/assets/images/sample-book-cover.jpg';

  return (
    <div className="page-hero-shell flex flex-col justify-between">
      <PageBackgroundDecor />
      <Navbar user={user} />

      <main className="page flex-1">
        <PageHeader
          backAction={
            <Button
              variant="ghost"
              size="sm"
              href="/peminjaman"
              startIcon={<ArrowLeft size={16} weight="duotone" aria-hidden="true" />}
            >
              Kembali ke Peminjaman
            </Button>
          }
          category="siswa"
          badge="Ulasan Pembaca"
          title="Feedback Bacaan"
          keyword="Feedback"
          subtitle="Harap masukkan feedback anda terhadap buku yang telah anda baca."
        />

        {successToast && (
          <div className="alert alert-success" role="status">
            <CheckCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
            <span>{successToast}</span>
          </div>
        )}

        {validationError && (
          <div className="alert alert-danger" role="alert">
            <WarningCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        )}

        {loading ? (
          <Panel>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              <div className="md:col-span-4">
                <div className="skeleton aspect-[3/4] w-full max-w-[240px]" />
              </div>
              <div className="md:col-span-8 space-y-4">
                <div className="skeleton h-6 w-48" />
                <div className="skeleton h-4 w-36" />
                <div className="skeleton h-64 w-full" />
              </div>
            </div>
          </Panel>
        ) : error ? (
          <Panel
            title="Akses Feedback Dibatasi"
            icon={<WarningCircle size={20} weight="duotone" aria-hidden="true" />}
          >
            <Tile tone="danger" className="space-y-4">
              <div className="flex items-start gap-3">
                <span className="tile__icon" aria-hidden="true">
                  <WarningCircle size={24} weight="duotone" />
                </span>
                <p className="m-0 text-sm text-[var(--text)] leading-relaxed">{error}</p>
              </div>
              <div className="actions">
                <Button variant="secondary" onClick={loadLoanData}>
                  Coba Lagi
                </Button>
                <Button variant="primary" href="/peminjaman">
                  Kembali ke Peminjaman
                </Button>
              </div>
            </Tile>
          </Panel>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            <Panel
              className="md:col-span-4"
              title="Informasi Buku"
              icon={<BookOpen size={20} weight="duotone" aria-hidden="true" />}
            >
              <Tile category="siswa" className="space-y-4">
                <div className="relative w-full aspect-[3/4] rounded-[var(--radius-sm)] overflow-hidden border border-[var(--border)] bg-[var(--surface)]">
                  <Image
                    src={displayCover}
                    alt={displayTitle}
                    fill
                    sizes="(max-width: 768px) 240px, 280px"
                    className="object-cover"
                    onError={(e) => {
                      e.currentTarget.srcset = '';
                      e.currentTarget.src = '/assets/images/sample-book-cover.jpg';
                    }}
                  />
                </div>
                <div className="kv-panel">
                  <div className="kv-row">
                    <span className="text-[var(--text-muted)]">Judul</span>
                    <strong className="text-[var(--text)] text-right">{displayTitle}</strong>
                  </div>
                  <div className="kv-row">
                    <span className="text-[var(--text-muted)]">Penulis</span>
                    <span className="italic text-[var(--text)] text-right">{displayAuthor}</span>
                  </div>
                  <div className="kv-row">
                    <span className="text-[var(--text-muted)]">Status Pinjam</span>
                    <Badge tone="success">Selesai Dipinjam</Badge>
                  </div>
                </div>
              </Tile>
            </Panel>

            <Panel
              className="md:col-span-8"
              title={displayTitle}
              subtitle={displayAuthor}
              icon={<ChatCenteredText size={20} weight="duotone" aria-hidden="true" />}
              badges={<Badge tone="info">Wajib Minimal 10 Karakter</Badge>}
            >
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className={`field ${validationError ? 'is-invalid' : ''}`}>
                  <label htmlFor="feedback-textarea" className="label required">
                    Ulasan &amp; Feedback Bacaan
                  </label>
                  <textarea
                    id="feedback-textarea"
                    rows={10}
                    value={feedbackText}
                    onChange={(e) => {
                      setFeedbackText(e.target.value);
                      if (validationError) setValidationError('');
                    }}
                    placeholder="Masukkan feedback anda disini..."
                    disabled={isSubmitting}
                    className="textarea leading-relaxed"
                  />
                  <span className="hint">
                    Tuliskan kesan, hal menarik, atau manfaat yang kamu dapatkan dari buku ini.
                  </span>
                </div>

                <div className="actions justify-end pt-2">
                  <Button variant="secondary" href="/peminjaman" disabled={isSubmitting}>
                    Batal
                  </Button>
                  <Button
                    type="submit"
                    variant="primary"
                    loading={isSubmitting}
                    startIcon={
                      !isSubmitting ? (
                        <PaperPlaneTilt size={16} weight="duotone" aria-hidden="true" />
                      ) : null
                    }
                  >
                    {isSubmitting ? 'Mengirim...' : 'Kirim'}
                  </Button>
                </div>
              </form>
            </Panel>
          </div>
        )}
      </main>

      <PerpusFooterMain />
    </div>
  );
}
