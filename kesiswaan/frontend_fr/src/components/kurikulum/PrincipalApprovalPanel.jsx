'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle, WarningCircle } from '@phosphor-icons/react';
import { Badge, Button, Panel, Tile } from '@/components/ui';
import { kurikulumApi } from '@/lib/kurikulumApi';

export default function PrincipalApprovalPanel({ onApproved, onBanner }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [notes, setNotes] = useState({});

  const loadPending = useCallback(async () => {
    setLoading(true);
    try {
      const res = await kurikulumApi.listPrincipalApprovals('PENDING');
      setItems(res?.success && Array.isArray(res.data) ? res.data : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPending();
  }, [loadPending]);

  const handleDecision = async (doc, decision) => {
    const note = String(notes[doc.id] || '').trim();
    if (decision === 'REVISION_REQUESTED' && !note) {
      onBanner?.({ type: 'error', message: 'Isi catatan revisi terlebih dahulu sebelum mengembalikan ke guru.' });
      return;
    }
    setBusyId(doc.id);
    try {
      const res = await kurikulumApi.reviewPrincipalApproval(doc.id, { decision, note });
      if (res?.success) {
        onBanner?.({
          type: 'success',
          message:
            decision === 'APPROVED'
              ? `"${doc.title}" disetujui & ditandatangani (${res.data?.principal_signature_code || 'TTD'}).`
              : `Catatan revisi dikirim ke guru untuk "${doc.title}".`,
        });
        await loadPending();
        onApproved?.();
      } else {
        onBanner?.({ type: 'error', message: res?.error?.message || 'Gagal memproses pengesahan.' });
      }
    } catch (err) {
      onBanner?.({ type: 'error', message: err?.message || 'Gagal menghubungi server.' });
    } finally {
      setBusyId('');
    }
  };

  if (!loading && items.length === 0) return null;

  return (
    <Panel
      title="Menunggu Persetujuan & TTD Kepala Sekolah"
      subtitle="Modul Ajar yang sudah disimpan guru akan tampil di Jurnal Presensi setelah disetujui & ditandatangani."
      icon={<CheckCircle size={20} weight="duotone" aria-hidden="true" />}
      badges={<Badge tone="warning">{items.length} Menunggu</Badge>}
    >
      {loading ? (
        <div className="list-meta">Memuat daftar pengesahan...</div>
      ) : (
        <div className="space-y-3">
          {items.map((doc) => (
            <Tile key={doc.id} tone="primary" className="space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="list-title m-0">{doc.title}</h3>
                  <p className="list-meta m-0">
                    {doc.teacher_name || 'Guru'} · {doc.subject_name || doc.subject_code} · Kelas {doc.grade_level} · v{doc.version || 1}
                  </p>
                </div>
                <Badge tone="warning">Menunggu TTD</Badge>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={notes[doc.id] || ''}
                  onChange={(e) => setNotes((p) => ({ ...p, [doc.id]: e.target.value }))}
                  placeholder="Catatan pengesahan atau alasan revisi..."
                  className="input flex-1 min-w-[200px]"
                />
                <Button
                  variant="primary"
                  size="sm"
                  disabled={busyId === doc.id}
                  onClick={() => handleDecision(doc, 'APPROVED')}
                  startIcon={<CheckCircle size={14} weight="duotone" />}
                >
                  {busyId === doc.id ? 'Memproses...' : 'Setujui & TTD'}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={busyId === doc.id}
                  onClick={() => handleDecision(doc, 'REVISION_REQUESTED')}
                  startIcon={<WarningCircle size={14} weight="duotone" />}
                >
                  Minta Revisi
                </Button>
              </div>
            </Tile>
          ))}
        </div>
      )}
    </Panel>
  );
}
