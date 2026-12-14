'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, QrCode, SlidersHorizontal, Upload } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { API_BASE_URL, ApiClientError, apiRequest, getStoredAuth } from '@/lib/api';

interface ItemRow {
  id: string;
  sku: string;
  name: string;
  item_type: string;
  category: string;
  base_unit_code: string;
  reorder_point: string;
  standard_cost: string;
  barcode: string;
  total_on_hand: string;
  total_reserved: string;
  total_available: string;
}

interface LedgerRow {
  id: string;
  sku: string;
  item_name: string;
  warehouse_code: string;
  bin_code: string;
  movement_type: string;
  delta_on_hand: string;
  delta_reserved: string;
  balance_after: string;
  reference_id: string;
  reason: string;
  actor_name: string;
  created_at: string;
}

export default function InventoryPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'items' | 'ledger' | 'adjust' | 'scan'>('items');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  // Stock adjustment state
  const [adjItemId, setAdjItemId] = useState('');
  const [adjWarehouseId, setAdjWarehouseId] = useState('');
  const [adjBinId, setAdjBinId] = useState('');
  const [adjDelta, setAdjDelta] = useState(10);
  const [adjUnit, setAdjUnit] = useState('KG');
  const [adjReason, setAdjReason] = useState('');

  // Barcode scan state
  const [scanCode, setScanCode] = useState('SS-8901001');
  const [scanResult, setScanResult] = useState<Record<string, unknown> | null>(null);

  // CSV import state
  const [csvText, setCsvText] = useState('sku,name,item_type,category,base_unit_code,reorder_point,standard_cost\nRM-ALU-6061,6061 Aluminum Billet,raw_material,Metals,KG,300,9.80');

  const itemsQuery = useQuery({
    queryKey: ['inventory-items', search],
    queryFn: () => apiRequest<ItemRow[]>(`/inventory/items${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  });

  const ledgerQuery = useQuery({
    queryKey: ['inventory-ledger'],
    queryFn: () => apiRequest<LedgerRow[]>('/inventory/ledger?limit=40'),
    enabled: tab === 'ledger',
  });

  const whQuery = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => apiRequest<{ warehouses: Array<{ id: string; code: string }>; bins: Array<{ id: string; code: string; warehouse_id: string; warehouse_code?: string }> }>('/warehouses'),
  });

  const adjustMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ newOnHand: number }>('/inventory/adjustments', {
        method: 'POST',
        body: JSON.stringify({
          itemId: adjItemId || itemsQuery.data?.[0]?.id,
          warehouseId: adjWarehouseId || whQuery.data?.warehouses?.[0]?.id,
          binId: adjBinId || whQuery.data?.bins?.[0]?.id,
          deltaQty: Number(adjDelta),
          unitCode: adjUnit,
          reason: adjReason,
        }),
      }),
    onSuccess: (d) => {
      setFeedback({ ok: true, msg: `Stock adjusted cleanly. New bin balance: ${d.newOnHand}.` });
      setAdjReason('');
      qc.invalidateQueries({ queryKey: ['inventory-items'] });
      qc.invalidateQueries({ queryKey: ['inventory-ledger'] });
    },
    onError: (err) => {
      setFeedback({ ok: false, msg: err instanceof ApiClientError ? err.message : 'Adjustment failed.' });
    },
  });

  const csvMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ imported: number; errors: Array<{ row: number; message: string }> }>('/inventory/import-csv', {
        method: 'POST',
        body: JSON.stringify({ csvContent: csvText }),
      }),
    onSuccess: (d) => {
      setFeedback({ ok: true, msg: `Imported ${d.imported} catalog items (${d.errors.length} row errors).` });
      qc.invalidateQueries({ queryKey: ['inventory-items'] });
    },
    onError: (err) => {
      setFeedback({ ok: false, msg: err instanceof ApiClientError ? err.message : 'Import failed.' });
    },
  });

  async function handleBarcodeLookup(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const data = await apiRequest<Record<string, unknown>>(`/inventory/scan/${encodeURIComponent(scanCode)}`);
      setScanResult(data);
    } catch (err) {
      setScanResult(null);
      setFeedback({ ok: false, msg: err instanceof ApiClientError ? err.message : 'Barcode not found.' });
    }
  }

  async function handleCsvExport() {
    const { accessToken } = getStoredAuth();
    const resp = await fetch(`${API_BASE_URL}/inventory/export-csv`, {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    });
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'supplysphere-inventory.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <AppShell
      title="Inventory Ledger & Stock Control"
      subtitle="Real-time on-hand, reserved, and available stock with immutable ledger movements"
      actions={
        <button
          type="button"
          onClick={handleCsvExport}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8D4CB] bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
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

      {/* Tabs */}
      <div className="mb-5 flex flex-wrap gap-2">
        {[
          { id: 'items', label: 'Stock Catalog' },
          { id: 'ledger', label: 'Stock Ledger' },
          { id: 'adjust', label: 'Audited Adjustment' },
          { id: 'scan', label: 'Barcode & CSV Tools' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer ${
              tab === t.id
                ? 'bg-stone-950 text-white'
                : 'border border-[#E2DFD7] bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'items' && (
        <div className="space-y-4">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by SKU, item name, or barcode..."
            className="w-full max-w-sm rounded-xl border border-[#D8D4CB] bg-white px-3.5 py-2 text-sm"
          />
          <div className="rounded-2xl border border-[#E2DFD7] bg-white shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E2DFD7] bg-[#FAF9F6] text-xs font-semibold uppercase tracking-wider text-stone-500">
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Material / Good</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">On Hand</th>
                    <th className="px-4 py-3 text-right">Reserved</th>
                    <th className="px-4 py-3 text-right">Available</th>
                    <th className="px-4 py-3 text-right">Reorder Pt</th>
                    <th className="px-4 py-3">Barcode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE6]">
                  {(itemsQuery.data || []).map((item) => {
                    const avail = Number(item.total_available);
                    const low = avail <= Number(item.reorder_point) && Number(item.reorder_point) > 0;
                    return (
                      <tr key={item.id} className="hover:bg-[#FAF9F6]">
                        <td className="px-4 py-3 font-mono text-xs font-bold text-stone-950">{item.sku}</td>
                        <td className="px-4 py-3 font-medium text-stone-800">{item.name}</td>
                        <td className="px-4 py-3 text-xs capitalize text-stone-600">{item.item_type.replace(/_/g, ' ')}</td>
                        <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">
                          {Number(item.total_on_hand)} {item.base_unit_code}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-amber-700 tabular-nums">
                          {Number(item.total_reserved)}
                        </td>
                        <td className={`px-4 py-3 text-right font-mono text-xs font-bold tabular-nums ${low ? 'text-rose-700' : 'text-emerald-700'}`}>
                          {avail} {item.base_unit_code}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-stone-500 tabular-nums">
                          {Number(item.reorder_point)}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-stone-500">{item.barcode}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'ledger' && (
        <div className="rounded-2xl border border-[#E2DFD7] bg-white shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2DFD7] bg-[#FAF9F6] text-xs font-semibold uppercase tracking-wider text-stone-500">
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Movement</th>
                  <th className="px-4 py-3">Bin</th>
                  <th className="px-4 py-3 text-right">Delta On-Hand</th>
                  <th className="px-4 py-3 text-right">Delta Reserved</th>
                  <th className="px-4 py-3 text-right">Balance After</th>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Actor</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {(ledgerQuery.data || []).map((row) => (
                  <tr key={row.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-stone-900">{row.sku}</td>
                    <td className="px-4 py-3 text-xs capitalize font-medium text-stone-700">{row.movement_type.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3 font-mono text-xs text-stone-600">{row.warehouse_code} / {row.bin_code}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{Number(row.delta_on_hand)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs tabular-nums">{Number(row.delta_reserved)}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-bold tabular-nums">{Number(row.balance_after)}</td>
                    <td className="px-4 py-3 font-mono text-xs text-stone-600">{row.reference_id}</td>
                    <td className="px-4 py-3 text-xs text-stone-600">{row.actor_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'adjust' && (
        <div className="max-w-2xl rounded-2xl border border-[#E2DFD7] bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2 text-stone-900">
            <SlidersHorizontal className="h-5 w-5 text-amber-600" />
            <h2 className="font-display text-base font-bold">Auditable Stock Adjustment</h2>
          </div>
          <p className="text-xs text-stone-600">
            Every adjustment enforces role spend approval ceilings, non-negative stock rules, and writes a permanent audit log entry.
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold uppercase text-stone-600">Item</label>
              <select
                value={adjItemId || itemsQuery.data?.[0]?.id || ''}
                onChange={(e) => {
                  setAdjItemId(e.target.value);
                  const found = itemsQuery.data?.find((i) => i.id === e.target.value);
                  if (found) setAdjUnit(found.base_unit_code);
                }}
                className="mt-1 w-full rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
              >
                {(itemsQuery.data || []).map((i) => (
                  <option key={i.id} value={i.id}>{i.sku} — {i.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-stone-600">Warehouse &amp; Bin</label>
              <select
                value={adjBinId || whQuery.data?.bins?.[0]?.id || ''}
                onChange={(e) => {
                  setAdjBinId(e.target.value);
                  const bin = whQuery.data?.bins?.find((b) => b.id === e.target.value);
                  if (bin) setAdjWarehouseId(bin.warehouse_id);
                }}
                className="mt-1 w-full rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
              >
                {(whQuery.data?.bins || []).map((b) => (
                  <option key={b.id} value={b.id}>{b.warehouse_code || ''} {b.code}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-stone-600">Quantity Delta (+ or -)</label>
              <input
                type="number"
                value={adjDelta}
                onChange={(e) => setAdjDelta(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase text-stone-600">Unit</label>
              <select
                value={adjUnit}
                onChange={(e) => setAdjUnit(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
              >
                <option value="KG">KG</option>
                <option value="G">G</option>
                <option value="PCS">PCS</option>
                <option value="BOX">BOX</option>
                <option value="L">L</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase text-stone-600">Audit Reason Code / Justification</label>
            <input
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              placeholder="e.g. Cycle count physical reconciliation on Rack A-01"
              className="mt-1 w-full rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
            />
          </div>

          <button
            type="button"
            disabled={adjustMutation.isPending || adjReason.trim().length < 5}
            onClick={() => adjustMutation.mutate()}
            className="rounded-lg bg-stone-950 px-5 py-2.5 text-xs font-bold text-white hover:bg-stone-800 disabled:opacity-50 cursor-pointer"
          >
            {adjustMutation.isPending ? 'Applying...' : 'Commit Stock Adjustment'}
          </button>
        </div>
      )}

      {tab === 'scan' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-amber-600" />
              <h2 className="font-display text-base font-bold text-stone-950">Barcode / QR / Lot Scanner</h2>
            </div>
            <form onSubmit={handleBarcodeLookup} className="flex gap-2">
              <input
                value={scanCode}
                onChange={(e) => setScanCode(e.target.value)}
                placeholder="Scan barcode, SKU, or LOT number..."
                className="flex-1 rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm font-mono"
              />
              <button
                type="submit"
                className="rounded-lg bg-stone-950 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                Lookup
              </button>
            </form>
            {scanResult && (
              <pre className="rounded-xl bg-[#FAF9F6] border border-[#E2DFD7] p-3 text-xs font-mono overflow-x-auto text-stone-800">
                {JSON.stringify(scanResult, null, 2)}
              </pre>
            )}
          </div>

          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-center gap-2">
              <Upload className="h-5 w-5 text-amber-600" />
              <h2 className="font-display text-base font-bold text-stone-950">Bulk CSV / EDI Catalog Import</h2>
            </div>
            <textarea
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              className="w-full rounded-lg border border-[#D8D4CB] p-3 font-mono text-xs"
            />
            <button
              type="button"
              onClick={() => csvMutation.mutate()}
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400 cursor-pointer"
            >
              Validate &amp; Import CSV
            </button>
          </div>
        </div>
      )}
    </AppShell>
  );
}
