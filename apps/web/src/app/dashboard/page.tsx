'use client';

import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowUpRight,
  Boxes,
  ClipboardCheck,
  Factory,
  ShoppingCart,
  TrendingUp,
  Truck,
} from 'lucide-react';
import Link from 'next/link';
import React from 'react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import { apiRequest } from '@/lib/api';

export default function DashboardPage() {
  const analyticsQuery = useQuery({
    queryKey: ['analytics-overview'],
    queryFn: () =>
      apiRequest<{
        supplierPerformance: { code: string; name: string; compositeScore: number; onTimeRate: number }[];
        inventoryAging: { fresh0To15Days: number; aged16To45Days: number; stale45PlusDays: number; totalValuation: number };
        productionYield: { totalPlanned: number; totalProduced: number; yieldPct: number };
        orderFulfillment: { totalDispatches: number; fulfilledCount: number; fulfillmentRatePct: number };
        downtimeSummary: { totalMinutes: number; totalImpactUnits: number };
      }>('/integrations/analytics/overview'),
  });

  const poQuery = useQuery({
    queryKey: ['purchase-orders-dash'],
    queryFn: () => apiRequest<Array<{ id: string; po_number: string; supplier_name: string; total_amount: string; status: string }>>('/purchase-orders?limit=5'),
  });

  const woQuery = useQuery({
    queryKey: ['work-orders-dash'],
    queryFn: () => apiRequest<Array<{ id: string; wo_number: string; finished_item_name: string; planned_qty: string; produced_qty: string; status: string }>>('/work-orders'),
  });

  const incidentsQuery = useQuery({
    queryKey: ['incidents-dash'],
    queryFn: () => apiRequest<Array<{ id: string; incident_code: string; title: string; severity: string; status: string }>>('/integrations/incidents'),
  });

  const analytics = analyticsQuery.data;

  return (
    <AppShell
      title="Executive Operations Command"
      subtitle="Live plant throughput, procurement spend, inventory valuation, and quality posture"
      actions={
        <Link
          href="/planning"
          className="inline-flex items-center gap-1.5 rounded-lg bg-stone-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-stone-800 transition-colors"
        >
          Run MRP Plan
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      }
    >
      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Inventory Valuation</span>
            <Boxes className="h-4 w-4 text-amber-600" />
          </div>
          <div className="mt-3 font-display text-2xl font-extrabold text-stone-950 tabular-nums">
            ${(analytics?.inventoryAging.totalValuation ?? 0).toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-stone-500">
            {analytics?.inventoryAging.fresh0To15Days ?? 0} fresh lots • {analytics?.inventoryAging.aged16To45Days ?? 0} aging
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Production Yield</span>
            <Factory className="h-4 w-4 text-emerald-700" />
          </div>
          <div className="mt-3 font-display text-2xl font-extrabold text-stone-950 tabular-nums">
            {analytics?.productionYield.yieldPct ?? 0}%
          </div>
          <div className="mt-1 text-xs text-stone-500">
            {analytics?.productionYield.totalProduced ?? 0} produced of {analytics?.productionYield.totalPlanned ?? 0} planned
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Order Fulfillment</span>
            <Truck className="h-4 w-4 text-sky-700" />
          </div>
          <div className="mt-3 font-display text-2xl font-extrabold text-stone-950 tabular-nums">
            {analytics?.orderFulfillment.fulfillmentRatePct ?? 0}%
          </div>
          <div className="mt-1 text-xs text-stone-500">
            {analytics?.orderFulfillment.fulfilledCount ?? 0} shipped of {analytics?.orderFulfillment.totalDispatches ?? 0} staged
          </div>
        </div>

        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between text-stone-500">
            <span className="text-xs font-semibold uppercase tracking-wider">Line Downtime</span>
            <AlertTriangle className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-3 font-display text-2xl font-extrabold text-stone-950 tabular-nums">
            {analytics?.downtimeSummary.totalMinutes ?? 0} min
          </div>
          <div className="mt-1 text-xs text-stone-500">
            {analytics?.downtimeSummary.totalImpactUnits ?? 0} units impacted across active lines
          </div>
        </div>
      </div>

      {/* Quick Action Shortcuts */}
      <div className="mt-6 grid gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: 'New PO', href: '/procurement', icon: ShoppingCart },
          { label: 'Receive Goods', href: '/goods-receipt', icon: Boxes },
          { label: 'Work Orders', href: '/work-orders', icon: Factory },
          { label: 'QA Holds', href: '/quality', icon: ClipboardCheck },
          { label: 'Shipments', href: '/dispatch', icon: Truck },
          { label: 'Analytics', href: '/analytics', icon: TrendingUp },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-2.5 rounded-xl border border-[#E2DFD7] bg-white px-4 py-3 text-xs font-semibold text-stone-800 hover:border-amber-500 hover:text-amber-800 transition-colors"
            >
              <Icon className="h-4 w-4 text-amber-600 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </div>

      {/* Operational Grids */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Recent Purchase Orders */}
        <div className="lg:col-span-6 rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-stone-950">Active Purchase Orders</h2>
            <Link href="/procurement" className="text-xs font-semibold text-amber-700 hover:text-amber-800">
              View All
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2DFD7] text-xs font-semibold uppercase tracking-wider text-stone-500">
                  <th className="pb-2.5 pr-3">PO #</th>
                  <th className="pb-2.5 pr-3">Supplier</th>
                  <th className="pb-2.5 pr-3 text-right">Amount</th>
                  <th className="pb-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {(poQuery.data || []).map((po) => (
                  <tr key={po.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 pr-3 font-mono text-xs font-semibold text-stone-900">{po.po_number}</td>
                    <td className="py-3 pr-3 text-stone-700">{po.supplier_name}</td>
                    <td className="py-3 pr-3 text-right font-mono text-xs tabular-nums">
                      ${Number(po.total_amount).toLocaleString()}
                    </td>
                    <td className="py-3 text-right">
                      <StatusBadge status={po.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Active Work Orders */}
        <div className="lg:col-span-6 rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-stone-950">Shop Floor Work Orders</h2>
            <Link href="/work-orders" className="text-xs font-semibold text-amber-700 hover:text-amber-800">
              Manage Floor
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2DFD7] text-xs font-semibold uppercase tracking-wider text-stone-500">
                  <th className="pb-2.5 pr-3">WO #</th>
                  <th className="pb-2.5 pr-3">Assembly</th>
                  <th className="pb-2.5 pr-3 text-right">Qty</th>
                  <th className="pb-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {(woQuery.data || []).slice(0, 5).map((wo) => (
                  <tr key={wo.id} className="hover:bg-[#FAF9F6]">
                    <td className="py-3 pr-3 font-mono text-xs font-semibold text-stone-900">{wo.wo_number}</td>
                    <td className="py-3 pr-3 text-stone-700">{wo.finished_item_name}</td>
                    <td className="py-3 pr-3 text-right font-mono text-xs tabular-nums">
                      {Number(wo.produced_qty)} / {Number(wo.planned_qty)}
                    </td>
                    <td className="py-3 text-right">
                      <StatusBadge status={wo.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Supplier Composite Scorecard + Open Incidents */}
        <div className="lg:col-span-7 rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-stone-950">Supplier Reliability Scorecards</h2>
            <Link href="/suppliers" className="text-xs font-semibold text-amber-700 hover:text-amber-800">
              Directory
            </Link>
          </div>
          <div className="space-y-3">
            {(analytics?.supplierPerformance || []).map((s) => (
              <div key={s.code} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#ECE9E1] bg-[#FAF9F6] p-3.5">
                <div>
                  <div className="text-sm font-bold text-stone-900">{s.name}</div>
                  <div className="font-mono text-xs text-stone-500">{s.code} • On-Time {s.onTimeRate}%</div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-28 h-2 rounded-full bg-stone-200 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-amber-500"
                      style={{ width: `${Math.min(100, s.compositeScore)}%` }}
                    />
                  </div>
                  <span className="font-mono text-xs font-bold text-stone-900 tabular-nums">
                    {s.compositeScore} pts
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-base font-bold text-stone-950">Active Operational Incidents</h2>
            <Link href="/incidents" className="text-xs font-semibold text-amber-700 hover:text-amber-800">
              Incident Center
            </Link>
          </div>
          <div className="space-y-3">
            {(incidentsQuery.data || []).slice(0, 4).map((inc) => (
              <div key={inc.id} className="rounded-xl border border-[#ECE9E1] p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-stone-900">{inc.incident_code}</span>
                  <div className="flex items-center gap-1.5">
                    <StatusBadge status={inc.severity} />
                    <StatusBadge status={inc.status} />
                  </div>
                </div>
                <div className="text-sm font-medium text-stone-800">{inc.title}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
