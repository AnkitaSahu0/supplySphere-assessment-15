'use client';

import { useQuery } from '@tanstack/react-query';
import { BarChart3, Clock, Layers, TrendingUp } from 'lucide-react';
import React from 'react';
import { AppShell } from '@/components/AppShell';
import { apiRequest } from '@/lib/api';

export default function AnalyticsPage() {
  const query = useQuery({
    queryKey: ['analytics-full'],
    queryFn: () =>
      apiRequest<{
        supplierPerformance: Array<{ code: string; name: string; leadTimeDays: number; onTimeRate: number; qualityScore: number; compositeScore: number }>;
        inventoryAging: { fresh0To15Days: number; aged16To45Days: number; stale45PlusDays: number; totalValuation: number };
        productionYield: { totalPlanned: number; totalProduced: number; totalScrap: number; yieldPct: number };
        orderFulfillment: { totalDispatches: number; fulfilledCount: number; fulfillmentRatePct: number };
        downtimeSummary: { totalMinutes: number; totalImpactUnits: number; logs: Array<{ id: string; line_name: string; reason_category: string; duration_minutes: number; impact_units: number }> };
      }>('/integrations/analytics/overview'),
  });

  const d = query.data;

  return (
    <AppShell
      title="Operations Analytics & Reporting"
      subtitle="Supplier performance ranking, inventory aging buckets, production yield, fulfillment, and line downtime"
    >
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">
        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-stone-500">
            <span>Yield Rate</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-stone-950">{d?.productionYield.yieldPct ?? 0}%</div>
          <div className="text-xs text-stone-500 mt-1">Scrap: {d?.productionYield.totalScrap ?? 0} units</div>
        </div>

        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-stone-500">
            <span>Fulfillment Rate</span>
            <BarChart3 className="h-4 w-4 text-sky-600" />
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-stone-950">{d?.orderFulfillment.fulfillmentRatePct ?? 0}%</div>
          <div className="text-xs text-stone-500 mt-1">{d?.orderFulfillment.fulfilledCount ?? 0} of {d?.orderFulfillment.totalDispatches ?? 0} dispatched</div>
        </div>

        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-stone-500">
            <span>Inventory Valuation</span>
            <Layers className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-stone-950">
            ${(d?.inventoryAging.totalValuation ?? 0).toLocaleString()}
          </div>
          <div className="text-xs text-stone-500 mt-1">
            0-15d: {d?.inventoryAging.fresh0To15Days ?? 0} | 16-45d: {d?.inventoryAging.aged16To45Days ?? 0} | 45d+: {d?.inventoryAging.stale45PlusDays ?? 0}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-stone-500">
            <span>Total Downtime</span>
            <Clock className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-2 font-display text-2xl font-extrabold text-stone-950">{d?.downtimeSummary.totalMinutes ?? 0} mins</div>
          <div className="text-xs text-stone-500 mt-1">{d?.downtimeSummary.totalImpactUnits ?? 0} lost units</div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
          <h2 className="font-display text-base font-bold text-stone-950 mb-4">Supplier Composite Performance</h2>
          <div className="space-y-3">
            {(d?.supplierPerformance || []).map((s) => (
              <div key={s.code} className="rounded-xl border border-[#ECE9E1] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="font-mono text-xs font-bold text-amber-700 mr-2">{s.code}</span>
                    <span className="text-sm font-bold text-stone-900">{s.name}</span>
                  </div>
                  <span className="font-mono text-sm font-bold text-stone-950">{s.compositeScore} / 100</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-stone-100 overflow-hidden">
                  <div className="h-full rounded-full bg-stone-950" style={{ width: `${s.compositeScore}%` }} />
                </div>
                <div className="flex justify-between text-xs text-stone-500">
                  <span>On-Time: {s.onTimeRate}%</span>
                  <span>Quality: {s.qualityScore}%</span>
                  <span>Lead: {s.leadTimeDays}d</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
          <h2 className="font-display text-base font-bold text-stone-950 mb-4">Equipment &amp; Line Downtime Logs</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2DFD7] text-stone-500 uppercase">
                  <th className="pb-2.5 pr-3">Line</th>
                  <th className="pb-2.5 pr-3">Category</th>
                  <th className="pb-2.5 pr-3 text-right">Duration</th>
                  <th className="pb-2.5 text-right">Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {(d?.downtimeSummary.logs || []).map((log) => (
                  <tr key={log.id}>
                    <td className="py-3 pr-3 font-mono font-bold text-stone-900">{log.line_name}</td>
                    <td className="py-3 pr-3 text-stone-700">{log.reason_category}</td>
                    <td className="py-3 pr-3 text-right font-mono">{log.duration_minutes} min</td>
                    <td className="py-3 text-right font-mono text-rose-700">{log.impact_units} units</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
