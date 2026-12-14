'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Plus } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/Providers';
import { StatusBadge } from '@/components/StatusBadge';
import { ApiClientError, apiRequest } from '@/lib/api';

interface PoRow {
  id: string;
  po_number: string;
  supplier_name: string;
  warehouse_code: string;
  plant_code: string;
  status: string;
  total_amount: string;
  expected_date: string;
  notes: string;
  lines: Array<{ id: string; sku: string; item_name: string; ordered_qty: string; received_qty: string; unit_code: string; unit_price: string }>;
}

export default function ProcurementPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [supplierId, setSupplierId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [expectedDate, setExpectedDate] = useState('2026-12-30');
  const [itemId, setItemId] = useState('');
  const [orderedQty, setOrderedQty] = useState(100);
  const [unitCode, setUnitCode] = useState('KG');
  const [unitPrice, setUnitPrice] = useState(14.5);
  const [notes, setNotes] = useState('');

  const posQuery = useQuery({
    queryKey: ['purchase-orders', statusFilter],
    queryFn: () =>
      apiRequest<PoRow[]>(`/purchase-orders${statusFilter ? `?status=${statusFilter}` : ''}`),
  });

  const suppliersQuery = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => apiRequest<Array<{ id: string; name: string; code: string }>>('/suppliers'),
  });

  const warehousesQuery = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => apiRequest<{ warehouses: Array<{ id: string; code: string; name: string }> }>('/warehouses'),
  });

  const itemsQuery = useQuery({
    queryKey: ['items'],
    queryFn: () => apiRequest<Array<{ id: string; sku: string; name: string; base_unit_code: string; standard_cost: string }>>('/inventory/items'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/purchase-orders', {
        method: 'POST',
        body: JSON.stringify({
          supplierId: supplierId || suppliersQuery.data?.[0]?.id,
          warehouseId: warehouseId || warehousesQuery.data?.warehouses?.[0]?.id,
          expectedDate,
          notes,
          lines: [
            {
              itemId: itemId || itemsQuery.data?.[0]?.id,
              orderedQty: Number(orderedQty),
              unitCode,
              unitPrice: Number(unitPrice),
            },
          ],
        }),
      }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: 'Purchase order created and routed for approval.' });
      setShowCreate(false);
      qc.invalidateQueries({ queryKey: ['purchase-orders'] });
    },
    onError: (err) => {
      setFeedback({ tone: 'err', text: err instanceof ApiClientError ? err.message : 'Failed to create PO.' });
    },
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/purchase-orders/${id}/approve`, { method: 'POST' }),
    onSuccess: () => {
      setFeedback({ tone: 'ok', text: 'Purchase order approved and dispatched to supplier.' });
      qc.invalidateQueries({ queryKey: ['purchase-orders'] });
    },
    onError: (err) => {
      setFeedback({ tone: 'err', text: err instanceof ApiClientError ? err.message : 'Approval rejected.' });
    },
  });

  return (
    <AppShell
      title="Procurement & Purchase Orders"
      subtitle="Create purchase orders, enforce spend approval limits, and track supplier fulfillment"
      actions={
        <button
          type="button"
          onClick={() => setShowCreate(!showCreate)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          New Purchase Order
        </button>
      }
    >
      {feedback && (
        <div
          className={`mb-5 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {showCreate && (
        <div className="mb-6 rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
          <h2 className="font-display text-base font-bold text-stone-950 mb-4">Draft New Purchase Order</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold uppercase text-stone-600">Supplier</label>
              <select
                value={supplierId || suppliersQuery.data?.[0]?.id || ''}
                onChange={(e) => setSupplierId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
              >
                {(suppliersQuery.data || []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-stone-600">Receiving Warehouse</label>
              <select
                value={warehouseId || warehousesQuery.data?.warehouses?.[0]?.id || ''}
                onChange={(e) => setWarehouseId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
              >
                {(warehousesQuery.data?.warehouses || []).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-stone-600">Expected Delivery Date</label>
              <input
                type="date"
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-stone-600">Item / Material</label>
              <select
                value={itemId || itemsQuery.data?.[0]?.id || ''}
                onChange={(e) => {
                  setItemId(e.target.value);
                  const found = itemsQuery.data?.find((i) => i.id === e.target.value);
                  if (found) {
                    setUnitCode(found.base_unit_code);
                    setUnitPrice(Number(found.standard_cost));
                  }
                }}
                className="mt-1 w-full rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
              >
                {(itemsQuery.data || []).map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.sku} — {i.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold uppercase text-stone-600">Quantity</label>
                <input
                  type="number"
                  min={1}
                  value={orderedQty}
                  onChange={(e) => setOrderedQty(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-stone-600">Unit Price ($)</label>
                <input
                  type="number"
                  step="0.01"
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-stone-600">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Urgency or shipping instruction"
                className="mt-1 w-full rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2DFD7] pt-4">
            <div className="text-sm font-medium text-stone-700">
              Line Total:{' '}
              <span className="font-mono font-bold text-stone-950">
                ${(orderedQty * unitPrice).toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-lg border border-[#D8D4CB] px-4 py-2 text-xs font-semibold text-stone-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={createMutation.isPending}
                onClick={() => createMutation.mutate()}
                className="rounded-lg bg-stone-950 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 cursor-pointer"
              >
                {createMutation.isPending ? 'Submitting...' : 'Submit Purchase Order'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filter Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {['', 'pending_approval', 'sent', 'partially_received', 'received'].map((st) => (
            <button
              key={st || 'all'}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-stone-950 text-white'
                  : 'border border-[#E2DFD7] bg-white text-stone-700 hover:bg-stone-50'
              }`}
            >
              {st ? st.replace(/_/g, ' ') : 'All Orders'}
            </button>
          ))}
        </div>
        <div className="text-xs text-stone-500">
          Your approval ceiling: <span className="font-mono font-bold text-stone-900">${user?.approvalLimit.toLocaleString()}</span>
        </div>
      </div>

      {/* PO Table */}
      <div className="rounded-2xl border border-[#E2DFD7] bg-white shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-[#E2DFD7] bg-[#FAF9F6] text-xs font-semibold uppercase tracking-wider text-stone-500">
                <th className="px-4 py-3">PO Number</th>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3">Destination</th>
                <th className="px-4 py-3">Lines</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3">Expected</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {(posQuery.data || []).map((po) => (
                <tr key={po.id} className="hover:bg-[#FAF9F6]">
                  <td className="px-4 py-3.5 font-mono text-xs font-bold text-stone-950">{po.po_number}</td>
                  <td className="px-4 py-3.5 font-medium text-stone-800">{po.supplier_name}</td>
                  <td className="px-4 py-3.5 text-xs text-stone-600">
                    {po.warehouse_code} ({po.plant_code})
                  </td>
                  <td className="px-4 py-3.5 text-xs text-stone-600">
                    {po.lines.map((l) => `${l.sku} (${Number(l.ordered_qty)} ${l.unit_code})`).join(', ')}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums">
                    ${Number(po.total_amount).toLocaleString()}
                  </td>
                  <td className="px-4 py-3.5 font-mono text-xs text-stone-600">
                    {String(po.expected_date).slice(0, 10)}
                  </td>
                  <td className="px-4 py-3.5">
                    <StatusBadge status={po.status} />
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    {po.status === 'pending_approval' && (
                      <button
                        type="button"
                        onClick={() => approveMutation.mutate(po.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve &amp; Send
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
