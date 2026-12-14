'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { useAuth } from '@/components/Providers';
import { StatusBadge } from '@/components/StatusBadge';
import { ApiClientError, ROLE_LABELS, apiRequest, type UserRole } from '@/lib/api';

interface UserPolicyRow {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  plant_code: string;
  warehouse_code: string | null;
  department: string;
  approval_limit: string;
  is_active: boolean;
}

interface AuditRow {
  id: string;
  actor_email: string;
  actor_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  plant_code: string;
  reason: string;
  created_at: string;
}

export default function AccessControlPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [msg, setMsg] = useState('');

  const usersQuery = useQuery({
    queryKey: ['access-users'],
    queryFn: () => apiRequest<UserPolicyRow[]>('/auth/users'),
    enabled: ['finance_officer', 'procurement_officer', 'production_planner'].includes(user?.role || ''),
  });

  const auditQuery = useQuery({
    queryKey: ['audit-logs'],
    queryFn: () => apiRequest<AuditRow[]>('/auth/audit-logs?limit=40'),
  });

  const updateLimitMutation = useMutation({
    mutationFn: ({ id, approvalLimit }: { id: string; approvalLimit: number }) =>
      apiRequest(`/auth/users/${id}/permissions`, {
        method: 'PATCH',
        body: JSON.stringify({ approvalLimit }),
      }),
    onSuccess: () => {
      setMsg('User approval limit updated and logged.');
      qc.invalidateQueries({ queryKey: ['access-users'] });
      qc.invalidateQueries({ queryKey: ['audit-logs'] });
    },
    onError: (err) => setMsg(err instanceof ApiClientError ? err.message : 'Only Finance Officers can update limits.'),
  });

  return (
    <AppShell
      title="Access Control & Immutable Audit Log"
      subtitle="Plant, warehouse, and department permissions, spend approval ceilings, and security audit history"
    >
      {msg && (
        <div className="mb-4 rounded-xl border border-[#E2DFD7] bg-white px-4 py-3 text-sm font-medium text-stone-800">
          {msg}
        </div>
      )}

      {usersQuery.data && (
        <div className="mb-6 rounded-2xl border border-[#E2DFD7] bg-white shadow-xs overflow-hidden">
          <div className="border-b border-[#E2DFD7] px-5 py-3.5 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-amber-600" />
            <h2 className="font-display text-sm font-bold text-stone-950">Role &amp; Plant Authorization Matrix</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#E2DFD7] bg-[#FAF9F6] text-xs font-semibold uppercase tracking-wider text-stone-500">
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Plant / Warehouse</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3 text-right">Approval Limit</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE6]">
                {usersQuery.data.map((u) => (
                  <tr key={u.id} className="hover:bg-[#FAF9F6]">
                    <td className="px-4 py-3">
                      <div className="text-xs font-bold text-stone-950">{u.full_name}</div>
                      <div className="font-mono text-[11px] text-stone-500">{u.email}</div>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-stone-800">{ROLE_LABELS[u.role]}</td>
                    <td className="px-4 py-3 font-mono text-xs text-stone-600">
                      {u.plant_code} {u.warehouse_code ? `/ ${u.warehouse_code}` : ''}
                    </td>
                    <td className="px-4 py-3 text-xs capitalize text-stone-600">{u.department.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold">
                      ${Number(u.approval_limit).toLocaleString()}
                      {user?.role === 'finance_officer' && (
                        <button
                          type="button"
                          onClick={() =>
                            updateLimitMutation.mutate({
                              id: u.id,
                              approvalLimit: Number(u.approval_limit) + 5000,
                            })
                          }
                          className="ml-2 rounded border border-[#D8D4CB] px-1.5 py-0.5 text-[10px] hover:bg-stone-100 cursor-pointer"
                        >
                          +$5k
                        </button>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <StatusBadge status={u.is_active ? 'active' : 'archived'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Immutable Audit Trail */}
      <div className="rounded-2xl border border-[#E2DFD7] bg-white shadow-xs overflow-hidden">
        <div className="border-b border-[#E2DFD7] px-5 py-3.5">
          <h2 className="font-display text-sm font-bold text-stone-950">Auditable Security &amp; Stock Trail</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2DFD7] bg-[#FAF9F6] font-semibold uppercase tracking-wider text-stone-500">
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Entity</th>
                <th className="px-4 py-3">Plant</th>
                <th className="px-4 py-3">Reason / Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {(auditQuery.data || []).map((a) => (
                <tr key={a.id} className="hover:bg-[#FAF9F6]">
                  <td className="px-4 py-3 font-mono font-bold text-stone-900">{a.action}</td>
                  <td className="px-4 py-3 text-stone-700">{a.actor_email}</td>
                  <td className="px-4 py-3 font-mono text-stone-600">{a.entity_type}:{a.entity_id}</td>
                  <td className="px-4 py-3 font-mono text-stone-600">{a.plant_code || 'ALL'}</td>
                  <td className="px-4 py-3 text-stone-600">{a.reason || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
