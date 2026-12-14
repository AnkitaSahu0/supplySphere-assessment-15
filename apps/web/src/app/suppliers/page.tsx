'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Plus, Search } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { ApiClientError, apiRequest } from '@/lib/api';

interface Supplier {
  id: string;
  code: string;
  name: string;
  contact_name: string;
  contact_email: string;
  phone: string;
  lead_time_days: number;
  rating: string;
  on_time_rate: string;
  quality_score: string;
  total_orders: number;
}

export default function SuppliersPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    contactName: '',
    contactEmail: '',
    phone: '',
    leadTimeDays: 7,
  });
  const [msg, setMsg] = useState('');

  const suppliersQuery = useQuery({
    queryKey: ['suppliers', search],
    queryFn: () => apiRequest<Supplier[]>(`/suppliers${search ? `?search=${encodeURIComponent(search)}` : ''}`),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest('/suppliers', {
        method: 'POST',
        body: JSON.stringify(form),
      }),
    onSuccess: () => {
      setShowAdd(false);
      setMsg('Supplier onboarded successfully.');
      setForm({ code: '', name: '', contactName: '', contactEmail: '', phone: '', leadTimeDays: 7 });
      qc.invalidateQueries({ queryKey: ['suppliers'] });
    },
    onError: (err) => {
      setMsg(err instanceof ApiClientError ? err.message : 'Unable to add supplier.');
    },
  });

  return (
    <AppShell
      title="Suppliers Directory"
      subtitle="Approved vendor master data, lead times, and on-time quality performance"
      actions={
        <button
          type="button"
          onClick={() => setShowAdd(!showAdd)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-stone-950 hover:bg-amber-400 cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Supplier
        </button>
      }
    >
      {msg && (
        <div className="mb-4 rounded-xl border border-[#E2DFD7] bg-white px-4 py-3 text-sm font-medium text-stone-800">
          {msg}
        </div>
      )}

      {showAdd && (
        <div className="mb-6 rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs">
          <h2 className="font-display text-base font-bold text-stone-950 mb-4">Onboard New Supplier</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <input
              placeholder="Supplier Code (e.g. SUP-TIT-04)"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              className="rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
            />
            <input
              placeholder="Company Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
            />
            <input
              placeholder="Contact Person"
              value={form.contactName}
              onChange={(e) => setForm({ ...form, contactName: e.target.value })}
              className="rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
            />
            <input
              placeholder="Contact Email"
              type="email"
              value={form.contactEmail}
              onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
              className="rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
            />
            <input
              placeholder="Phone"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
            />
            <input
              placeholder="Lead Time (Days)"
              type="number"
              value={form.leadTimeDays}
              onChange={(e) => setForm({ ...form, leadTimeDays: Number(e.target.value) })}
              className="rounded-lg border border-[#D8D4CB] px-3 py-2 text-sm"
            />
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-lg border border-[#D8D4CB] px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => createMutation.mutate()}
              className="rounded-lg bg-stone-950 px-4 py-2 text-xs font-semibold text-white cursor-pointer"
            >
              Save Supplier
            </button>
          </div>
        </div>
      )}

      <div className="mb-5 relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search supplier name or code..."
          className="w-full rounded-xl border border-[#D8D4CB] bg-white py-2.5 pl-9 pr-3 text-sm focus:border-amber-600 focus:outline-none"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {(suppliersQuery.data || []).map((s) => (
          <div key={s.id} className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-stone-950 text-amber-400">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-mono text-xs font-bold text-amber-700">{s.code}</div>
                  <h3 className="font-display text-base font-bold text-stone-950">{s.name}</h3>
                </div>
              </div>
              <span className="rounded-lg bg-stone-100 px-2 py-1 font-mono text-xs font-semibold text-stone-700">
                {s.lead_time_days}d lead
              </span>
            </div>

            <div className="text-xs text-stone-600 space-y-1">
              <div>Contact: <span className="font-medium text-stone-900">{s.contact_name}</span></div>
              <div>Email: <span className="font-mono">{s.contact_email}</span></div>
              <div>Phone: <span className="font-mono">{s.phone}</span></div>
            </div>

            <div className="grid grid-cols-3 gap-2 border-t border-[#ECE9E1] pt-3 text-center">
              <div>
                <div className="font-mono text-sm font-bold text-stone-950">{s.on_time_rate}%</div>
                <div className="text-[11px] text-stone-500">On-Time</div>
              </div>
              <div>
                <div className="font-mono text-sm font-bold text-emerald-700">{s.quality_score}%</div>
                <div className="text-[11px] text-stone-500">Quality</div>
              </div>
              <div>
                <div className="font-mono text-sm font-bold text-stone-950">{s.total_orders}</div>
                <div className="text-[11px] text-stone-500">POs</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  );
}
