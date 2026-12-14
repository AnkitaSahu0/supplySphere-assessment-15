'use client';

import { ArrowLeft, Lock, Mail, User } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useState } from 'react';
import { useAuth } from '@/components/Providers';
import { ApiClientError, type UserRole } from '@/lib/api';

export default function RegisterPage() {
  const { register } = useAuth();
  const router = useRouter();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('procurement_officer');
  const [plantCode, setPlantCode] = useState('PLT-NORTH');
  const [department, setDepartment] = useState('operations');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await register({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        role,
        plantCode,
        department,
      });
      router.push(created.role === 'supplier' ? '/supplier-portal' : '/dashboard');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F5F3EE] flex flex-col justify-center px-4 py-12 sm:px-6">
      <div className="mx-auto w-full max-w-lg">
        <div className="mb-6 flex items-center justify-between">
          <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-stone-700 hover:text-stone-950">
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
          <span className="font-display text-sm font-bold text-stone-950">SupplySphere</span>
        </div>

        <div className="rounded-2xl border border-[#E2DFD7] bg-white p-6 sm:p-8 shadow-sm">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-stone-950">
            Create Operator Account
          </h1>
          <p className="mt-1 text-sm text-stone-600">
            Provision a scoped account for your manufacturing plant or external supplier team.
          </p>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-stone-700">Full Name</label>
              <div className="relative mt-1.5">
                <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded-xl border border-[#D8D4CB] py-2.5 pl-10 pr-3.5 text-sm focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-stone-700">Work Email</label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@company.io"
                  className="w-full rounded-xl border border-[#D8D4CB] py-2.5 pl-10 pr-3.5 text-sm focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-700">Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="mt-1.5 w-full rounded-xl border border-[#D8D4CB] bg-white px-3 py-2.5 text-sm focus:border-amber-600 focus:outline-none"
                >
                  <option value="procurement_officer">Procurement Officer</option>
                  <option value="supplier">Supplier Partner</option>
                  <option value="warehouse_operator">Warehouse Operator</option>
                  <option value="production_planner">Production Planner</option>
                  <option value="quality_inspector">Quality Inspector</option>
                  <option value="finance_officer">Finance Officer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-700">
                  Plant Scope
                </label>
                <select
                  value={plantCode}
                  onChange={(e) => setPlantCode(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#D8D4CB] bg-white px-3 py-2.5 text-sm focus:border-amber-600 focus:outline-none"
                >
                  <option value="PLT-NORTH">PLT-NORTH (Detroit)</option>
                  <option value="PLT-SOUTH">PLT-SOUTH (Austin)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-stone-700">Department</label>
              <input
                type="text"
                required
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-[#D8D4CB] px-3.5 py-2.5 text-sm focus:border-amber-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-stone-700">
                Password (min 8 characters)
              </label>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#D8D4CB] py-2.5 pl-10 pr-3.5 text-sm focus:border-amber-600 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-stone-950 py-3 text-sm font-bold text-white hover:bg-stone-800 disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'Creating Account...' : 'Create Account & Sign In'}
            </button>
          </form>

          <div className="mt-5 text-center text-sm text-stone-600">
            Already registered?{' '}
            <Link href="/login" className="font-semibold text-amber-700 hover:text-amber-800">
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
