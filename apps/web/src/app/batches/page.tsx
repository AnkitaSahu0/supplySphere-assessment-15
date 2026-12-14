'use client';

import { useQuery } from '@tanstack/react-query';
import { GitBranch } from 'lucide-react';
import React from 'react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import { apiRequest } from '@/lib/api';

interface BatchRow {
  id: string;
  batch_number: string;
  sku: string;
  item_name: string;
  item_type: string;
  source_type: string;
  qty_initial: string;
  qty_available: string;
  base_unit_code: string;
  warehouse_code: string;
  bin_code: string | null;
  quality_status: string;
  manufactured_at: string;
}

interface GenealogyRow {
  id: string;
  parent_batch_number: string;
  parent_sku: string;
  child_batch_number: string;
  wo_number: string;
  consumed_qty: string;
  unit_code: string;
}

export default function BatchesPage() {
  const query = useQuery({
    queryKey: ['batches-genealogy'],
    queryFn: () => apiRequest<{ batches: BatchRow[]; genealogy: GenealogyRow[] }>('/quality/batches'),
  });

  return (
    <AppShell
      title="Production Batches & Lot Traceability"
      subtitle="Forward and backward lot genealogy across incoming raw materials and finished assemblies"
    >
      <div className="rounded-2xl border border-[#E2DFD7] bg-white shadow-xs overflow-hidden mb-6">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2DFD7] bg-[#FAF9F6] text-xs font-semibold uppercase tracking-wider text-stone-500">
                <th className="px-4 py-3">Batch / Lot #</th>
                <th className="px-4 py-3">SKU &amp; Item</th>
                <th className="px-4 py-3">Origin</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3 text-right">Available / Initial</th>
                <th className="px-4 py-3 text-right">QA Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {(query.data?.batches || []).map((b) => (
                <tr key={b.id} className="hover:bg-[#FAF9F6]">
                  <td className="px-4 py-3 font-mono text-xs font-bold text-stone-950">{b.batch_number}</td>
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs text-stone-500">{b.sku}</div>
                    <div className="text-xs font-medium text-stone-900">{b.item_name}</div>
                  </td>
                  <td className="px-4 py-3 text-xs capitalize text-stone-700">{b.source_type}</td>
                  <td className="px-4 py-3 font-mono text-xs text-stone-600">
                    {b.warehouse_code} {b.bin_code ? `/ ${b.bin_code}` : ''}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                    {Number(b.qty_available)} / {Number(b.qty_initial)} {b.base_unit_code}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <StatusBadge status={b.quality_status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Genealogy */}
      <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <GitBranch className="h-5 w-5 text-amber-600" />
          <h2 className="font-display text-base font-bold text-stone-950">Parent-to-Child Lot Genealogy</h2>
        </div>
        {(query.data?.genealogy || []).length === 0 ? (
          <p className="text-sm text-stone-600">
            Complete a released work order on the shop floor to record raw-to-finished batch lineage.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {(query.data?.genealogy || []).map((g) => (
              <div key={g.id} className="rounded-xl border border-[#ECE9E1] bg-[#FAF9F6] p-4 flex items-center justify-between text-xs">
                <div>
                  <div className="font-mono font-bold text-stone-900">{g.parent_batch_number} ({g.parent_sku})</div>
                  <div className="text-stone-500 mt-0.5">Consumed {Number(g.consumed_qty)} {g.unit_code} in {g.wo_number}</div>
                </div>
                <span className="font-mono font-bold text-amber-700">→ {g.child_batch_number}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
