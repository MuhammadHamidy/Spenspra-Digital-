'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ArrowsClockwise, ClockCounterClockwise } from '@phosphor-icons/react';
import { Badge, Button, PageHeader, Panel } from '@/components/ui';
import { httpClient } from '@/lib/common/httpClient';

const AUDIT_CATEGORIES = [
  { value: 'ALL', label: 'Semua Kategori' },
  { value: 'AUTH', label: 'Autentikasi & Login' },
  { value: 'IDENTITY', label: 'Perubahan Identitas & Periode' },
  { value: 'ACCESS', label: 'Akses Aplikasi' },
  { value: 'BARCODE', label: 'Penerbitan & Cetak Barcode' },
];

const AUDIT_LOG_TONE = {
  AUTH: 'akademik',
  IDENTITY: 'siswa',
  ACCESS: 'admin',
  BARCODE: 'barcode',
};

export default function AuditLogPage() {
  const [category, setCategory] = useState('ALL');
  const [search, setSearch] = useState('');
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (category && category !== 'ALL') params.set('category', category);
      if (search.trim()) params.set('search', search.trim());
      params.set('limit', '100');
      const qs = params.toString();
      const res = await httpClient.get(`/audit-log${qs ? `?${qs}` : ''}`);
      const items = Array.isArray(res?.data) ? res.data : [];
      setLogs(items);
    } catch (err) {
      setError(err?.message || 'Gagal memuat catatan audit dari server SSO.');
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [category, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLogs();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadLogs]);

  return (
    <div className="page space-y-6">
      <PageHeader
        badge="Keamanan & Audit"
        category="sso"
        title="Audit Log Sistem SSO (PRD FR-S7)"
        keyword="Audit Log"
        subtitle="Rekaman jejak aktivitas autentikasi, perubahan identitas civitas, periode akademik, dan akses aplikasi langsung dari basis data SSO."
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={loadLogs}
            loading={loading}
            startIcon={<ArrowsClockwise size={16} weight="duotone" aria-hidden="true" />}
          >
            Segarkan Log
          </Button>
        }
      />

      {/* Filter Bar */}
      <Panel>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <input
              type="text"
              placeholder="Cari aktivitas, pelaku, atau detail..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input w-full sm:w-72"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="input w-auto"
            >
              {AUDIT_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          <Badge category="data">
            Menampilkan {logs.length} catatan audit
          </Badge>
        </div>
      </Panel>

      {error && (
        <div className="alert alert-danger">
          <span>{error}</span>
        </div>
      )}

      {/* Tabel Audit Log */}
      <Panel
        title="Riwayat Aktivitas Terkini"
        icon={<ClockCounterClockwise size={20} weight="duotone" />}
      >
        {loading && logs.length === 0 ? (
          <div className="empty">Memuat catatan audit dari server...</div>
        ) : logs.length === 0 ? (
          <div className="empty">
            Belum ada catatan audit sistem yang cocok dengan filter saat ini.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Pelaku (Actor)</th>
                  <th>Aksi</th>
                  <th>Entitas</th>
                  <th>Detail Perubahan</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td>
                      <span className="list-meta">
                        {log.timestamp || (log.created_at ? new Date(log.created_at).toLocaleString('id-ID') : '-')}
                      </span>
                    </td>
                    <td>
                      <p className="list-title">{log.actor || '-'}</p>
                      <Badge category="admin">{log.actor_role || log.actorRole || '-'}</Badge>
                    </td>
                    <td>
                      <Badge category={AUDIT_LOG_TONE[log.category] || 'akademik'}>
                        {log.action}
                      </Badge>
                    </td>
                    <td>
                      <span className="list-meta">{log.entity}</span>
                    </td>
                    <td className="max-w-md">{log.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
