'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import { apiRequest } from '@/lib/api';

interface IncidentRow {
  id: string;
  incident_code: string;
  incident_type: string;
  severity: string;
  status: string;
  title: string;
  description: string;
  root_cause: string;
  resolution_notes: string;
}

export default function IncidentsPage() {
  const qc = useQueryClient();
  const [simResult, setSimResult] = useState<Record<string, unknown> | null>(null);

  const query = useQuery({
    queryKey: ['incidents'],
    queryFn: () => apiRequest<IncidentRow[]>('/integrations/incidents'),
  });

  const simMutation = useMutation({
    mutationFn: (scenario: string) =>
      apiRequest<Record<string, unknown>>('/integrations/incidents/simulate', {
        method: 'POST',
        body: JSON.stringify({ scenario }),
      }),
    onSuccess: (d) => {
      setSimResult(d);
      qc.invalidateQueries({ queryKey: ['incidents'] });
    },
  });

  const resolveMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/integrations/incidents/${id}/resolve`, {
        method: 'POST',
        body: JSON.stringify({
          rootCause: 'Verified root cause via stock ledger & QA batch audit.',
          resolutionNotes: 'Corrective action applied and regression safeguards verified.',
        }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['incidents'] }),
  });

  return (
    <AppShell
      title="Incident Simulation & Recovery Center"
      subtitle="Verify stock ledger parity, duplicate receipt guards, contention locks, and operational recovery"
    >
      <div className="mb-6 rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-amber-600" />
          <h2 className="font-display text-base font-bold text-stone-950">Run Controlled Operational Safeguard Check</h2>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { id: 'stock_mismatch_audit', label: 'Audit Stock vs Ledger Parity' },
            { id: 'duplicate_receipt_guard', label: 'Test Duplicate Receipt Guard' },
            { id: 'concurrent_over_allocation_guard', label: 'Test Over-Allocation Lock' },
            { id: 'supplier_delay_impact', label: 'Simulate Supplier Delay Alert' },
          ].map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => simMutation.mutate(s.id)}
              className="rounded-xl border border-[#D8D4CB] bg-[#FAF9F6] px-4 py-3 text-left text-xs font-semibold text-stone-900 hover:border-amber-500 hover:bg-amber-50/40 cursor-pointer transition-colors"
            >
              {s.label}
            </button>
          ))}
        </div>

        {simResult && (
          <pre className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 font-mono text-xs text-emerald-950 overflow-x-auto">
            {JSON.stringify(simResult, null, 2)}
          </pre>
        )}
      </div>

      <div className="space-y-4">
        {(query.data || []).map((inc) => (
          <div key={inc.id} className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="h-4 w-4 text-rose-600" />
                <span className="font-mono text-xs font-bold text-stone-950">{inc.incident_code}</span>
                <StatusBadge status={inc.severity} />
                <StatusBadge status={inc.status} />
              </div>
              {inc.status !== 'resolved' && (
                <button
                  type="button"
                  onClick={() => resolveMutation.mutate(inc.id)}
                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Mark Resolved
                </button>
              )}
            </div>
            <h3 className="font-display text-base font-bold text-stone-950">{inc.title}</h3>
            <p className="text-sm text-stone-600">{inc.description}</p>
            {inc.root_cause && (
              <div className="rounded-lg bg-[#FAF9F6] border border-[#ECE9E1] px-3.5 py-2 text-xs text-stone-700">
                <strong>Root Cause:</strong> {inc.root_cause}
              </div>
            )}
          </div>
        ))}
      </div>
    </AppShell>
  );
}
