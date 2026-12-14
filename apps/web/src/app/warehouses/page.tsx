'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Warehouse as WarehouseIcon } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { ApiClientError, apiRequest } from '@/lib/api';

interface WarehouseRow {
  id: string;
  code: string;
  name: string;
  plant_code: string;
  city: string;
  country: string;
  capacity_units: string;
  bin_count: number;
  total_occupancy: string;
}

interface BinRow {
  id: string;
  warehouse_id: string;
  warehouse_code: string;
  plant_code: string;
  code: string;
  zone: string;
  bin_type: string;
  max_capacity: string;
  current_occupancy: string;
}

export default function WarehousesPage() {
  const qc = useQueryClient();
  const [warehouseId, setWarehouseId] = useState('');
  const [code, setCode] = useState('');
  const [zone, setZone] = useState('Raw Materials');
  const [maxCapacity, setMaxCapacity] = useState(2000);
  const [feedback, setFeedback] = useState('');

  const query = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => apiRequest<{ warehouses: WarehouseRow[]; bins: BinRow[] }>('/warehouses'),
  });

  const addBinMutation = useMutation({
    mutationFn: () =>
      apiRequest('/warehouses/bins', {
        method: 'POST',
        body: JSON.stringify({
          warehouseId: warehouseId || query.data?.warehouses?.[0]?.id,
          code,
          zone,
          maxCapacity: Number(maxCapacity),
        }),
      }),
    onSuccess: () => {
      setCode('');
      setFeedback('Storage bin created.');
      qc.invalidateQueries({ queryKey: ['warehouses'] });
    },
    onError: (err) => {
      setFeedback(err instanceof ApiClientError ? err.message : 'Unable to create bin.');
    },
  });

  return (
    <AppShell
      title="Warehouses & Storage Bins"
      subtitle="Plant warehouse hubs, storage zones, and bin capacity utilization"
    >
      {feedback && (
        <div className="mb-4 rounded-xl border border-[#E2DFD7] bg-white px-4 py-3 text-sm font-medium text-stone-800">
          {feedback}
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2 mb-6">
        {(query.data?.warehouses || []).map((w) => (
          <div key={w.id} className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-950 text-amber-400">
                  <WarehouseIcon className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-mono text-xs font-bold text-amber-700">
                    {w.code} • {w.plant_code}
                  </div>
                  <h2 className="font-display text-base font-bold text-stone-950">{w.name}</h2>
                  <div className="text-xs text-stone-500">
                    {w.city}, {w.country}
                  </div>
                </div>
              </div>
              <span className="rounded-lg bg-stone-100 px-2.5 py-1 font-mono text-xs font-semibold">
                {w.bin_count} bins
              </span>
            </div>
            <div className="mt-4 pt-3 border-t border-[#ECE9E1] flex justify-between text-xs text-stone-600">
              <span>Current Occupancy: <strong className="font-mono text-stone-900">{Number(w.total_occupancy).toLocaleString()}</strong></span>
              <span>Max Capacity: <strong className="font-mono text-stone-900">{Number(w.capacity_units).toLocaleString()}</strong></span>
            </div>
          </div>
        ))}
      </div>

      {/* Add Bin Form */}
      <div className="mb-6 rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
        <h3 className="font-display text-sm font-bold text-stone-950 mb-3">Register New Storage Bin</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <select
            value={warehouseId || query.data?.warehouses?.[0]?.id || ''}
            onChange={(e) => setWarehouseId(e.target.value)}
            className="rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
          >
            {(query.data?.warehouses || []).map((w) => (
              <option key={w.id} value={w.id}>
                {w.code}
              </option>
            ))}
          </select>
          <input
            placeholder="Bin Code (e.g. C-02-R4)"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
          />
          <input
            placeholder="Zone"
            value={zone}
            onChange={(e) => setZone(e.target.value)}
            className="rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
          />
          <input
            type="number"
            placeholder="Max Capacity"
            value={maxCapacity}
            onChange={(e) => setMaxCapacity(Number(e.target.value))}
            className="rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => addBinMutation.mutate()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-stone-950 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Bin
          </button>
        </div>
      </div>

      {/* Bins Table */}
      <div className="rounded-2xl border border-[#E2DFD7] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2DFD7] bg-[#FAF9F6] text-xs font-semibold uppercase tracking-wider text-stone-500">
                <th className="px-4 py-3">Bin Code</th>
                <th className="px-4 py-3">Warehouse</th>
                <th className="px-4 py-3">Zone</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Occupancy / Max</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {(query.data?.bins || []).map((b) => {
                const pct = Math.min(100, Math.round((Number(b.current_occupancy) / Math.max(1, Number(b.max_capacity))) * 100));
                return (
                  <tr key={b.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-stone-950">{b.code}</td>
                    <td className="px-4 py-3 text-xs text-stone-700">{b.warehouse_code}</td>
                    <td className="px-4 py-3 text-xs text-stone-700">{b.zone}</td>
                    <td className="px-4 py-3 text-xs capitalize text-stone-600">{b.bin_type.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs">
                      {Number(b.current_occupancy).toLocaleString()} / {Number(b.max_capacity).toLocaleString()} ({pct}%)
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
