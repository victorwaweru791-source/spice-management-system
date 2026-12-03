import React from 'react';
import {
  Store,
  Boxes,
  Flame,
  Ship,
  ShieldCheck,
  ShoppingBag,
  BarChart3,
  Users,
  ScanLine,
  LogOut,
  LogIn,
  ShoppingCart,
  Search,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Role } from '../types';

export type NavKey =
  | 'shop'
  | 'inventory'
  | 'blending'
  | 'procurement'
  | 'quality'
  | 'sales'
  | 'analytics'
  | 'chats'
  | 'admin';

interface NavItem {
  key: NavKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: Role[];
  public?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'shop', label: 'Shop Spices', icon: Store, roles: ['Admin', 'Warehouse Manager', 'Quality Assurance', 'Sales', 'Client'], public: true },
  { key: 'inventory', label: 'Batches & Stock', icon: Boxes, roles: ['Admin'] },
  { key: 'blending', label: 'Blend Kitchen', icon: Flame, roles: ['Admin', 'Warehouse Manager'] },
  { key: 'procurement', label: 'Suppliers & POs', icon: Ship, roles: ['Admin'] },
  { key: 'quality', label: 'QA & HACCP', icon: ShieldCheck, roles: ['Admin'] },
  { key: 'sales', label: 'Orders & Invoices', icon: ShoppingBag, roles: ['Admin', 'Sales', 'Warehouse Manager', 'Client'] },
  { key: 'analytics', label: 'KSh Reports', icon: BarChart3, roles: ['Admin'] },
  { key: 'chats', label: 'Customer Chats', icon: MessageSquare, roles: ['Admin'] },
  { key: 'admin', label: 'Users & Audit', icon: Users, roles: ['Admin'] },
];

export function Layout({
  activePage,
  onNavigate,
  onOpenScanner,
  onOpenCart,
  onOpenLogin,
  cartCount,
  alertCount,
  searchQuery,
  onSearchChange,
  children,
}: {
  activePage: NavKey;
  onNavigate: (page: NavKey) => void;
  onOpenScanner: () => void;
  onOpenCart: () => void;
  onOpenLogin?: () => void;
  cartCount: number;
  alertCount: number;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  children: React.ReactNode;
}) {
  const { user, logout } = useAuth();
  const visibleNav = NAV_ITEMS.filter((item) =>
    user ? item.roles.includes(user.role) : Boolean(item.public)
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F5F5] text-stone-900">
      {/* Clean White Header */}
      <header className="sticky top-0 z-30 bg-white border-b border-stone-200 shadow-2xs no-print">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Logo */}
          <button
            onClick={() => onNavigate('shop')}
            className="flex items-center gap-3 text-left"
          >
            <img
              src="/images/sun-organics-logo.jpg"
              alt="Sun Organics Logo"
              className="h-11 w-auto rounded-lg object-contain bg-black border border-stone-200 shadow-2xs"
            />
            <div className="hidden sm:block">
              <div className="text-base font-extrabold tracking-tight text-stone-900 leading-none">
                Sun <span className="text-saffron-500">Organics</span>
              </div>
              <div className="text-[10px] font-semibold text-stone-500 mt-0.5">
                Herbs, Spices, Cereals &amp; Packaging · 0113 440 576
              </div>
            </div>
          </button>

          {/* Jumia-style Search Bar */}
          <div className="flex-1 min-w-[220px] max-w-xl flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  if (activePage !== 'shop' && activePage !== 'inventory') {
                    onNavigate('shop');
                  }
                }}
                placeholder="Search spices, blends, SKUs, or origins..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-stone-300 rounded-xl bg-stone-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-saffron-500"
              />
            </div>
          </div>

          {/* Right Actions: Scan (Admin), Cart, Sign In / User */}
          <div className="flex items-center gap-2">
            {user?.role === 'Admin' && (
              <button
                onClick={onOpenScanner}
                className="px-3 py-2 rounded-xl border border-stone-200 hover:border-saffron-500 bg-white text-xs font-semibold text-stone-700 inline-flex items-center gap-1.5 transition"
              >
                <ScanLine className="w-4 h-4 text-saffron-500" />
                <span className="hidden md:inline">Scan</span>
              </button>
            )}

            <button
              onClick={onOpenCart}
              className="relative px-3.5 py-2 rounded-xl bg-saffron-500 hover:bg-saffron-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-2xs transition"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Cart</span>
              {cartCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.5 text-[10px] rounded-full bg-stone-900 text-white">
                  {cartCount}
                </span>
              )}
            </button>

            <div className="flex items-center gap-1.5 sm:gap-2 pl-2 border-l border-stone-200">
              {!user ? (
                <button
                  onClick={onOpenLogin}
                  className="px-3.5 py-2 rounded-xl border border-stone-300 hover:border-saffron-500 bg-white text-xs font-bold text-stone-800 inline-flex items-center gap-1.5 transition"
                >
                  <LogIn className="w-3.5 h-3.5 text-saffron-500" />
                  <span>Sign In</span>
                </button>
              ) : (
                <>
                  <div className="hidden sm:block text-right leading-tight">
                    <div className="text-xs font-semibold text-stone-900">{user.name}</div>
                    <div className="text-[10px] font-medium text-saffron-600">{user.role}</div>
                  </div>
                  <button
                    onClick={logout}
                    className="p-2 rounded-lg text-stone-600 hover:text-stone-900 hover:bg-stone-100"
                    title="Sign Out"
                    aria-label="Sign Out"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Clean Horizontal Navigation Tabs */}
        <div className="bg-stone-900 text-stone-300">
          <div className="max-w-[1400px] mx-auto px-4 sm:px-6 flex items-center gap-1 overflow-x-auto py-1.5">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              const active = activePage === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => onNavigate(item.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition ${
                    active
                      ? 'bg-saffron-500 text-white'
                      : 'text-stone-300 hover:text-white hover:bg-stone-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.key === 'sales' && user?.role === 'Client' ? 'My Orders & Invoices' : item.label}
                  {item.key === 'inventory' && alertCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-amber-400 text-stone-950 font-bold">
                      {alertCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1400px] w-full mx-auto p-4 sm:p-6">{children}</main>
    </div>
  );
}
