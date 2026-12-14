'use client';

import { ArrowLeft, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useEffect, useState } from 'react';
import { useAuth } from '@/components/Providers';
import { ApiClientError } from '@/lib/api';

export default function LoginPage() {
  const { user, ready, login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (ready && user) {
      router.replace(user.role === 'supplier' ? '/supplier-portal' : '/dashboard');
    }
  }, [ready, user, router]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Please enter your work email and password.');
      return;
    }
    setSubmitting(true);
    try {
      const loggedIn = await login(email.trim(), password);
      router.push(loggedIn.role === 'supplier' ? '/supplier-portal' : '/dashboard');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('Unable to sign in. Please verify your credentials and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#F5F3EE]">
      {/* Left Architectural Brand Panel */}
      <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-[#0E1116] p-10 text-white industrial-grid">
        <div>
          <Link href="/" className="inline-flex items-center gap-2.5 text-stone-300 hover:text-white text-sm font-medium">
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
        </div>

        <div className="space-y-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500 font-display text-base font-extrabold text-stone-950">
            SS
          </div>
          <h1 className="font-display text-3xl font-extrabold tracking-tight leading-tight">
            SupplySphere Operations Console
          </h1>
          <p className="text-sm leading-relaxed text-stone-300 max-w-md">
            Sign in with your assigned plant, supplier, quality, or finance credentials. Every action is scoped to
            your authorized warehouse, plant, and approval threshold.
          </p>
          <div className="rounded-xl border border-white/10 bg-white/5 p-4 space-y-2 text-xs text-stone-300">
            <div className="flex items-center gap-2 font-semibold text-amber-400">
              <ShieldCheck className="h-4 w-4" />
              Role-Enforced Security
            </div>
            <p className="text-stone-400 leading-relaxed">
              Session access is verified server-side for purchase approvals, stock adjustments, work-order
              reservations, quality hold releases, and dispatch execution.
            </p>
          </div>
        </div>

        <div className="text-xs text-stone-500">SupplySphere • Manufacturing &amp; Supply Chain Platform</div>
      </div>

      {/* Right Sign-In Form */}
      <div className="lg:col-span-7 flex flex-col justify-center px-4 py-12 sm:px-8 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 flex items-center justify-between lg:hidden">
            <Link href="/" className="inline-flex items-center gap-2 text-sm font-medium text-stone-700">
              <ArrowLeft className="h-4 w-4" />
              Home
            </Link>
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded bg-amber-500 font-display text-xs font-extrabold text-stone-950">
                SS
              </div>
              <span className="font-display text-sm font-bold text-stone-950">SupplySphere</span>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2DFD7] bg-white p-6 sm:p-8 shadow-sm">
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-stone-950">Sign in</h2>
            <p className="mt-1.5 text-sm text-stone-600">
              Enter your organizational email and password to access your operational workspace.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div>
                <label htmlFor="email" className="block text-xs font-semibold uppercase tracking-wider text-stone-700">
                  Work Email
                </label>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.io"
                    className="w-full rounded-xl border border-[#D8D4CB] bg-white py-2.5 pl-10 pr-3.5 text-sm text-stone-950 placeholder:text-stone-400 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold uppercase tracking-wider text-stone-700"
                >
                  Password
                </label>
                <div className="relative mt-1.5">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-[#D8D4CB] bg-white py-2.5 pl-10 pr-10 text-sm text-stone-950 placeholder:text-stone-400 focus:border-amber-600 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-stone-950 py-3 text-sm font-bold text-white shadow-sm hover:bg-stone-800 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {submitting ? 'Verifying Credentials...' : 'Sign In to Workspace'}
              </button>
            </form>

            <div className="mt-6 border-t border-[#E2DFD7] pt-5 text-center text-sm text-stone-600">
              Need an operator account?{' '}
              <Link href="/register" className="font-semibold text-amber-700 hover:text-amber-800">
                Register here
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
