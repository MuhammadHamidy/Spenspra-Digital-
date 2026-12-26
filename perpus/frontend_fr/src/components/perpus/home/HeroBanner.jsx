'use client';

import React, { useState, useEffect } from 'react';
import { CalendarBlank, CaretLeft, CaretRight, Newspaper } from '@phosphor-icons/react';
import { Badge, Button } from '@/components/ui';
import Modal from '@/components/Modal';
import {
  bannersApi,
  formatBannerDate,
  getBannerCategoryMeta,
  resolveBannerImageUrl,
} from '@/lib/features/library/api/bannersApi';

const DEFAULT_SLIDES = [
  {
    id: 'default-1',
    category: 'INFORMASI',
    title: 'Buka Buku,\nBuka Duniamu.',
    subtitle: 'Temukan pengetahuan, dan inspirasi baru di setiap halaman.',
    content: '',
    event_date: '',
    bgImage:
      'https://images.unsplash.com/photo-1521587760476-6c12a4b040da?w=1600&auto=format&fit=crop&q=80',
  },
  {
    id: 'default-2',
    category: 'INFORMASI',
    title: 'Literasi Digital,\nKunci Masa Depan.',
    subtitle: 'Jelajahi ribuan koleksi buku fisik dan sumber rujukan akademis terbaik.',
    content: '',
    event_date: '',
    bgImage:
      'https://images.unsplash.com/photo-1507842229450-76c11c1d0450?w=1600&auto=format&fit=crop&q=80',
  },
  {
    id: 'default-3',
    category: 'KEGIATAN',
    title: 'Ruang Nyaman,\nInspirasi Tanpa Batas.',
    subtitle: 'Suasana belajar dan riset modern ramah siswa di SMPN 1 Prambon.',
    content: '',
    event_date: '',
    bgImage:
      'https://images.unsplash.com/photo-1568667256549-094345857637?w=1600&auto=format&fit=crop&q=80',
  },
];

