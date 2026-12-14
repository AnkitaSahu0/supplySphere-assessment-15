'use client';

import { useQuery } from '@tanstack/react-query';
import { Calculator, Layers } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import { apiRequest } from '@/lib/api';

interface BomRow {
  id: string;
  bom_code: string;
  finished_sku: string;
  finished_item_name: string;
  version: number;
  status: string;
  output_qty: string;
  output_unit_code: string;
  notes: string;
  lines: Array<{ id: string; component_sku: string; component_name: string; qty_per_output: string; unit_code: string; scrap_pct: string }>;
}

export default function BomPage() {
  const [selectedBomId, setSelectedBomId] = useState('');
  const [targetQty, setTargetQty] = useState(25);
  const [explosion, setExplosion] = useState<{
    totalEstimatedCost: number;
    requirements: Array<{ sku: string; name: string; requiredQty: number; unitCode: string; scrapPct: number; estimatedCost: number }>;
  } | null>(null);

  const bomQuery = useQuery({
    queryKey: ['boms'],
    queryFn: () => apiRequest<BomRow[]>('/bom'),
  });

  async function runExplosion() {
    const id = selectedBomId || bomQuery.data?.[0]?.id;
    if (!id) return;
    const res = await apiRequest<typeof explosion>(`/bom/${id}/explode`, {
      method: 'POST',
      body: JSON.stringify({ quantity: Number(targetQty) }),
    });
    setExplosion(res);
  }

  return (
    <AppShell
      title="Bills of Materials (BOM)"
      subtitle="Version-controlled assembly recipes, scrap allowances, and component cost rollups"
    >
      {/* Interactive Explosion Calculator */}
      <div className="mb-6 rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <Calculator className="h-5 w-5 text-amber-600" />
          <h2 className="font-display text-base font-bold text-stone-950">BOM Explosion &amp; Cost Estimator</h2>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[240px] flex-1">
            <label className="block text-xs font-semibold uppercase text-stone-600">Select BOM Version</label>
            <select
              value={selectedBomId || bomQuery.data?.[0]?.id || ''}
              onChange={(e) => setSelectedBomId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
            >
              {(bomQuery.data || []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bom_code} v{b.version} — {b.finished_item_name}
                </option>
              ))}
            </select>
          </div>
          <div className="w-36">
            <label className="block text-xs font-semibold uppercase text-stone-600">Target Output Qty</label>
            <input
              type="number"
              min={1}
              value={targetQty}
              onChange={(e) => setTargetQty(Number(e.target.value))}
              className="mt-1 w-full rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
            />
          </div>
          <button
            type="button"
            onClick={runExplosion}
            className="rounded-lg bg-stone-950 px-5 py-2.5 text-xs font-bold text-white hover:bg-stone-800 cursor-pointer"
          >
            Calculate Requirements
          </button>
        </div>

        {explosion && (
          <div className="rounded-xl border border-[#ECE9E1] bg-[#FAF9F6] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase text-stone-600">Exploded Material Requirements</span>
              <span className="font-mono text-sm font-bold text-stone-950">
                Est. Material Cost: ${explosion.totalEstimatedCost.toLocaleString()}
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {explosion.requirements.map((r) => (
                <div key={r.sku} className="rounded-lg border border-[#E2DFD7] bg-white p-3">
                  <div className="font-mono text-xs font-bold text-stone-900">{r.sku}</div>
                  <div className="text-xs text-stone-600 truncate">{r.name}</div>
                  <div className="mt-1.5 font-mono text-sm font-bold text-amber-700">
                    {r.requiredQty} {r.unitCode}
                  </div>
                  <div className="text-[11px] text-stone-500">Scrap +{r.scrapPct}% • ${r.estimatedCost}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* BOM List */}
      <div className="grid gap-5 lg:grid-cols-2">
        {(bomQuery.data || []).map((bom) => (
          <div key={bom.id} className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-950 text-amber-400">
                  <Layers className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-mono text-xs font-bold text-amber-700">
                    {bom.bom_code} • REV {bom.version}
                  </div>
                  <h3 className="font-display text-base font-bold text-stone-950">{bom.finished_item_name}</h3>
                </div>
              </div>
              <StatusBadge status={bom.status} />
            </div>
            <p className="text-xs text-stone-600">{bom.notes}</p>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E2DFD7] text-stone-500 uppercase">
                    <th className="py-2 pr-2">Component</th>
                    <th className="py-2 pr-2 text-right">Qty / Unit</th>
                    <th className="py-2 text-right">Scrap %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE6]">
                  {bom.lines.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2 pr-2 font-medium text-stone-800">
                        <span className="font-mono text-stone-500 mr-1.5">{l.component_sku}</span>
                        {l.component_name}
                      </td>
                      <td className="py-2 pr-2 text-right font-mono font-semibold">
                        {Number(l.qty_per_output)} {l.unit_code}
                      </td>
                      <td className="py-2 text-right font-mono text-stone-500">{Number(l.scrap_pct)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
