'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft,
  CheckCircle,
  Exam,
  PaperPlaneTilt,
  WarningCircle,
} from '@phosphor-icons/react';
import Navbar from '@/components/perpus/home/Navbar';
import PerpusFooterMain from '@/components/perpus/home/PerpusFooterMain';
import { Badge, Button, PageHeader, Panel, Tile } from '@/components/ui';
import { PageBackgroundDecor } from '@/components/MotionPrimitives';
import { loansApi } from '@/lib/features/library/api/loansApi';
import { tokenStorage } from '@/lib/common/tokenStorage';

export default function PeminjamanQuizPage() {
  const params = useParams();
  const router = useRouter();
  const loanId = params?.id;

  const [loan, setLoan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [user, setUser] = useState(null);
  const [validationError, setValidationError] = useState('');
  const [successToast, setSuccessToast] = useState('');

  const [questions, setQuestions] = useState([]);
  const [answers, setAnswers] = useState({});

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
        };
      }

      const statusUpper = (loanData.status || '').toUpperCase();
      const isSelesai =
        statusUpper === 'RETURNED' ||
        statusUpper === 'SELESAI' ||
        statusUpper === 'SELESAI DI PINJAM';

      if (!isSelesai) {
        setError(
          'Kuis pemahaman hanya dapat diakses setelah buku selesai dikembalikan ke perpustakaan.'
        );
        setLoading(false);
        return;
      }

      setLoan(loanData);

      const bTitle = loanData.book_title || loanData.title || 'Etika Politik';
      const bAuthor = loanData.book_author || loanData.author || 'Franz Magnis-Suseno';

      const defaultQuestions = [
        { id: 1, text: `Apa arti ${bTitle} yang kamu ketahui?` },
        { id: 2, text: `Jelaskan definisi ${bTitle} menurut ${bAuthor}!` },
        { id: 3, text: `Sebutkan apa saja yang memengaruhi ${bTitle}?` },
        { id: 4, text: `Bagaimana penerapan materi ${bTitle} dalam kehidupan sehari-hari?` },
        {
          id: 5,
          text: 'Pesan moral atau pembelajaran utama apa yang Anda dapatkan dari buku ini?',
        },
      ];

      setQuestions(defaultQuestions);
      const initialAnswers = {};
      defaultQuestions.forEach((q) => {
        initialAnswers[q.id] = '';
      });
      setAnswers(initialAnswers);
    } catch (err) {
      console.warn('Gagal memuat data kuis:', err);
      setError('Terjadi kendala saat memuat kuis buku.');
    } finally {
      setLoading(false);
    }
  }, [loanId]);

  useEffect(() => {
    loadLoanData();
  }, [loadLoanData]);

  const handleAnswerChange = (qId, val) => {
    setAnswers((prev) => ({
      ...prev,
      [qId]: val,
    }));
    if (validationError) setValidationError('');
  };

  const handleSubmitQuiz = async (e) => {
    e.preventDefault();

    const emptyQuestion = questions.find((q) => !answers[q.id] || !answers[q.id].trim());
    if (emptyQuestion) {
      setValidationError('Semua pertanyaan kuis wajib diisi sebelum mengirim jawaban.');
      return;
    }

    setIsSubmitting(true);
    setValidationError('');

    try {
      await loansApi.submitQuiz({
        loan_id: loanId,
        book_id: loan?.book_id,
        answers,
      });

      setSuccessToast('Jawaban kuis Anda berhasil dikirim! Mengalihkan ke halaman peminjaman...');
      setTimeout(() => {
        router.push('/peminjaman');
      }, 2000);
    } catch (err) {
      setValidationError(err.message || 'Gagal mengirim jawaban kuis. Silakan coba lagi.');
      setIsSubmitting(false);
    }
  };

  const answeredCount = questions.filter((q) => answers[q.id] && answers[q.id].trim()).length;
  const bookTitle = loan?.book_title || loan?.title || 'Evaluasi Bacaan';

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
          badge="Evaluasi Pemahaman"
          title="Quiz"
          keyword="Quiz"
          subtitle="Harap isi quiz dengan benar dan tepat..."
          metaBadges={
            !loading && !error && loan
              ? [{ label: bookTitle, tone: 'info' }]
              : []
          }
        />

        {successToast && (
          <div className="alert alert-success" role="status">
            <CheckCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
            <span>{successToast}</span>
          </div>
        )}

        {error ? (
          <Panel
            title="Akses Quiz Dibatasi"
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
                <Button variant="primary" href="/peminjaman">
                  Kembali ke Riwayat Peminjaman
                </Button>
              </div>
            </Tile>
          </Panel>
        ) : loading ? (
          <Panel
            title="Memuat Pertanyaan Quiz"
            icon={<Exam size={20} weight="duotone" aria-hidden="true" />}
          >
            <div className="space-y-4">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="skeleton h-28 w-full" />
              ))}
            </div>
          </Panel>
        ) : (
          <Panel
            title="Daftar Pertanyaan Quiz"
            subtitle={`Buku: ${bookTitle}`}
            icon={<Exam size={20} weight="duotone" aria-hidden="true" />}
            badges={
              <Badge tone="info">
                {answeredCount} / {questions.length} Terjawab
              </Badge>
            }
          >
            <form onSubmit={handleSubmitQuiz} className="space-y-4">
              {questions.map((q, idx) => (
                <Tile key={q.id} category="siswa" className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="info">Pertanyaan {idx + 1}</Badge>
                  </div>
                  <div className="field">
                    <label htmlFor={`quiz-question-${q.id}`} className="label required">
                      {q.text}
                    </label>
                    <textarea
                      id={`quiz-question-${q.id}`}
                      rows={3}
                      value={answers[q.id] || ''}
                      onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                      placeholder="Masukkan jawaban anda disini....."
                      disabled={isSubmitting}
                      className="textarea leading-relaxed"
                    />
                  </div>
                </Tile>
              ))}

              {validationError && (
                <div className="alert alert-danger" role="alert">
                  <WarningCircle size={20} weight="duotone" className="shrink-0" aria-hidden="true" />
                  <span>{validationError}</span>
                </div>
              )}

              <div className="actions justify-end pt-2">
                <Button variant="secondary" href="/peminjaman" disabled={isSubmitting}>
                  Kembali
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
        )}
      </main>

      <PerpusFooterMain />
    </div>
  );
}
