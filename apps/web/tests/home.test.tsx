import { render, screen } from '@testing-library/react';
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import HomePage from '../src/app/page';
import LoginPage from '../src/app/login/page';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
}));

vi.mock('@/components/Providers', () => ({
  useAuth: () => ({
    user: null,
    ready: true,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
  }),
}));

describe('SupplySphere Frontend Pages', () => {
  it('renders Home Page with fixed navbar, domain sections, and zero tech-stack text', () => {
    const { container } = render(<HomePage />);
    expect(screen.getByText(/Precision control from raw material receipt to verified dispatch/i)).toBeInTheDocument();
    const header = container.querySelector('header');
    expect(header?.className).toContain('fixed');

    const text = container.textContent || '';
    expect(text).not.toMatch(/\b(Next\.js|React|TypeScript|Tailwind|Express|FastAPI|PostgreSQL|Redis|Docker)\b/i);
  });

  it('renders Sign In page cleanly without demo account buttons or exposed passwords', () => {
    const { container } = render(<LoginPage />);
    expect(screen.getByRole('button', { name: /Sign In to Workspace/i })).toBeInTheDocument();
    const text = container.textContent || '';
    expect(text).not.toMatch(/demo/i);
    expect(text).not.toMatch(/SupplyProc|ApexSupply|WareOps|PlanFlow|QualCheck|FinAudit/);
  });
});
