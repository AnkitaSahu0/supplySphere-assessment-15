'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Send } from 'lucide-react';
import React, { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { StatusBadge } from '@/components/StatusBadge';
import { ApiClientError, apiRequest } from '@/lib/api';

interface PortalOrder {
  id: string;
  po_number: string;
  supplier_name: string;
  warehouse_name: string;
  status: string;
  total_amount: string;
  expected_date: string;
  supplier_acknowledged_at: string | null;
  supplier_asn_ref: string | null;
}

export default function SupplierPortalPage() {
  const qc = useQueryClient();
  const [asnInputs, setAsnInputs] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');

  const ordersQuery = useQuery({
    queryKey: ['supplier-portal-orders'],
    queryFn: () => apiRequest<PortalOrder[]>('/suppliers/portal/orders'),
  });

  const ackMutation = useMutation({
    mutationFn: ({ poId, asnRef }: { poId: string; asnRef: string }) =>
      apiRequest(`/suppliers/portal/orders/${poId}/acknowledge`, {
        method: 'POST',
        body: JSON.stringify({ asnRef }),
      }),
    onSuccess: () => {
      setNotice('Order acknowledged and Advance Shipment Notice recorded.');
      qc.invalidateQueries({ queryKey: ['supplier-portal-orders'] });
    },
    onError: (err) => {
      setNotice(err instanceof ApiClientError ? err.message : 'Unable to acknowledge order.');
    },
  });

  return (
    <AppShell
      title="Supplier Fulfillment Portal"
      subtitle="Review assigned purchase orders, confirm delivery schedules, and submit shipment notices"
    >
      {notice && (
        <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          {notice}
        </div>
      )}

      <div className="space-y-4">
        {(ordersQuery.data || []).map((po) => (
          <div
            key={po.id}
            className="rounded-2xl border border-[#E2DFD7] bg-white p-5 shadow-xs flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="font-mono text-sm font-bold text-stone-950">{po.po_number}</span>
                <StatusBadge status={po.status} />
                {po.supplier_acknowledged_at && (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    ASN: {po.supplier_asn_ref}
                  </span>
                )}
              </div>
              <div className="text-sm text-stone-700">
                {po.supplier_name} → <span className="font-medium">{po.warehouse_name}</span>
              </div>
              <div className="text-xs text-stone-500">
                Value: <span className="font-mono font-semibold text-stone-900">${Number(po.total_amount).toLocaleString()}</span> •
                Target Delivery: <span className="font-mono">{String(po.expected_date).slice(0, 10)}</span>
              </div>
            </div>

            {['approved', 'sent'].includes(po.status) && !po.supplier_acknowledged_at && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  placeholder="ASN / Carrier Ref (e.g. ASN-88412)"
                  value={asnInputs[po.id] || ''}
                  onChange={(e) => setAsnInputs({ ...asnInputs, [po.id]: e.target.value })}
                  className="rounded-lg border border-[#D8D4CB] px-3 py-2 text-xs w-56"
                />
                <button
                  type="button"
                  onClick={() =>
                    ackMutation.mutate({
                      poId: po.id,
                      asnRef: asnInputs[po.id] || `ASN-${Math.floor(10000 + Math.random() * 90000)}`,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-stone-950 px-3.5 py-2 text-xs font-semibold text-white hover:bg-stone-800 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  Confirm &amp; Send ASN
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </AppShell>
  );
}
