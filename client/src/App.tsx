import { useEffect, useState } from 'react';
import { useAuth } from './context/AuthContext';
import { Layout, NavKey } from './components/Layout';
import { LoginPage } from './pages/LoginPage';
import { ShopPage, CartItem } from './pages/ShopPage';
import { InventoryPage } from './pages/InventoryPage';
import { BlendingPage } from './pages/BlendingPage';
import { ProcurementPage } from './pages/ProcurementPage';
import { QualityPage } from './pages/QualityPage';
import { SalesPage } from './pages/SalesPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { ChatModerationPage } from './pages/ChatModerationPage';
import { AdminPage } from './pages/AdminPage';
import { BarcodeLabelModal } from './components/BarcodeLabelModal';
import { TraceabilityModal } from './components/TraceabilityModal';
import { InvoiceModal } from './components/InvoiceModal';
import { BarcodeScannerModal } from './components/BarcodeScannerModal';
import { FloatingAssistantWidget } from './components/FloatingAssistantWidget';
import { CartDrawer } from './components/CartDrawer';
import { Batch, SalesOrder, Spice, SpicePack, UnitType } from './types';
import { api } from './api/client';

const CART_STORAGE_KEY = 'spicecraft_guest_cart';

export default function App() {
  const { user, loading } = useAuth();
  // 'shop' shows the storefront; 'login' or 'register' opens the sign-in screen when requested
  const [authScreen, setAuthScreen] = useState<'shop' | 'login' | 'register'>('shop');
  const [returnToCartAfterLogin, setReturnToCartAfterLogin] = useState(false);

  const [activePage, setActivePage] = useState<NavKey>('shop');
  const [searchQuery, setSearchQuery] = useState('');

  // Load saved cart from localStorage so guest items survive sign-in
  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);

  const [barcodeBatch, setBarcodeBatch] = useState<Batch | null>(null);
  const [traceBatchId, setTraceBatchId] = useState<number | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<SalesOrder | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [alertCount, setAlertCount] = useState(0);

  // Sync cart changes to localStorage
  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  }, [cart]);

  // When user signs in, return to shop (and reopen cart if they came from checkout)
  useEffect(() => {
    if (!user) return;
    setAuthScreen('shop');
    setActivePage('shop');
    if (returnToCartAfterLogin) {
      setCartOpen(true);
      setReturnToCartAfterLogin(false);
    }

    if (user.role === 'Admin') {
      api<any>('/inventory/alerts')
        .then((a) => {
          setAlertCount(
            (a.expiringBatches?.length || 0) +
              (a.lowStockSpices?.length || 0) +
              (a.qaAlerts?.length || 0)
          );
        })
        .catch(() => {});
    } else {
      setAlertCount(0);
    }
  }, [user]);

  function addToCart(spice: Spice, quantity: number, unit: UnitType, pack?: SpicePack) {
    setCart((prev) => {
      const idx = prev.findIndex(
        (i) => i.spice.id === spice.id && (pack ? i.pack?.id === pack.id : !i.pack && i.unit === unit)
      );
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + quantity };
        return next;
      }
      return [...prev, { spice, pack, quantity, unit }];
    });
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F5F5F5] text-stone-500 text-sm">
        Loading SpiceCraft Kenya...
      </div>
    );
  }

  // Only show LoginPage if a guest explicitly clicked Sign In / Register or Checkout
  if (!user && (authScreen === 'login' || authScreen === 'register')) {
    return (
      <LoginPage
        key={authScreen}
        initialMode={authScreen}
        onBack={() => {
          setReturnToCartAfterLogin(false);
          setAuthScreen('shop');
        }}
      />
    );
  }

  const isAdmin = user?.role === 'Admin';
  const protectedPages: NavKey[] = ['inventory', 'blending', 'procurement', 'quality', 'sales', 'analytics', 'chats', 'admin'];
  const adminOnlyPages: NavKey[] = ['inventory', 'procurement', 'quality', 'analytics', 'chats', 'admin'];

  // Guests can only view 'shop'; non-admin users can't view admin pages
  let effectivePage: NavKey = activePage;
  if (!user && protectedPages.includes(activePage)) {
    effectivePage = 'shop';
  } else if (!isAdmin && adminOnlyPages.includes(activePage)) {
    effectivePage = 'shop';
  }

  return (
    <>
      <Layout
        activePage={effectivePage}
        onNavigate={(page) => {
          if (!user && page !== 'shop') {
            setAuthScreen('login');
            return;
          }
          setActivePage(page);
        }}
        onOpenScanner={() => setScannerOpen(true)}
        onOpenCart={() => setCartOpen(true)}
        onOpenLogin={() => setAuthScreen('login')}
        cartCount={cart.length}
        alertCount={alertCount}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
      >
        {effectivePage === 'shop' && (
          <ShopPage
            searchQuery={searchQuery}
            onAddToCart={addToCart}
            onViewBatches={(spiceName) => {
              setSearchQuery(spiceName);
              setActivePage('inventory');
            }}
          />
        )}
        {effectivePage === 'inventory' && isAdmin && (
          <InventoryPage
            initialSearch={searchQuery}
            onOpenBarcodeLabel={setBarcodeBatch}
            onOpenTraceability={setTraceBatchId}
          />
        )}
        {effectivePage === 'blending' && user && (
          <BlendingPage onOpenTraceability={setTraceBatchId} />
        )}
        {effectivePage === 'procurement' && isAdmin && <ProcurementPage />}
        {effectivePage === 'quality' && isAdmin && <QualityPage />}
        {effectivePage === 'sales' && user && <SalesPage onOpenInvoice={setInvoiceOrder} />}
        {effectivePage === 'analytics' && isAdmin && <AnalyticsPage />}
        {effectivePage === 'chats' && isAdmin && <ChatModerationPage />}
        {effectivePage === 'admin' && isAdmin && <AdminPage />}
      </Layout>

      <FloatingAssistantWidget
        onSelectSpiceInShop={(spiceName) => {
          setSearchQuery(spiceName);
          setActivePage('shop');
        }}
        onAddToCart={addToCart}
        onOpenCart={() => setCartOpen(true)}
      />

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        onUpdateQty={(idx, qty) =>
          setCart((prev) => prev.map((it, i) => (i === idx ? { ...it, quantity: qty } : it)))
        }
        onRemove={(idx) => setCart((prev) => prev.filter((_, i) => i !== idx))}
        onClear={() => setCart([])}
        onOrderCreated={() => setActivePage('sales')}
        onRequireLogin={() => {
          setCartOpen(false);
          setReturnToCartAfterLogin(true);
          setAuthScreen('login');
        }}
      />

      <BarcodeLabelModal batch={barcodeBatch} onClose={() => setBarcodeBatch(null)} />
      <TraceabilityModal batchId={traceBatchId} onClose={() => setTraceBatchId(null)} />
      <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />
      <BarcodeScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onOpenTraceability={(id) => setTraceBatchId(id)}
      />
    </>
  );
}