export default function HeroBanner() {
  const [slides, setSlides] = useState(DEFAULT_SLIDES);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [detailSlide, setDetailSlide] = useState(null);

  useEffect(() => {
    let active = true;
    bannersApi
      .listPublic({ highlighted: true })
      .then((items) => {
        if (!active || !Array.isArray(items) || items.length === 0) return;
        const mapped = items.map((item, idx) => ({
          id: item.id,
          category: item.category || 'INFORMASI',
          title: item.title || 'Informasi Perpustakaan',
          subtitle: item.subtitle || '',
          content: item.content || '',
          event_date: item.event_date || '',
          bgImage:
            resolveBannerImageUrl(item.image_url) ||
            DEFAULT_SLIDES[idx % DEFAULT_SLIDES.length].bgImage,
        }));
        setSlides(mapped);
        setCurrentSlide(0);
      })
      .catch(() => {
        // Tetap tampilkan DEFAULT_SLIDES jika API belum tersedia atau kosong
      });

    return () => {
      active = false;
    };
  }, []);

  const prevSlide = () => {
    setCurrentSlide((prev) => (prev === 0 ? slides.length - 1 : prev - 1));
  };

  const nextSlide = () => {
    setCurrentSlide((prev) => (prev === slides.length - 1 ? 0 : prev + 1));
  };

  const safeIndex = currentSlide < slides.length ? currentSlide : 0;
  const slide = slides[safeIndex];
  const catMeta = getBannerCategoryMeta(slide.category);
  const formattedDate = formatBannerDate(slide.event_date);

  return (
    <section className="w-full max-w-[1200px] mx-auto px-4 sm:px-6 mt-6">
      <div className="card relative overflow-hidden" style={{ padding: 0 }}>
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-stretch w-full">
          {/* Slide Content */}
          <div className="lg:col-span-6 p-6 sm:p-8 lg:p-10 flex flex-col justify-center space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={catMeta.tone}>{catMeta.label}</Badge>
              <Badge category="akademik">SMPN 1 Prambon</Badge>
              {formattedDate && (
                <Badge tone="info" className="inline-flex items-center gap-1">
                  <CalendarBlank size={13} weight="duotone" aria-hidden="true" />
                  <span>{formattedDate}</span>
                </Badge>
              )}
            </div>

            <h1 className="hero-title whitespace-pre-line m-0">{slide.title}</h1>

            {slide.subtitle && (
              <p className="hero-subtitle max-w-xl m-0">{slide.subtitle}</p>
            )}

            {/* Carousel Navigation Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              {slide.content && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setDetailSlide(slide)}
                  startIcon={<Newspaper size={16} weight="duotone" aria-hidden="true" />}
                >
                  Baca Selengkapnya
                </Button>
              )}
              {slides.length > 1 && (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={prevSlide}
                    aria-label="Slide sebelumnya"
                    startIcon={<CaretLeft size={16} weight="duotone" aria-hidden="true" />}
                  >
                    Sebelumnya
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={nextSlide}
                    aria-label="Slide berikutnya"
                    endIcon={<CaretRight size={16} weight="duotone" aria-hidden="true" />}
                  >
                    Berikutnya
                  </Button>
                  <div
                    className="flex items-center gap-1.5 px-2"
                    aria-label={`Slide ${safeIndex + 1} dari ${slides.length}`}
                  >
                    {slides.map((s, idx) => (
                      <button
                        key={s.id || idx}
                        type="button"
                        onClick={() => setCurrentSlide(idx)}
                        aria-label={`Pilih slide ${idx + 1}`}
                        style={{
                          minHeight: '8px',
                          height: '8px',
                          padding: 0,
                          width: idx === safeIndex ? '24px' : '8px',
                        }}
                        className={`rounded-full transition-all duration-300 cursor-pointer border-0 ${
                          idx === safeIndex
                            ? 'bg-[var(--primary)]'
                            : 'bg-[var(--border-strong)] hover:bg-[var(--primary-hover)]'
                        }`}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Slide Visual - Full-bleed menyatu dengan kartu hero */}
          <div className="lg:col-span-6 relative min-h-[220px] sm:min-h-[260px] lg:min-h-[320px] overflow-hidden bg-[var(--bg)]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={slide.bgImage}
              alt={slide.title.replace(/\n/g, ' ')}
              className="absolute inset-0 w-full h-full object-cover transition-opacity duration-300"
            />
            <div
              className="hidden lg:block pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-[var(--surface)] to-transparent"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      {/* Modal Detail Berita / Kegiatan dari Slider */}
      <Modal
        isOpen={Boolean(detailSlide)}
        onClose={() => setDetailSlide(null)}
        title={detailSlide?.title?.replace(/\n/g, ' ') || 'Detail Informasi'}
        subtitle={
          detailSlide
            ? `${getBannerCategoryMeta(detailSlide.category).label}${
                detailSlide.event_date ? ` • ${formatBannerDate(detailSlide.event_date)}` : ''
              }`
            : ''
        }
        size="lg"
        footerActions={
          <Button variant="secondary" size="sm" onClick={() => setDetailSlide(null)}>
            Tutup
          </Button>
        }
      >
        {detailSlide && (
          <div className="space-y-4">
            {detailSlide.bgImage && (
              <div className="relative aspect-[16/9] w-full rounded-[var(--radius-md)] overflow-hidden border border-[var(--border)] bg-[var(--bg)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={detailSlide.bgImage}
                  alt={detailSlide.title.replace(/\n/g, ' ')}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            {detailSlide.subtitle && (
              <p className="text-sm font-medium text-[var(--primary)] m-0">
                {detailSlide.subtitle}
              </p>
            )}
            {detailSlide.content && (
              <p className="text-sm text-[var(--text)] leading-relaxed whitespace-pre-line m-0">
                {detailSlide.content}
              </p>
            )}
          </div>
        )}
      </Modal>
    </section>
  );
}
