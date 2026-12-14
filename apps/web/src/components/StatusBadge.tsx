'use client';

import React from 'react';

const TONE_MAP: Record<string, { bg: string; text: string; dot: string }> = {
  passed: { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800', dot: 'bg-emerald-600' },
  completed: { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800', dot: 'bg-emerald-600' },
  received: { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800', dot: 'bg-emerald-600' },
  dispatched: { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800', dot: 'bg-emerald-600' },
  delivered: { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800', dot: 'bg-emerald-600' },
  active: { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800', dot: 'bg-emerald-600' },
  healthy: { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800', dot: 'bg-emerald-600' },
  resolved: { bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800', dot: 'bg-emerald-600' },
  ready: { bg: 'bg-sky-50 border-sky-200', text: 'text-sky-800', dot: 'bg-sky-600' },
  sent: { bg: 'bg-sky-50 border-sky-200', text: 'text-sky-800', dot: 'bg-sky-600' },
  approved: { bg: 'bg-sky-50 border-sky-200', text: 'text-sky-800', dot: 'bg-sky-600' },
  released: { bg: 'bg-sky-50 border-sky-200', text: 'text-sky-800', dot: 'bg-sky-600' },
  reserved: { bg: 'bg-amber-50 border-amber-200', text: 'text-amber-800', dot: 'bg-amber-600' },
  validated: { bg: 'bg-slate-100 border-slate-200', text: 'text-slate-700', dot: 'bg-slate-500' },
  pending: { bg: 'bg-amber-50 border-amber-200', text: 'text-amber-800', dot: 'bg-amber-500' },
  pending_approval: { bg: 'bg-amber-50 border-amber-200', text: 'text-amber-800', dot: 'bg-amber-500' },
  partially_received: { bg: 'bg-amber-50 border-amber-200', text: 'text-amber-800', dot: 'bg-amber-500' },
  investigating: { bg: 'bg-amber-50 border-amber-200', text: 'text-amber-800', dot: 'bg-amber-600' },
  reorder: { bg: 'bg-amber-50 border-amber-200', text: 'text-amber-800', dot: 'bg-amber-600' },
  hold: { bg: 'bg-rose-50 border-rose-200', text: 'text-rose-800', dot: 'bg-rose-600' },
  failed: { bg: 'bg-rose-50 border-rose-200', text: 'text-rose-800', dot: 'bg-rose-600' },
  rejected: { bg: 'bg-rose-50 border-rose-200', text: 'text-rose-800', dot: 'bg-rose-600' },
  blocked: { bg: 'bg-rose-50 border-rose-200', text: 'text-rose-800', dot: 'bg-rose-600' },
  shortage: { bg: 'bg-rose-50 border-rose-200', text: 'text-rose-800', dot: 'bg-rose-600' },
  open: { bg: 'bg-rose-50 border-rose-200', text: 'text-rose-800', dot: 'bg-rose-600' },
  high: { bg: 'bg-rose-50 border-rose-200', text: 'text-rose-800', dot: 'bg-rose-600' },
  critical: { bg: 'bg-rose-100 border-rose-300', text: 'text-rose-900', dot: 'bg-rose-700' },
  archived: { bg: 'bg-stone-100 border-stone-200', text: 'text-stone-600', dot: 'bg-stone-400' },
  cancelled: { bg: 'bg-stone-100 border-stone-200', text: 'text-stone-600', dot: 'bg-stone-400' },
};

export function StatusBadge({ status }: { status: string }) {
  const key = status.toLowerCase();
  const tone = TONE_MAP[key] || {
    bg: 'bg-stone-100 border-stone-200',
    text: 'text-stone-700',
    dot: 'bg-stone-500',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize whitespace-nowrap ${tone.bg} ${tone.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
      {status.replace(/_/g, ' ')}
    </span>
  );
}
