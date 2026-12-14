'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardCheck } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import { ApiClientError, apiRequest } from '@/lib/api';

interface InspectionRow {
  id: string;
  inspection_number: string;
  batch_id: string;
  batch_number: string;
  batch_quality_status: string;
  sku: string;
  item_name: string;
  inspector_name: string;
  inspection_type: string;
  result: string;
  defect_count: number;
  sample_size: number;
  notes: string;
}

export default function QualityPage() {
  const qc = useQueryClient();
  const [batchId, setBatchId] = useState('');
  const [inspectionType, setInspectionType] = useState<'incoming' | 'in_process' | 'final'>('final');
  const [result, setResult] = useState<'passed' | 'hold' | 'failed'>('passed');
  const [defectCount, setDefectCount] = useState(0);
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const inspectionsQuery = useQuery({
    queryKey: ['quality-inspections'],
    queryFn: () => apiRequest<InspectionRow[]>('/quality/inspections'),
  });

  const batchesQuery = useQuery({
    queryKey: ['quality-batches'],
    queryFn: () => apiRequest<{ batches: Array<{ id: string; batch_number: string; sku: string; quality_status: string }> }>('/quality/batches'),
  });

  const inspectMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ inspectionNumber: string }>('/quality/inspections', {
        method: 'POST',
        body: JSON.stringify({
          batchId: batchId || batchesQuery.data?.batches?.[0]?.id,
          inspectionType,
          result,
          defectCount: Number(defectCount),
          sampleSize: 10,
          notes,
        }),
      }),
    onSuccess: (d) => {
      setFeedback({ ok: true, msg: `Inspection ${d.inspectionNumber} saved and batch status updated.` });
      setNotes('');
      qc.invalidateQueries({ queryKey: ['quality-inspections'] });
      qc.invalidateQueries({ queryKey: ['quality-batches'] });
    },
    onError: (err) => setFeedback({ ok: false, msg: err instanceof ApiClientError ? err.message : 'Inspection failed.' }),
  });

  const releaseMutation = useMutation({
    mutationFn: (bId: string) =>
      apiRequest(`/quality/batches/${bId}/release`, {
        method: 'POST',
        body: JSON.stringify({ notes: 'Rework verified and dimensional tolerances passed.' }),
      }),
    onSuccess: () => {
      setFeedback({ ok: true, msg: 'Quality hold lifted — batch cleared for dispatch.' });
      qc.invalidateQueries({ queryKey: ['quality-inspections'] });
      qc.invalidateQueries({ queryKey: ['quality-batches'] });
    },
    onError: (err) => setFeedback({ ok: false, msg: err instanceof ApiClientError ? err.message : 'Release blocked.' }),
  });

  return (
    <AppShell
      title="Quality Inspections & Hold Gate"
      subtitle="Log incoming, in-process, and final inspections; block or release batches for shipment"
    >
      {feedback && (
        <div
          className={`mb-4 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      {/* Log Inspection */}
      <div className="mb-6 rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-5 w-5 text-amber-600" />
          <h2 className="font-display text-base font-bold text-stone-950">Record Quality Inspection</h2>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-xs font-semibold uppercase text-stone-600">Target Batch</label>
            <select
              value={batchId || batchesQuery.data?.batches?.[0]?.id || ''}
              onChange={(e) => setBatchId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
            >
              {(batchesQuery.data?.batches || []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batch_number} ({b.sku} • {b.quality_status})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-stone-600">Stage</label>
            <select
              value={inspectionType}
              onChange={(e) => setInspectionType(e.target.value as typeof inspectionType)}
              className="mt-1 w-full rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
            >
              <option value="incoming">Incoming</option>
              <option value="in_process">In-Process</option>
              <option value="final">Final</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-stone-600">Decision</label>
            <select
              value={result}
              onChange={(e) => setResult(e.target.value as typeof result)}
              className="mt-1 w-full rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
            >
              <option value="passed">Passed (Release)</option>
              <option value="hold">Place on Hold</option>
              <option value="failed">Failed (Reject)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-stone-600">Defects Found</label>
            <input
              type="number"
              min={0}
              value={defectCount}
              onChange={(e) => setDefectCount(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => inspectMutation.mutate()}
              className="w-full rounded-lg bg-stone-950 px-4 py-2.5 text-xs font-bold text-white hover:bg-stone-800 cursor-pointer"
            >
              Submit Inspection
            </button>
          </div>
        </div>

        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Measurement findings, calibration notes, or hold justification..."
          className="w-full rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
        />
      </div>

      {/* Inspection Table */}
      <div className="rounded-2xl border border-[#E2DFD7] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2DFD7] bg-[#FAF9F6] text-xs font-semibold uppercase tracking-wider text-stone-500">
                <th className="px-4 py-3">QA #</th>
                <th className="px-4 py-3">Batch</th>
                <th className="px-4 py-3">Item</th>
                <th className="px-4 py-3">Stage</th>
                <th className="px-4 py-3">Inspector</th>
                <th className="px-4 py-3">Result</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {(inspectionsQuery.data || []).map((qa) => (
                <tr key={qa.id} className="hover:bg-[#FAF9F6]">
                  <td className="px-4 py-3 font-mono text-xs font-bold text-stone-950">{qa.inspection_number}</td>
                  <td className="px-4 py-3 font-mono text-xs text-stone-800">{qa.batch_number}</td>
                  <td className="px-4 py-3 text-xs text-stone-700">{qa.sku} — {qa.item_name}</td>
                  <td className="px-4 py-3 text-xs capitalize text-stone-600">{qa.inspection_type.replace(/_/g, ' ')}</td>
                  <td className="px-4 py-3 text-xs text-stone-700">{qa.inspector_name}</td>
                  <td className="px-4 py-3"><StatusBadge status={qa.batch_quality_status} /></td>
                  <td className="px-4 py-3 text-right">
                    {qa.batch_quality_status === 'hold' && (
                      <button
                        type="button"
                        onClick={() => releaseMutation.mutate(qa.batch_id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Release Hold
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
