'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRight, CalendarBlank, Newspaper, Star } from '@phosphor-icons/react';
import { Badge, Button } from '@/components/ui';
import Modal from '@/components/Modal';
import {
  bannersApi,
  formatBannerDate,
  getBannerCategoryMeta,
  resolveBannerImageUrl,
} from '@/lib/features/library/api/bannersApi';

export default function BeritaKegiatanSection() {
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);

  useEffect(() => {
    let active = true;
    bannersApi
      .listPublic()
      .then((rows) => {
        if (active && Array.isArray(rows) && rows.length > 0) {
          setItems(rows.slice(0, 6));
        }
      })
      .catch(() => {
        // Jangan tampilkan error jika belum ada berita kegiatan
      });
    return () => {
      active = false;
    };
  }, []);

  if (items.length === 0) return null;

  return (
    <section className="max-w-[1200px] mx-auto px-4 sm:px-6 mt-10">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="section-title">Berita &amp; Informasi Kegiatan</h2>
          <span className="section-accent" />
        </div>
        <Badge tone="info" className="inline-flex items-center gap-1.5">
          <Newspaper size={14} weight="duotone" aria-hidden="true" />
          <span>{items.length} Informasi</span>
        </Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {items.map((item) => {
          const catMeta = getBannerCategoryMeta(item.category);
          const imgUrl = resolveBannerImageUrl(item.image_url);
          const formattedDate = formatBannerDate(item.event_date);

          return (
            <article
              key={item.id}
              className="card card--interactive overflow-hidden flex flex-col justify-between h-full"
              style={{ padding: 0 }}
            >
              <div>
                <div className="relative aspect-[16/9] w-full bg-[var(--primary-soft)] overflow-hidden">
                  {imgUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imgUrl}
                      alt={item.title}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[var(--primary)]">
                      <Newspaper size={36} weight="duotone" aria-hidden="true" />
                    </div>
                  )}
                </div>

                <div className="p-4 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={catMeta.tone}>{catMeta.label}</Badge>
                    {item.is_highlighted && (
                      <Badge tone="warning" className="inline-flex items-center gap-1">
                        <Star size={12} weight="fill" aria-hidden="true" />
                        <span>Highlight</span>
                      </Badge>
                    )}
                  </div>

                  <h3 className="list-title m-0 line-clamp-2">{item.title}</h3>

                  {formattedDate && (
                    <p className="hint m-0 inline-flex items-center gap-1">
                      <CalendarBlank size={13} weight="duotone" aria-hidden="true" />
                      <span>{formattedDate}</span>
                    </p>
                  )}

                  {(item.subtitle || item.content) && (
                    <p className="list-meta m-0 line-clamp-2">
                      {item.subtitle || item.content}
                    </p>
                  )}
                </div>
              </div>

              <div className="px-4 pb-4 pt-2 border-t border-[var(--border)] flex justify-end">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelected(item)}
                  endIcon={<ArrowRight size={14} weight="bold" aria-hidden="true" />}
                >
                  Selengkapnya
                </Button>
              </div>
            </article>
          );
        })}
      </div>

      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.title || 'Detail Informasi'}
        subtitle={
          selected
            ? `${getBannerCategoryMeta(selected.category).label}${
                selected.event_date ? ` • ${formatBannerDate(selected.event_date)}` : ''
              }`
            : ''
        }
        size="lg"
        footerActions={
          <Button variant="secondary" size="sm" onClick={() => setSelected(null)}>
            Tutup
          </Button>
        }
      >
        {selected && (
          <div className="space-y-4">
            {resolveBannerImageUrl(selected.image_url) && (
              <div className="relative aspect-[16/9] w-full rounded-[var(--radius-md)] overflow-hidden border border-[var(--border)] bg-[var(--bg)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveBannerImageUrl(selected.image_url)}
                  alt={selected.title}
                  className="w-full h-full object-cover"
                />
              </div>
            )}
            {selected.subtitle && (
              <p className="text-sm font-medium text-[var(--primary)] m-0">
                {selected.subtitle}
              </p>
            )}
            {selected.content && (
              <p className="text-sm text-[var(--text)] leading-relaxed whitespace-pre-line m-0">
                {selected.content}
              </p>
            )}
            {selected.author_name && (
              <p className="hint m-0 pt-2 border-t border-[var(--border)]">
                Dipublikasikan oleh {selected.author_name}
              </p>
            )}
          </div>
        )}
      </Modal>
    </section>
  );
}
