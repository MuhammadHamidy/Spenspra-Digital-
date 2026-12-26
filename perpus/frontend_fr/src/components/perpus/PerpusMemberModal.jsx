'use client';

import React from 'react';
import { UsersThree, X } from '@phosphor-icons/react';
import { Badge, Button, Tile } from '@/components/ui';

export default function PerpusMemberModal({
  showMemberModal,
  setShowMemberModal,
  registeredMembers,
  handleSelectRegisteredMember,
}) {
  if (!showMemberModal) return null;

  return (
    <div className="modal-overlay">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="member-modal-title"
        className="modal"
      >
        <div className="modal-head">
          <div className="flex items-center gap-3 min-w-0">
            <span className="panel-head__icon" aria-hidden="true">
              <UsersThree size={20} weight="duotone" />
            </span>
            <div className="min-w-0">
              <h3 id="member-modal-title" className="card-title m-0 truncate">
                Pilih Anggota Terdaftar
              </h3>
              <p className="modal-subtitle truncate m-0">
                Pilih salah satu akun anggota di database perpustakaan
              </p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowMemberModal(false)}
            aria-label="Tutup"
            className="btn-icon shrink-0"
          >
            <X size={18} weight="duotone" aria-hidden="true" />
          </Button>
        </div>

        <div className="modal-body">
          {registeredMembers.length === 0 ? (
            <div className="kv-panel py-8 text-center">
              <p className="hint m-0">Memuat data anggota dari server...</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
              {registeredMembers.map((m) => (
                <Tile
                  key={m.id || m.member_code}
                  category="siswa"
                  onClick={() => handleSelectRegisteredMember(m)}
                  className="w-full p-3 flex items-center justify-between gap-3 rounded-[var(--radius-card)]!"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--primary)] font-semibold text-xs uppercase shrink-0">
                      {m.full_name?.slice(0, 2) || 'MB'}
                    </div>
                    <div className="min-w-0">
                      <h4 className="list-title truncate m-0">{m.full_name}</h4>
                      <p className="list-meta tabular-nums truncate m-0">
                        NISN: {m.identity_number || m.member_code} • Kelas:{' '}
                        {m.class_name || m.address || 'Siswa'}
                      </p>
                    </div>
                  </div>
                  <Badge category="siswa" useToneVar className="shrink-0">
                    Pilih
                  </Badge>
                </Tile>
              ))}
            </div>
          )}
        </div>

        <div className="modal-foot">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setShowMemberModal(false)}
          >
            Tutup
          </Button>
        </div>
      </div>
    </div>
  );
}
