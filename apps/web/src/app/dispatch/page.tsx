'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, Truck } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import { ApiClientError, apiRequest } from '@/lib/api';

interface DispatchRow {
  id: string;
  dispatch_number: string;
  customer_name: string;
  destination_city: string;
  destination_country: string;
  sku: string;
  item_name: string;
  batch_number: string;
  batch_quality_status: string;
  qty: string;
  unit_code: string;
  carrier_name: string;
  tracking_number: string;
  status: string;
}

export default function DispatchPage() {
  const qc = useQueryClient();
  const [customerName, setCustomerName] = useState('Apex Robotics Munich');
  const [destinationCity, setDestinationCity] = useState('Munich');
  const [destinationCountry, setDestinationCountry] = useState('Germany');
  const [batchId, setBatchId] = useState('');
  const [qty, setQty] = useState(5);
  const [carrierName, setCarrierName] = useState('DHL Global Forwarding');
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [quotes, setQuotes] = useState<Array<{ carrier: string; estimatedCost: number; transitDays: number }>>([]);

  const dispatchQuery = useQuery({
    queryKey: ['dispatches'],
    queryFn: () => apiRequest<DispatchRow[]>('/dispatch'),
  });

  const batchesQuery = useQuery({
    queryKey: ['batches-for-dispatch'],
    queryFn: () =>
      apiRequest<{
        batches: Array<{
          id: string;
          batch_number: string;
          item_id: string;
          warehouse_id: string;
          sku: string;
          item_type: string;
          quality_status: string;
          qty_available: string;
        }>;
      }>('/quality/batches'),
  });

  const fgBatches = (batchesQuery.data?.batches || []).filter((b) => b.item_type === 'finished_good');
  const selectedBatch = fgBatches.find((b) => b.id === batchId) || fgBatches[0];

  const stageMutation = useMutation({
    mutationFn: () => {
      if (!selectedBatch) throw new Error('No finished goods batch selected.');
      return apiRequest<{ dispatchNumber: string }>('/dispatch', {
        method: 'POST',
        body: JSON.stringify({
          customerName,
          destinationCity,
          destinationCountry,
          warehouseId: selectedBatch.warehouse_id,
          itemId: selectedBatch.item_id,
          batchId: selectedBatch.id,
          qty: Number(qty),
          carrierName,
        }),
      });
    },
    onSuccess: (d) => {
      setFeedback({ ok: true, msg: `Dispatch ${d.dispatchNumber} staged and cleared QA readiness gate.` });
      qc.invalidateQueries({ queryKey: ['dispatches'] });
    },
    onError: (err) => setFeedback({ ok: false, msg: err instanceof ApiClientError ? err.message : 'Dispatch blocked.' }),
  });

  const shipMutation = useMutation({
    mutationFn: (id: string) => apiRequest<{ dispatchNumber: string }>(`/dispatch/${id}/ship`, { method: 'POST' }),
    onSuccess: (d) => {
      setFeedback({ ok: true, msg: `Shipment ${d.dispatchNumber} departed and stock deducted.` });
      qc.invalidateQueries({ queryKey: ['dispatches'] });
    },
    onError: (err) => setFeedback({ ok: false, msg: err instanceof ApiClientError ? err.message : 'Ship failed.' }),
  });

  async function fetchShippingQuotes() {
    const res = await apiRequest<{ carriers: typeof quotes }>('/integrations/shipping/quote', {
      method: 'POST',
      body: JSON.stringify({ destinationCountry, weightKg: qty * 18, serviceLevel: 'express' }),
    });
    setQuotes(res.carriers);
  }

  return (
    <AppShell
      title="Dispatch & Carrier Logistics"
      subtitle="Verify quality release gates, obtain carrier transit quotes, and ship finished lots"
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

      <div className="mb-6 rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <Truck className="h-5 w-5 text-amber-600" />
            <h2 className="font-display text-base font-bold text-stone-950">Stage New Customer Dispatch</h2>
          </div>
          <button
            type="button"
            onClick={fetchShippingQuotes}
            className="rounded-lg border border-[#D8D4CB] px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50 cursor-pointer"
          >
            Get Carrier Quotes
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          <input
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Customer"
            className="rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
          />
          <input
            value={destinationCity}
            onChange={(e) => setDestinationCity(e.target.value)}
            placeholder="City"
            className="rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
          />
          <input
            value={destinationCountry}
            onChange={(e) => setDestinationCountry(e.target.value)}
            placeholder="Country"
            className="rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
          />
          <select
            value={selectedBatch?.id || ''}
            onChange={(e) => setBatchId(e.target.value)}
            className="rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
          >
            {fgBatches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.batch_number} ({b.quality_status})
              </option>
            ))}
          </select>
          <input
            type="number"
            min={1}
            value={qty}
            onChange={(e) => setQty(Number(e.target.value))}
            className="rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => stageMutation.mutate()}
            className="rounded-lg bg-stone-950 px-4 py-2 text-xs font-bold text-white hover:bg-stone-800 cursor-pointer"
          >
            Verify QA &amp; Stage
          </button>
        </div>

        {quotes.length > 0 && (
          <div className="flex flex-wrap gap-3 pt-1">
            {quotes.map((q) => (
              <button
                key={q.carrier}
                type="button"
                onClick={() => setCarrierName(q.carrier)}
                className={`rounded-xl border px-3.5 py-2 text-xs text-left cursor-pointer ${
                  carrierName === q.carrier ? 'border-amber-500 bg-amber-50' : 'border-[#E2DFD7] bg-[#FAF9F6]'
                }`}
              >
                <div className="font-bold text-stone-900">{q.carrier}</div>
                <div className="font-mono text-stone-600">${q.estimatedCost} • {q.transitDays}d transit</div>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-[#E2DFD7] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2DFD7] bg-[#FAF9F6] text-xs font-semibold uppercase tracking-wider text-stone-500">
                <th className="px-4 py-3">Dispatch #</th>
                <th className="px-4 py-3">Customer &amp; Destination</th>
                <th className="px-4 py-3">Batch</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3">Carrier / Tracking</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {(dispatchQuery.data || []).map((d) => (
                <tr key={d.id} className="hover:bg-[#FAF9F6]">
                  <td className="px-4 py-3 font-mono text-xs font-bold text-stone-950">{d.dispatch_number}</td>
                  <td className="px-4 py-3">
                    <div className="text-xs font-semibold text-stone-900">{d.customer_name}</div>
                    <div className="text-xs text-stone-500">{d.destination_city}, {d.destination_country}</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-stone-700">{d.batch_number}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs">{Number(d.qty)} {d.unit_code}</td>
                  <td className="px-4 py-3 text-xs">
                    <div>{d.carrier_name}</div>
                    <div className="font-mono text-stone-500">{d.tracking_number}</div>
                  </td>
                  <td className="px-4 py-3"><StatusBadge status={d.status} /></td>
                  <td className="px-4 py-3 text-right">
                    {d.status === 'ready' && (
                      <button
                        type="button"
                        onClick={() => shipMutation.mutate(d.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                        Confirm Shipped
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
