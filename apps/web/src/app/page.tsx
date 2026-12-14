'use client';

import {
  ArrowRight,
  Boxes,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Factory,
  GitBranch,
  Layers,
  Lock,
  Menu,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Warehouse,
  X,
} from 'lucide-react';
import Link from 'next/link';
import React, { useEffect, useState } from 'react';
import { useAuth } from '@/components/Providers';

const LIFECYCLE_STEPS = [
  {
    code: '01',
    title: 'Supplier Procurement',
    subtitle: 'Sourcing & Spend Control',
    desc: 'Issue structured purchase orders with enforced approval ceilings, supplier acknowledgement tracking, and lead-time visibility.',
    icon: ShoppingCart,
  },
  {
    code: '02',
    title: 'Receiving & Putaway',
    subtitle: 'Dock-to-Bin Accuracy',
    desc: 'Post duplicate-protected goods receipts with automatic unit conversion, lot numbering, and direct bin assignment.',
    icon: Warehouse,
  },
  {
    code: '03',
    title: 'MRP & BOM Planning',
    subtitle: 'Netting & Capacity',
    desc: 'Explode versioned bills of materials against open demand, safety stock thresholds, and plant line capacity.',
    icon: Layers,
  },
  {
    code: '04',
    title: 'Shop Floor Execution',
    subtitle: 'Protected Reservations',
    desc: 'Lock raw materials atomically across competing work orders while recording parent-to-child batch genealogy.',
    icon: Factory,
  },
  {
    code: '05',
    title: 'Quality Gate & Holds',
    subtitle: 'Lot Conformance',
    desc: 'Capture incoming, in-process, and final inspection measurements and automatically hold non-conforming lots.',
    icon: ClipboardCheck,
  },
  {
    code: '06',
    title: 'Verified Dispatch',
    subtitle: 'QA-Cleared Logistics',
    desc: 'Compare carrier transit rates, generate tracking numbers, and release finished shipments only after QA clearance.',
    icon: Truck,
  },
];

const ROLE_WORKSPACES = [
  {
    role: 'Procurement Officer',
    scope: 'Purchasing & Vendor Relations',
    detail: 'Create purchase orders, manage approved suppliers, monitor lead times, and coordinate dock deliveries.',
    control: 'Enforced PO spend limit',
  },
  {
    role: 'Supplier Partner',
    scope: 'External Fulfillment Portal',
    detail: 'Review assigned purchase orders, confirm delivery dates, and submit advance shipment notices.',
    control: 'Supplier-scoped order visibility',
  },
  {
    role: 'Warehouse Operator',
    scope: 'Receiving, Bins & Dispatch',
    detail: 'Record goods receipts, run barcode lookups, execute audited stock adjustments, and confirm carrier shipments.',
    control: 'Warehouse & bin scope control',
  },
  {
    role: 'Production Planner',
    scope: 'MRP, BOMs & Work Orders',
    detail: 'Manage BOM revisions, run material requirement plans, reserve components, and release shop-floor orders.',
    control: 'Anti-over-allocation lock',
  },
  {
    role: 'Quality Inspector',
    scope: 'Inspections & Lot Releases',
    detail: 'Record sample defects and tolerances, place questionable batches on hold, and authorize final release.',
    control: 'Mandatory dispatch gate',
  },
  {
    role: 'Finance Officer',
    scope: 'Approvals & Audit Oversight',
    detail: 'Approve high-value purchase requisitions, review inventory valuation, and audit plant-wide stock movements.',
    control: 'Cross-plant audit authority',
  },
];

type PreviewTab = 'ledger' | 'floor' | 'quality';

