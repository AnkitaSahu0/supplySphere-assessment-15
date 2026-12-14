'use client';

import {
  Activity,
  AlertTriangle,
  BarChart3,
  Boxes,
  Building2,
  ClipboardCheck,
  Factory,
  FileSpreadsheet,
  GitBranch,
  Home,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
  ShieldCheck,
  ShoppingCart,
  Truck,
  Users,
  Warehouse,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { useAuth } from '@/components/Providers';
import { ROLE_LABELS, type UserRole } from '@/lib/api';

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  group: string;
  roles?: UserRole[];
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Executive Overview', href: '/dashboard', icon: LayoutDashboard, group: 'Command' },
  { label: 'Operations Analytics', href: '/analytics', icon: BarChart3, group: 'Command' },
  { label: 'Purchase Orders', href: '/procurement', icon: ShoppingCart, group: 'Procurement' },
  { label: 'Suppliers Directory', href: '/suppliers', icon: Building2, group: 'Procurement' },
  { label: 'Supplier Portal', href: '/supplier-portal', icon: Users, group: 'Procurement' },
  { label: 'Goods Receipt', href: '/goods-receipt', icon: PackageCheck, group: 'Warehouse' },
  { label: 'Inventory Ledger', href: '/inventory', icon: Boxes, group: 'Warehouse' },
  { label: 'Warehouses & Bins', href: '/warehouses', icon: Warehouse, group: 'Warehouse' },
  { label: 'Bills of Materials', href: '/bom', icon: Layers, group: 'Production' },
  { label: 'MRP & Capacity', href: '/planning', icon: FileSpreadsheet, group: 'Production' },
  { label: 'Work Orders', href: '/work-orders', icon: Factory, group: 'Production' },
  { label: 'Batches & Traceability', href: '/batches', icon: GitBranch, group: 'Production' },
  { label: 'Quality & Holds', href: '/quality', icon: ClipboardCheck, group: 'Assurance' },
  { label: 'Dispatch & Logistics', href: '/dispatch', icon: Truck, group: 'Assurance' },
  { label: 'Incident Recovery', href: '/incidents', icon: AlertTriangle, group: 'Governance' },
  { label: 'Access & Audit Trail', href: '/access-control', icon: ShieldCheck, group: 'Governance' },
];

export function AppShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { user, ready, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (ready && !user) {
      router.replace('/login');
    }
  }, [ready, user, router]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  if (!ready || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F3EE]">
        <div className="flex items-center gap-3 rounded-xl border border-[#E2DFD7] bg-white px-5 py-3 shadow-sm">
          <Activity className="h-5 w-5 animate-pulse text-amber-600" />
          <span className="text-sm font-medium text-stone-700">Loading Operations Workspace...</span>
        </div>
      </div>
    );
  }

  const groups = Array.from(new Set(NAV_ITEMS.map((i) => i.group)));

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[#0E1116] text-stone-200">
      <div className="flex h-16 items-center justify-between border-b border-white/10 px-5 shrink-0">
        <Link href="/" className="flex items-center gap-2.5 group">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-stone-950 font-display font-bold text-sm shadow-sm">
            SS
          </div>
          <div>
            <div className="font-display text-sm font-bold tracking-tight text-white">SupplySphere</div>
            <div className="text-[10px] font-medium uppercase tracking-widest text-amber-400/90">
              Plant Operations
            </div>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="rounded-lg p-1.5 text-stone-400 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div>
          <Link
            href="/"
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-stone-400 hover:bg-white/5 hover:text-white transition-colors"
          >
            <Home className="h-4 w-4" />
            Public Home
          </Link>
        </div>

        {groups.map((group) => (
          <div key={group}>
            <div className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-stone-500">
              {group}
            </div>
            <nav className="space-y-0.5">
              {NAV_ITEMS.filter((i) => i.group === group).map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      active
                        ? 'bg-amber-500 text-stone-950 font-semibold shadow-sm'
                        : 'text-stone-300 hover:bg-white/5 hover:text-white'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-stone-950' : 'text-stone-400'}`} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        ))}
      </div>

      <div className="border-t border-white/10 p-4 shrink-0">
        <div className="rounded-xl bg-white/5 p-3">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-white">{user.fullName}</div>
              <div className="truncate text-xs text-amber-400">{ROLE_LABELS[user.role]}</div>
            </div>
            <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-stone-300">
              {user.plantCode}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2 text-[11px] text-stone-400">
            <span>Limit: ${user.approvalLimit.toLocaleString()}</span>
            <button
              type="button"
              onClick={async () => {
                await logout();
                router.push('/login');
              }}
              className="inline-flex items-center gap-1 text-stone-300 hover:text-amber-400 font-medium cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F5F3EE]">
      {/* Desktop fixed rail */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:block lg:w-64">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 w-72 max-w-[85vw]">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content with Fixed Top Header Bar */}
      <div className="flex flex-1 flex-col lg:pl-64 min-w-0 pt-16">
        <header className="fixed top-0 right-0 left-0 lg:left-64 z-30 h-16 border-b border-[#E2DFD7] bg-white/95 backdrop-blur-md shadow-2xs">
          <div className="flex h-full items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="inline-flex items-center justify-center rounded-lg border border-[#E2DFD7] bg-white p-2 text-stone-700 hover:bg-stone-50 lg:hidden"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-stone-950 truncate">
                  {title}
                </h1>
                {subtitle && <p className="hidden sm:block text-xs text-stone-500 truncate">{subtitle}</p>}
              </div>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              {actions}
              <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-[#E2DFD7] bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-semibold text-stone-700">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                {user.plantCode}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
