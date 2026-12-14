'use client';

import { useMutation } from '@tanstack/react-query';
import { AlertCircle, Gauge, Play } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import { apiRequest } from '@/lib/api';

interface MrpResult {
  horizonDays: number;
  demandMultiplier: number;
  capacityUtilizationPct: number;
  monthlyCapacityUnits: number;
  activeWorkOrderUnits: number;
  totalShortageCost: number;
  shortages: Array<{
    sku: string;
    name: string;
    availableQty: number;
    totalDemandQty: number;
    safetyStock: number;
    recommendedOrderQty: number;
    estimatedCost: number;
    leadTimeDays: number;
    reason: string;
  }>;
  items: Array<{
    sku: string;
    name: string;
    unit: string;
    availableQty: number;
    woDemandQty: number;
    forecastDemandQty: number;
    safetyStock: number;
    netRequirementQty: number;
    status: string;
  }>;
  assumptions: string[];
}

export default function PlanningPage() {
  const [multiplier, setMultiplier] = useState(1.0);
  const [horizonDays, setHorizonDays] = useState(30);

  const mrpMutation = useMutation({
    mutationFn: () =>
      apiRequest<MrpResult>('/integrations/planning/mrp-run', {
        method: 'POST',
        body: JSON.stringify({ demandForecastMultiplier: multiplier, horizonDays }),
      }),
  });

  useEffect(() => {
    mrpMutation.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const data = mrpMutation.data;

  return (
    <AppShell
      title="MRP & Production Capacity Planning"
      subtitle="Material requirement explosions, safety-stock shortages, demand scenarios, and shop capacity"
      actions={
        <button
          type="button"
          onClick={() => mrpMutation.mutate()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400 cursor-pointer"
        >
          <Play className="h-3.5 w-3.5" />
          Recalculate MRP
        </button>
      }
    >
      {/* Controls */}
      <div className="mb-6 rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs flex flex-wrap items-end gap-4">
        <div>
          <label className="block text-xs font-semibold uppercase text-stone-600">Demand Forecast Multiplier</label>
          <input
            type="number"
            step="0.1"
            min="0.5"
            max="3.0"
            value={multiplier}
            onChange={(e) => setMultiplier(Number(e.target.value))}
            className="mt-1 w-40 rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm font-mono"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold uppercase text-stone-600">Planning Horizon (Days)</label>
          <select
            value={horizonDays}
            onChange={(e) => setHorizonDays(Number(e.target.value))}
            className="mt-1 w-44 rounded-lg border border-[#D8D4CB] bg-white px-3 py-2 text-sm"
          >
            <option value={14}>14 Days (Sprint)</option>
            <option value={30}>30 Days (Monthly)</option>
            <option value={60}>60 Days (Bi-Monthly)</option>
            <option value={90}>90 Days (Quarter)</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => mrpMutation.mutate()}
          className="rounded-lg bg-stone-950 px-5 py-2.5 text-xs font-bold text-white hover:bg-stone-800 cursor-pointer"
        >
          Simulate Scenario
        </button>
      </div>

      {mrpMutation.error && (
        <div className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          Planning engine is temporarily unavailable. Please verify the analytics service is running.
        </div>
      )}

      {data && (
        <div className="space-y-6">
          {/* Top Metrics */}
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between text-stone-500 text-xs font-semibold uppercase">
                <span>Capacity Utilization</span>
                <Gauge className="h-4 w-4 text-amber-600" />
              </div>
              <div className="mt-2 font-display text-2xl font-extrabold text-stone-950 tabular-nums">
                {data.capacityUtilizationPct}%
              </div>
              <div className="mt-1 text-xs text-stone-500">
                {data.activeWorkOrderUnits} open units / {data.monthlyCapacityUnits} horizon capacity
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
              <div className="text-xs font-semibold uppercase text-stone-500">Shortage Replenishment Cost</div>
              <div className="mt-2 font-display text-2xl font-extrabold text-rose-700 tabular-nums">
                ${data.totalShortageCost.toLocaleString()}
              </div>
              <div className="mt-1 text-xs text-stone-500">{data.shortages.length} materials below net requirement</div>
            </div>

            <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
              <div className="text-xs font-semibold uppercase text-stone-500">Explainable Planning Basis</div>
              <ul className="mt-2 space-y-1 text-xs text-stone-600">
                {data.assumptions.map((a, i) => (
                  <li key={i}>• {a}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Shortage Report */}
          {data.shortages.length > 0 && (
            <div className="rounded-2xl border border-rose-200 bg-rose-50/50 p-5 space-y-3">
              <div className="flex items-center gap-2 text-rose-900">
                <AlertCircle className="h-5 w-5" />
                <h2 className="font-display text-base font-bold">Material Shortage Alerts</h2>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {data.shortages.map((s) => (
                  <div key={s.sku} className="rounded-xl border border-rose-200 bg-white p-4 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-stone-950">{s.sku} — {s.name}</span>
                      <span className="font-mono text-xs font-bold text-rose-700">Order {s.recommendedOrderQty}</span>
                    </div>
                    <p className="text-xs text-stone-600">{s.reason}</p>
                    <div className="text-[11px] font-mono text-stone-500">
                      Est. Spend: ${s.estimatedCost.toLocaleString()} • Lead Time: {s.leadTimeDays}d
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* MRP Netting Matrix */}
          <div className="rounded-2xl border border-[#E2DFD7] bg-white shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E2DFD7] bg-[#FAF9F6] text-xs font-semibold uppercase tracking-wider text-stone-500">
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Material</th>
                    <th className="px-4 py-3 text-right">Available</th>
                    <th className="px-4 py-3 text-right">WO Demand</th>
                    <th className="px-4 py-3 text-right">Forecast</th>
                    <th className="px-4 py-3 text-right">Safety Stock</th>
                    <th className="px-4 py-3 text-right">Net Req</th>
                    <th className="px-4 py-3 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE6]">
                  {data.items.map((row) => (
                    <tr key={row.sku} className="hover:bg-[#FAF9F6]">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-stone-950">{row.sku}</td>
                      <td className="px-4 py-3 text-xs font-medium text-stone-800">{row.name}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs">{row.availableQty} {row.unit}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs">{row.woDemandQty}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs">{row.forecastDemandQty}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs">{row.safetyStock}</td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-bold text-rose-700">{row.netRequirementQty}</td>
                      <td className="px-4 py-3 text-right"><StatusBadge status={row.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