export default function HomePage() {
  const { user } = useAuth();
  const [mobileMenu, setMobileMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [previewTab, setPreviewTab] = useState<PreviewTab>('ledger');

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="min-h-screen bg-[#F5F3EE] text-stone-950 pt-16">
      {/* Fixed Top Navbar */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 h-16 transition-all duration-200 ${
          scrolled
            ? 'border-b border-white/15 bg-[#0B0E13]/95 shadow-lg backdrop-blur-md'
            : 'border-b border-white/10 bg-[#0E1116]'
        } text-white`}
      >
        <div className="mx-auto flex h-full max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-3 shrink-0">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-500 font-display text-sm font-extrabold text-stone-950 shadow-xs">
              SS
            </div>
            <div className="flex items-center gap-2.5">
              <span className="font-display text-base font-bold tracking-tight text-white">SupplySphere</span>
              <span className="hidden sm:inline-block h-4 w-px bg-white/15" />
              <span className="hidden sm:inline-block text-[11px] font-semibold uppercase tracking-widest text-stone-400">
                Operations Suite
              </span>
            </div>
          </Link>

          <nav className="hidden md:flex items-center gap-1">
            {[
              { label: 'Capabilities', href: '#capabilities' },
              { label: 'Lifecycle', href: '#workflow' },
              { label: 'Role Workspaces', href: '#workspaces' },
              { label: 'Safeguards', href: '#controls' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="rounded-lg px-3.5 py-2 text-sm font-medium text-stone-300 hover:bg-white/5 hover:text-white transition-colors"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            {user ? (
              <Link
                href={user.role === 'supplier' ? '/supplier-portal' : '/dashboard'}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-stone-950 hover:bg-amber-400 transition-colors"
              >
                Open Console
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/register"
                  className="rounded-lg border border-white/15 px-3.5 py-2 text-sm font-medium text-stone-200 hover:bg-white/10 transition-colors"
                >
                  Create Account
                </Link>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-stone-950 hover:bg-amber-400 transition-colors"
                >
                  Sign In
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenu(!mobileMenu)}
            className="rounded-lg border border-white/15 p-2 text-stone-300 hover:bg-white/10 hover:text-white md:hidden"
            aria-label="Toggle navigation menu"
          >
            {mobileMenu ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {/* Mobile Fixed Dropdown Menu */}
        {mobileMenu && (
          <div className="border-b border-white/15 bg-[#12161D] px-4 py-4 space-y-2 shadow-xl md:hidden">
            {[
              { label: 'Capabilities', href: '#capabilities' },
              { label: 'Operational Lifecycle', href: '#workflow' },
              { label: 'Role Workspaces', href: '#workspaces' },
              { label: 'Floor Safeguards', href: '#controls' },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenu(false)}
                className="block rounded-lg px-3 py-2 text-sm font-medium text-stone-200 hover:bg-white/5"
              >
                {item.label}
              </a>
            ))}
            <div className="pt-3 border-t border-white/10 flex flex-col gap-2">
              <Link
                href={user ? '/dashboard' : '/login'}
                onClick={() => setMobileMenu(false)}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2.5 text-sm font-bold text-stone-950"
              >
                {user ? 'Open Operations Console' : 'Sign In to Workspace'}
                <ArrowRight className="h-4 w-4" />
              </Link>
              {!user && (
                <Link
                  href="/register"
                  onClick={() => setMobileMenu(false)}
                  className="inline-flex items-center justify-center rounded-lg border border-white/15 px-4 py-2.5 text-sm font-medium text-stone-200"
                >
                  Create Account
                </Link>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-[#0E1116] text-white industrial-grid">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-amber-400">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                Unified Manufacturing Control Plane
              </div>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-5xl lg:leading-[1.08]">
                Precision control from raw material receipt to verified dispatch.
              </h1>
              <p className="max-w-xl text-base leading-relaxed text-stone-300 sm:text-lg">
                SupplySphere brings supplier purchasing, bin-level warehousing, MRP explosions, shop-floor work orders,
                quality hold gates, and carrier dispatch into one disciplined operational workspace.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href={user ? '/dashboard' : '/login'}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-6 py-3 text-sm font-bold text-stone-950 shadow-sm hover:bg-amber-400 transition-colors"
                >
                  {user ? 'Go to Operations Console' : 'Sign In to Console'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#workflow"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10 transition-colors"
                >
                  Explore Workflow
                  <ChevronRight className="h-4 w-4 text-stone-400" />
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-4 text-xs font-medium text-stone-400">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  Zero stock over-allocation
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  Duplicate receipt protection
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                  Full lot genealogy
                </span>
              </div>
            </div>

            {/* Interactive Executive Operations Workbench Preview */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-white/15 bg-[#151A22] shadow-2xl overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#11151C] px-5 py-3.5">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-widest text-amber-400">
                      Live Plant Snapshot
                    </div>
                    <div className="font-display text-sm font-bold text-white">PLT-NORTH • Primary Facility</div>
                  </div>
                  <div className="flex rounded-lg border border-white/10 bg-black/30 p-0.5 text-xs">
                    {[
                      { id: 'ledger', label: 'Stock Ledger' },
                      { id: 'floor', label: 'Shop Floor' },
                      { id: 'quality', label: 'QA Gate' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setPreviewTab(tab.id as PreviewTab)}
                        className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                          previewTab === tab.id ? 'bg-amber-500 text-stone-950 font-semibold' : 'text-stone-300 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-5 space-y-3">
                  {previewTab === 'ledger' && (
                    <>
                      <div className="grid grid-cols-3 gap-2.5 text-left">
                        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                          <div className="text-[11px] text-stone-400">Alloy Steel (KG)</div>
                          <div className="mt-1 font-mono text-base font-bold text-white tabular-nums">800.0</div>
                          <div className="text-[11px] text-emerald-400">740 available</div>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                          <div className="text-[11px] text-stone-400">Copper Coil (KG)</div>
                          <div className="mt-1 font-mono text-base font-bold text-white tabular-nums">320.0</div>
                          <div className="text-[11px] text-emerald-400">295 available</div>
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                          <div className="text-[11px] text-stone-400">Thermal Sensors</div>
                          <div className="mt-1 font-mono text-base font-bold text-amber-400 tabular-nums">95.0</div>
                          <div className="text-[11px] text-amber-300">Below reorder pt</div>
                        </div>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-black/20 p-3.5 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2.5">
                          <Boxes className="h-4 w-4 text-amber-400" />
                          <div>
                            <div className="font-semibold text-white">GRN-2026-5001 • Bin A-01-R1</div>
                            <div className="text-stone-400">Verified PO-2026-1001 dock putaway • Ledger balanced</div>
                          </div>
                        </div>
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-medium text-emerald-300">
                          Reconciled
                        </span>
                      </div>
                    </>
                  )}

                  {previewTab === 'floor' && (
                    <div className="space-y-2.5 text-xs">
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <Factory className="h-4 w-4 text-sky-400" />
                          <div>
                            <div className="font-semibold text-white">WO-2026-3002 • HP9 Control Manifold</div>
                            <div className="text-stone-400">BOM Rev 1 • 20 PCS scheduled • Materials locked</div>
                          </div>
                        </div>
                        <span className="rounded-full bg-sky-500/20 px-2.5 py-0.5 font-medium text-sky-300">
                          Released
                        </span>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5 flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <Lock className="h-4 w-4 text-amber-400" />
                          <div>
                            <div className="font-semibold text-white">Concurrent Contention Guard</div>
                            <div className="text-stone-400">Row-level bin reservation prevents double allocation</div>
                          </div>
                        </div>
                        <span className="font-mono font-semibold text-emerald-400">Active</span>
                      </div>
                    </div>
                  )}

                  {previewTab === 'quality' && (
                    <div className="space-y-2.5 text-xs">
                      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5 flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-white">FG-MTR-2612-01 • 5kW Servo Motor</div>
                          <div className="text-stone-300">Final burn-in &amp; torque audit passed (0 defects)</div>
                        </div>
                        <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-semibold text-emerald-300">
                          Cleared
                        </span>
                      </div>
                      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 flex items-center justify-between">
                        <div>
                          <div className="font-semibold text-white">FG-VLV-2612-02 • HP9 Manifold</div>
                          <div className="text-stone-300">Hydrostatic pressure variance — shipment blocked</div>
                        </div>
                        <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 font-semibold text-rose-300">
                          QA Hold
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-3 gap-2 border-t border-white/10 pt-3 text-center">
                    <div>
                      <div className="font-mono text-sm font-bold text-white tabular-nums">96.4%</div>
                      <div className="text-[11px] text-stone-400">Production Yield</div>
                    </div>
                    <div>
                      <div className="font-mono text-sm font-bold text-amber-400 tabular-nums">94.0%</div>
                      <div className="text-[11px] text-stone-400">On-Time Supply</div>
                    </div>
                    <div>
                      <div className="font-mono text-sm font-bold text-emerald-400 tabular-nums">100%</div>
                      <div className="text-[11px] text-stone-400">Lot Traceability</div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Architectural Metric Band */}
      <section id="capabilities" className="border-b border-[#E2DFD7] bg-white">
        <div className="mx-auto max-w-7xl grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2DFD7]">
          {[
            { value: '11', label: 'Core Manufacturing Modules', sub: 'Procurement through dispatch' },
            { value: '6', label: 'Role-Scoped Workspaces', sub: 'Plant, warehouse & spend limits' },
            { value: '100%', label: 'Parent-Child Lot Genealogy', sub: 'Forward & backward recall trace' },
            { value: 'Zero', label: 'Double-Booked Inventory', sub: 'Atomic bin-level reservation locks' },
          ].map((stat) => (
            <div key={stat.label} className="px-6 py-7">
              <div className="font-display text-2xl sm:text-3xl font-extrabold text-stone-950 tabular-nums">
                {stat.value}
              </div>
              <div className="mt-1 text-sm font-bold text-stone-900">{stat.label}</div>
              <div className="mt-0.5 text-xs text-stone-500">{stat.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* Operational Lifecycle Grid */}
      <section id="workflow" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <div className="text-xs font-bold uppercase tracking-widest text-amber-700">
              End-to-End Operational Flow
            </div>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-950">
              Six synchronized stages from vendor dock to customer delivery.
            </h2>
          </div>
          <p className="max-w-md text-sm text-stone-600">
            Every receipt, reservation, consumption, inspection, and dispatch creates a permanent, auditable record.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {LIFECYCLE_STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.code}
                className="group rounded-2xl border border-[#E2DFD7] bg-white p-6 shadow-xs transition-all hover:-translate-y-0.5 hover:border-amber-500/70 hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-stone-950 text-amber-400">
                    <Icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-md bg-[#F5F3EE] px-2.5 py-1 font-mono text-xs font-bold text-stone-600">
                    STAGE {step.code}
                  </span>
                </div>
                <div className="mt-4 text-[11px] font-bold uppercase tracking-wider text-amber-700">
                  {step.subtitle}
                </div>
                <h3 className="mt-0.5 font-display text-lg font-bold text-stone-950">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-stone-600">{step.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Role Workspaces */}
      <section id="workspaces" className="border-y border-[#E2DFD7] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="max-w-2xl">
              <div className="text-xs font-bold uppercase tracking-widest text-amber-700">
                Role-Based Access &amp; Accountability
              </div>
              <h2 className="mt-2 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-950">
                Purpose-built workspaces for every team on the floor.
              </h2>
            </div>
            <Link
              href={user ? '/dashboard' : '/login'}
              className="inline-flex items-center gap-2 self-start rounded-lg bg-stone-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-stone-800 transition-colors"
            >
              {user ? 'Open Console' : 'Sign In to Your Role'}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {ROLE_WORKSPACES.map((item) => (
              <div
                key={item.role}
                className="rounded-2xl border border-[#E2DFD7] bg-[#FAF9F6] p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                    {item.scope}
                  </div>
                  <h3 className="mt-1 font-display text-lg font-bold text-stone-950">{item.role}</h3>
                  <p className="mt-2 text-sm text-stone-600 leading-relaxed">{item.detail}</p>
                </div>
                <div className="mt-5 pt-3.5 border-t border-[#E2DFD7] flex items-center gap-2 text-xs font-semibold text-stone-800">
                  <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
                  <span>{item.control}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Floor Safeguards */}
      <section id="controls" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-[#0E1116] p-8 sm:p-12 text-white grid gap-8 lg:grid-cols-12 lg:items-center industrial-grid">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-amber-400">
              <GitBranch className="h-4 w-4" />
              Operational Integrity &amp; Recovery
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              Engineered to keep inventory accurate under concurrent demand.
            </h2>
            <p className="text-sm sm:text-base text-stone-300 leading-relaxed">
              When multiple work orders compete for constrained raw materials or duplicate dock deliveries arrive,
              SupplySphere enforces atomic reservations, blocks over-receipts, and holds non-conforming batches prior
              to customer dispatch.
            </p>
            <div className="pt-2">
              <Link
                href={user ? '/incidents' : '/login'}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-stone-950 hover:bg-amber-400 transition-colors"
              >
                Explore Operations Console
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 grid gap-3">
            {[
              'Atomic material reservations prevent over-allocation',
              'Idempotent receiving prevents duplicate PO stock-in',
              'Mandatory QA pass gate before customer dispatch',
              'Parent-to-child batch genealogy & financial audit logs',
            ].map((point) => (
              <div
                key={point}
                className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3.5 text-sm text-stone-200"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>{point}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Structured Enterprise Footer */}
      <footer className="border-t border-[#E2DFD7] bg-white">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2 space-y-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-950 font-display text-xs font-extrabold text-amber-400">
                  SS
                </div>
                <span className="font-display text-base font-bold text-stone-950">SupplySphere</span>
              </div>
              <p className="max-w-md text-xs leading-relaxed text-stone-600">
                Integrated procurement, warehouse management, production planning, quality inspection, and dispatch
                operations platform for discrete and process manufacturers.
              </p>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-stone-900">Platform</div>
              <div className="flex flex-col gap-1.5 text-xs text-stone-600">
                <a href="#capabilities" className="hover:text-stone-950">Capabilities</a>
                <a href="#workflow" className="hover:text-stone-950">Operational Lifecycle</a>
                <a href="#workspaces" className="hover:text-stone-950">Role Workspaces</a>
                <a href="#controls" className="hover:text-stone-950">Floor Safeguards</a>
              </div>
            </div>
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-stone-900">Workspace Access</div>
              <div className="flex flex-col gap-1.5 text-xs text-stone-600">
                <Link href="/login" className="hover:text-stone-950">Sign In</Link>
                <Link href="/register" className="hover:text-stone-950">Create Account</Link>
                <Link href="/dashboard" className="hover:text-stone-950">Executive Console</Link>
              </div>
            </div>
          </div>
          <div className="mt-8 border-t border-[#ECE9E1] pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-stone-500">
            <span>SupplySphere Manufacturing &amp; Supply Chain Operations</span>
            <span>All operational transactions audited &amp; lot-traceable</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
