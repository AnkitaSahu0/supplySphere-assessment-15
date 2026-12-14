'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PackageCheck } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { ApiClientError, apiRequest } from '@/lib/api';

interface GrnRow {
  id: string;
  grn_number: string;
  po_number: string;
  warehouse_code: string;
  received_by_name: string;
  carrier_ref: string;
  line_count: number;
  received_at: string;
}

interface PoOption {
  id: string;
  po_number: string;
  warehouse_id: string;
  status: string;
  lines: Array<{ id: string; sku: string; item_name: string; ordered_qty: string; received_qty: string; unit_code: string }>;
}

export default function GoodsReceiptPage() {
  const qc = useQueryClient();
  const [selectedPoId, setSelectedPoId] = useState('');
  const [binId, setBinId] = useState('');
  const [qtyReceived, setQtyReceived] = useState(50);
  const [carrierRef, setCarrierRef] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(`GRN-KEY-${Date.now()}`);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const grnQuery = useQuery({
    queryKey: ['goods-receipts'],
    queryFn: () => apiRequest<GrnRow[]>('/goods-receipts'),
  });

  const posQuery = useQuery({
    queryKey: ['purchase-orders-open'],
    queryFn: () => apiRequest<PoOption[]>('/purchase-orders'),
  });

  const whQuery = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => apiRequest<{ bins: Array<{ id: string; code: string; warehouse_id: string; warehouse_code: string }> }>('/warehouses'),
  });

  const receivablePos = (posQuery.data || []).filter((p) =>
    ['approved', 'sent', 'partially_received'].includes(p.status),
  );
  const activePo = receivablePos.find((p) => p.id === selectedPoId) || receivablePos[0];

  const receiveMutation = useMutation({
    mutationFn: () => {
      if (!activePo || !activePo.lines[0]) throw new Error('No open purchase order line selected.');
      return apiRequest<{ grnNumber: string; deduplicated: boolean }>('/goods-receipts', {
        method: 'POST',
        body: JSON.stringify({
          poId: activePo.id,
          warehouseId: activePo.warehouse_id,
          idempotencyKey,
          carrierRef,
          lines: [
            {
              poLineId: activePo.lines[0].id,
              binId: binId || whQuery.data?.bins?.[0]?.id,
              qtyReceived: Number(qtyReceived),
            },
          ],
        }),
      });
    },
    onSuccess: (d) => {
      setFeedback({
        ok: true,
        msg: d.deduplicated
          ? `Duplicate receipt key detected — safely returned existing ${d.grnNumber}.`
          : `Goods receipt ${d.grnNumber} recorded and stock placed in bin.`,
      });
      setIdempotencyKey(`GRN-KEY-${Date.now()}`);
      qc.invalidateQueries({ queryKey: ['goods-receipts'] });
      qc.invalidateQueries({ queryKey: ['purchase-orders-open'] });
    },
    onError: (err) => {
      setFeedback({ ok: false, msg: err instanceof ApiClientError ? err.message : 'Receipt failed.' });
    },
  });

  return (
    <AppShell
      title="Goods Receipt & Dock Putaway"
      subtitle="Receive purchase orders into bins with automatic batch creation and duplicate-receipt protection"
    >
      {feedback && (
        <div
          className={`mb-5 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {feedback.msg}
        </div>
      )}

      <div className="mb-6 rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <PackageCheck className="h-5 w-5 text-amber-600" />
          <h2 className="font-display text-base font-bold text-stone-950">Record Dock Receipt (GRN)</h2>
        </div>

        {receivablePos.length === 0 ? (
          <div className="text-sm text-stone-600">All approved purchase orders have been fully received.</div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold uppercase text-stone-600">Open Purchase Order</label>
              <select
                value={activePo?.id || ''}
                onChange={(e) => setSelectedPoId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
              >
                {receivablePos.map((po) => (
                  <option key={po.id} value={po.id}>
                    {po.po_number} ({po.lines[0]?.sku})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-stone-600">Putaway Bin</label>
              <select
                value={binId || whQuery.data?.bins?.[0]?.id || ''}
                onChange={(e) => setBinId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
              >
                {(whQuery.data?.bins || []).map((b) => (
                  <option key={b.id} value={b.id}>{b.warehouse_code} / {b.code}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-stone-600">
                Qty Received ({activePo?.lines[0]?.unit_code || 'Units'})
              </label>
              <input
                type="number"
                min={1}
                value={qtyReceived}
                onChange={(e) => setQtyReceived(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-stone-600">Receipt Reference / Key</label>
              <input
                value={idempotencyKey}
                onChange={(e) => setIdempotencyKey(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D8D4CB] px-3 py-2 font-mono text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-stone-600">Carrier Waybill</label>
              <input
                placeholder="e.g. UPS-FR-9921"
                value={carrierRef}
                onChange={(e) => setCarrierRef(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
              />
            </div>

            <div className="flex items-end">
              <button
                type="button"
                disabled={receiveMutation.isPending}
                onClick={() => receiveMutation.mutate()}
                className="w-full rounded-lg bg-stone-950 px-4 py-2.5 text-xs font-bold text-white hover:bg-stone-800 cursor-pointer"
              >
                {receiveMutation.isPending ? 'Posting GRN...' : 'Post Goods Receipt'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* GRN History */}
      <div className="rounded-2xl border border-[#E2DFD7] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2DFD7] bg-[#FAF9F6] text-xs font-semibold uppercase tracking-wider text-stone-500">
                <th className="px-4 py-3">GRN #</th>
                <th className="px-4 py-3">PO #</th>
                <th className="px-4 py-3">Warehouse</th>
                <th className="px-4 py-3">Carrier Ref</th>
                <th className="px-4 py-3">Received By</th>
                <th className="px-4 py-3 text-right">Lines</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {(grnQuery.data || []).map((gr) => (
                <tr key={gr.id} className="hover:bg-[#FAF9F6]">
                  <td className="px-4 py-3 font-mono text-xs font-bold text-stone-950">{gr.grn_number}</td>
                  <td className="px-4 py-3 font-mono text-xs text-stone-700">{gr.po_number}</td>
                  <td className="px-4 py-3 text-xs text-stone-700">{gr.warehouse_code}</td>
                  <td className="px-4 py-3 font-mono text-xs text-stone-600">{gr.carrier_ref || '—'}</td>
                  <td className="px-4 py-3 text-xs text-stone-700">{gr.received_by_name}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs">{gr.line_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
