'use client';

import React from 'react';

export default function ImportTabs({ activeTab, onTabChange }) {
  return (
    <div className="tabs max-w-sm">
      <button
        type="button"
        onClick={() => onTabChange('students')}
        className={`tab flex-1 justify-center ${activeTab === 'students' ? 'is-active' : ''}`}
      >
        Import Data Siswa
      </button>
      <button
        type="button"
        onClick={() => onTabChange('teachers')}
        className={`tab flex-1 justify-center ${activeTab === 'teachers' ? 'is-active' : ''}`}
      >
        Import Data Guru
      </button>
    </div>
  );
}
