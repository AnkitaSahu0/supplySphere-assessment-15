'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Factory, Lock, Play, Plus } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import { ApiClientError, apiRequest } from '@/lib/api';

interface WorkOrder {
  id: string;
  wo_number: string;
  finished_sku: string;
  finished_item_name: string;
  bom_code: string;
  bom_version: number;
  warehouse_code: string;
  planned_qty: string;
  produced_qty: string;
  status: string;
  output_batch_number: string | null;
  reservations: Array<{ id: string; sku: string; reserved_qty: string; issued_qty: string; base_unit_code: string }>;
}

export default function WorkOrdersPage() {
  const qc = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [bomId, setBomId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [plannedQty, setPlannedQty] = useState(10);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const wosQuery = useQuery({
    queryKey: ['work-orders'],
    queryFn: () => apiRequest<WorkOrder[]>('/work-orders'),
  });

  const bomsQuery = useQuery({
    queryKey: ['boms'],
    queryFn: () => apiRequest<Array<{ id: string; bom_code: string; finished_item_id: string; finished_item_name: string; version: number; status: string }>>('/bom'),
  });

  const whQuery = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => apiRequest<{ warehouses: Array<{ id: string; code: string }>; bins: Array<{ id: string; code: string }> }>('/warehouses'),
  });

  const activeBoms = (bomsQuery.data || []).filter((b) => b.status === 'active');

  const createMutation = useMutation({
    mutationFn: () => {
      const bom = activeBoms.find((b) => b.id === bomId) || activeBoms[0];
      return apiRequest('/work-orders', {
        method: 'POST',
        body: JSON.stringify({
          finishedItemId: bom.finished_item_id,
          bomId: bom.id,
          warehouseId: warehouseId || whQuery.data?.warehouses?.[0]?.id,
          plannedQty: Number(plannedQty),
          scheduledStart: '2026-12-15',
          scheduledEnd: '2026-12-22',
        }),
      });
    },
    onSuccess: () => {
      setShowCreate(false);
      setFeedback({ ok: true, msg: 'Work order created and BOM validated.' });
      qc.invalidateQueries({ queryKey: ['work-orders'] });
    },
    onError: (err) => setFeedback({ ok: false, msg: err instanceof ApiClientError ? err.message : 'Creation failed.' }),
  });

  const actionMutation = useMutation({
    mutationFn: async ({ id, action, qty }: { id: string; action: 'reserve' | 'release' | 'complete'; qty?: number }) => {
      if (action === 'reserve') return apiRequest(`/work-orders/${id}/reserve`, { method: 'POST', body: JSON.stringify({}) });
      if (action === 'release') return apiRequest(`/work-orders/${id}/release`, { method: 'POST' });
      const outputBinId = whQuery.data?.bins?.[2]?.id || whQuery.data?.bins?.[0]?.id;
      return apiRequest(`/work-orders/${id}/consume-and-complete`, {
        method: 'POST',
        body: JSON.stringify({ producedQty: qty || 10, scrapQty: 0, outputBinId }),
      });
    },
    onSuccess: () => {
      setFeedback({ ok: true, msg: 'Work order state updated and stock ledger synchronized.' });
      qc.invalidateQueries({ queryKey: ['work-orders'] });
    },
    onError: (err) => setFeedback({ ok: false, msg: err instanceof ApiClientError ? err.message : 'Transition blocked.' }),
  });

  return (
    <AppShell
      title="Work Orders & Shop Floor"
      subtitle="Atomic material reservations, floor release, component consumption, and batch output receipt"
      actions={
        <button
          type="button"
          onClick={() => setShowCreate(!showCreate)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Schedule Work Order
        </button>
      }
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

      {showCreate && (
        <div className="mb-6 rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs grid gap-4 sm:grid-cols-4 items-end">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold uppercase text-stone-600">Active BOM / Assembly</label>
            <select
              value={bomId || activeBoms[0]?.id || ''}
              onChange={(e) => setBomId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
            >
              {activeBoms.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bom_code} v{b.version} — {b.finished_item_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase text-stone-600">Warehouse</label>
            <select
              value={warehouseId || whQuery.data?.warehouses?.[0]?.id || ''}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
            >
              {(whQuery.data?.warehouses || []).map((w) => (
                <option key={w.id} value={w.id}>{w.code}</option>
              ))}
            </select>
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              value={plannedQty}
              onChange={(e) => setPlannedQty(Number(e.target.value))}
              className="w-24 rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => createMutation.mutate()}
              className="flex-1 rounded-lg bg-stone-950 px-4 py-2 text-xs font-bold text-white cursor-pointer"
            >
              Create WO
            </button>
          </div>
        </div>
      )}

      <div className="space-y-4">
        {(wosQuery.data || []).map((wo) => (
          <div key={wo.id} className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Factory className="h-4 w-4 text-amber-600" />
                  <span className="font-mono text-sm font-bold text-stone-950">{wo.wo_number}</span>
                  <StatusBadge status={wo.status} />
                  {wo.output_batch_number && (
                    <span className="rounded bg-emerald-50 border border-emerald-200 px-2 py-0.5 font-mono text-xs text-emerald-800">
                      Output Lot: {wo.output_batch_number}
                    </span>
                  )}
                </div>
                <div className="text-sm font-medium text-stone-800">
                  {wo.finished_sku} — {wo.finished_item_name}
                </div>
                <div className="text-xs text-stone-500">
                  BOM {wo.bom_code} v{wo.bom_version} • Warehouse {wo.warehouse_code} • Qty:{' '}
                  <span className="font-mono font-semibold text-stone-900">
                    {Number(wo.produced_qty)} / {Number(wo.planned_qty)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {['planned', 'validated'].includes(wo.status) && (
                  <button
                    type="button"
                    onClick={() => actionMutation.mutate({ id: wo.id, action: 'reserve' })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400 cursor-pointer"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Reserve Materials
                  </button>
                )}
                {wo.status === 'reserved' && (
                  <button
                    type="button"
                    onClick={() => actionMutation.mutate({ id: wo.id, action: 'release' })}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-700 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-800 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5" />
                    Release to Floor
                  </button>
                )}
                {['released', 'in_progress'].includes(wo.status) && (
                  <button
                    type="button"
                    onClick={() =>
                      actionMutation.mutate({ id: wo.id, action: 'complete', qty: Number(wo.planned_qty) })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Consume &amp; Complete Output
                  </button>
                )}
              </div>
            </div>

            {wo.reservations.length > 0 && (
              <div className="mt-4 border-t border-[#ECE9E1] pt-3 flex flex-wrap gap-2">
                {wo.reservations.map((r) => (
                  <span
                    key={r.id}
                    className="rounded-lg border border-[#E2DFD7] bg-[#FAF9F6] px-2.5 py-1 font-mono text-[11px] text-stone-700"
                  >
                    {r.sku}: {Number(r.reserved_qty)} {r.base_unit_code} reserved ({Number(r.issued_qty)} issued)
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </AppShell>
  );
}
