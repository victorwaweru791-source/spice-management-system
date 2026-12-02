import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  UserPlus,
  LogIn,
  Lock,
  Mail,
  User,
  Phone,
  MapPin,
  Building2,
  KeyRound,
  Eye,
  EyeOff,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';

export function LoginPage({
  initialMode = 'login',
  onBack,
}: {
  initialMode?: 'login' | 'register';
  onBack?: () => void;
}) {
  const { login, register, savedAccounts, lastEmail, quickSignInSaved, removeSavedAccount } = useAuth();
  const [mode, setMode] = useState<'login' | 'register' | 'forgot'>(initialMode);

  // Login form
  const [email, setEmail] = useState(lastEmail || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [autoSave, setAutoSave] = useState(true);

  // Client registration form
  const [regForm, setRegForm] = useState({
    name: '',
    company_name: '',
    email: '',
    phone: '',
    address: '',
    password: '',
  });
  const [showRegPassword, setShowRegPassword] = useState(false);

  // Forgot -> Change Password flow
  const [forgotStep, setForgotStep] = useState<'email' | 'change'>('email');
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [issuedCodeHint, setIssuedCodeHint] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      await login(email, password, autoSave);
    } catch (err: any) {
      setError(err.message || 'Invalid email or password');
    } finally {
      setLoading(false);
    }
  }

  async function handleQuickSignIn(accEmail: string) {
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const ok = await quickSignInSaved(accEmail);
      if (!ok) {
        setEmail(accEmail);
        setPassword('');
        setSuccessMsg('Saved session expired. Enter your password once to sign back in.');
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      await register(regForm, autoSave);
    } catch (err: any) {
      setError(err.message || 'Could not create client account');
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestReset(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const res = await api<{ message: string; email: string; reset_code: string }>(
        '/auth/forgot-password',
        {
          method: 'POST',
          body: { email: forgotEmail },
        }
      );
      setIssuedCodeHint(res.reset_code);
      setResetCode(res.reset_code);
      setForgotStep('change');
    } catch (err: any) {
      setError(err.message || 'Unable to verify email');
    } finally {
      setLoading(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match');
      return;
    }
    setLoading(true);
    try {
      const res = await api<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: { email: forgotEmail, code: resetCode, new_password: newPassword },
      });
      setEmail(forgotEmail);
      setPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setResetCode('');
      setIssuedCodeHint('');
      setForgotStep('email');
      setMode('login');
      setSuccessMsg(res.message || 'Password updated successfully. You can now sign in.');
    } catch (err: any) {
      setError(err.message || 'Could not change password');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="min-h-screen bg-cover bg-center bg-fixed flex items-center justify-center p-4 relative"
      style={{ backgroundImage: "url('/images/spice-jars-bg.jpg')" }}
    >
      <div className="fixed inset-0 bg-stone-950/40 pointer-events-none z-0" />
      <div className="relative z-10 w-full max-w-4xl bg-transparent backdrop-blur-md rounded-2xl shadow-2xl border border-white/30 overflow-hidden grid grid-cols-1 md:grid-cols-2">
        {/* Left Brand Showcase */}
        <div className="bg-black/45 text-white p-8 flex flex-col justify-between border-r border-white/20">
          <div>
            <img
              src="/images/sun-organics-logo.jpg"
              alt="Sun Organics — Healthy Traditions, Wholesome Living"
              className="w-full rounded-xl border border-white/20 shadow-lg object-contain bg-black/80"
            />
            <h1 className="text-2xl font-bold mt-6 leading-tight text-amber-300 drop-shadow-sm">
              Healthy Traditions, Wholesome Living
            </h1>
            <p className="text-stone-100 mt-2 text-sm leading-relaxed drop-shadow-sm">
              Season your life with nature&apos;s purest gifts- where rich spices, fresh herbs, and wholesome living come together.
            </p>
          </div>

          <div className="space-y-3 mt-6">
            <div className="grid grid-cols-3 gap-2">
              <img
                src="/images/spices/black-pepper.jpg"
                alt="Black Pepper"
                className="w-full h-16 object-cover rounded-xl border border-white/30"
              />
              <img
                src="/images/spices/turmeric.jpg"
                alt="Turmeric"
                className="w-full h-16 object-cover rounded-xl border border-white/30"
              />
              <img
                src="/images/spices/green-cardamom.jpg"
                alt="Cardamom"
                className="w-full h-16 object-cover rounded-xl border border-white/30"
              />
            </div>
            <div className="text-[11px] text-stone-100 bg-black/35 border border-white/15 rounded-xl p-3">
              New customer? Switch to <strong className="text-emerald-300">Create Client Account</strong> to set up your own login, or call <strong>0113 440 576</strong>.
            </div>
          </div>
        </div>

        {/* Right Login / Registration / Forgot Password Panel */}
        <div className="p-8 space-y-5 bg-white/60 backdrop-blur-md">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700 hover:text-saffron-700 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sun Organics Home
            </button>
          )}

          {mode !== 'forgot' && (
            <div className="grid grid-cols-2 bg-black/10 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                  setSuccessMsg('');
                }}
                className={`py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                  mode === 'login' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                  setSuccessMsg('');
                }}
                className={`py-2 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                  mode === 'register' ? 'bg-white text-stone-900 shadow-2xs' : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Create Client Account
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              {error}
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {successMsg}
            </div>
          )}

          {mode === 'login' ? (
            <form onSubmit={handleLogin} method="post" action="/api/auth/login" className="space-y-4">
              <div>
                <h2 className="text-xl font-bold text-stone-900">Account Sign In</h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  Enter your Client, Admin, or Warehouse Manager login credentials.
                </p>
              </div>

              {savedAccounts.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-stone-600 uppercase tracking-wider">
                    Saved Logins (Click to Sign In)
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 max-h-32 overflow-y-auto">
                    {savedAccounts.map((acc) => (
                      <div
                        key={acc.email}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/90 border border-stone-200 hover:border-saffron-500 transition shadow-2xs"
                      >
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => handleQuickSignIn(acc.email)}
                          className="min-w-0 flex-1 text-left flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-stone-900 truncate">{acc.name}</div>
                            <div className="text-[11px] text-stone-500 truncate">{acc.email}</div>
                          </div>
                          <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {acc.role}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSavedAccount(acc.email)}
                          title="Remove saved login"
                          aria-label={`Remove saved login for ${acc.email}`}
                          className="p-1 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 transition"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="login-email" className="block text-xs font-medium text-stone-800 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                    autoComplete="username"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-300 bg-white/85 text-sm focus:outline-none focus:ring-2 focus:ring-saffron-500"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="login-password" className="block text-xs font-medium text-stone-800">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(email);
                      setForgotStep('email');
                      setError('');
                      setSuccessMsg('');
                      setMode('forgot');
                    }}
                    className="text-xs font-semibold text-saffron-700 hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    required
                    autoComplete="current-password"
                    className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-stone-300 bg-white/85 text-sm focus:outline-none focus:ring-2 focus:ring-saffron-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-800 transition"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoSave}
                  onChange={(e) => setAutoSave(e.target.checked)}
                  className="rounded border-stone-300 text-saffron-600 focus:ring-saffron-500"
                />
                Autosave my login on this browser
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-saffron-500 hover:bg-saffron-600 text-white font-semibold text-sm rounded-xl inline-flex items-center justify-center gap-2 shadow-sm transition"
              >
                {loading ? 'Signing in...' : 'Sign In'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : mode === 'register' ? (
            <form onSubmit={handleRegister} className="space-y-3">
              <div>
                <h2 className="text-xl font-bold text-stone-900">Client Registration</h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  Create your own private client login to browse spices and track your orders.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="relative">
                  <User className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    required
                    placeholder="Full Name"
                    value={regForm.name}
                    onChange={(e) => setRegForm({ ...regForm, name: e.target.value })}
                    className="w-full pl-8 pr-3 py-2 rounded-xl border border-stone-300 bg-white/85 text-xs focus:outline-none focus:ring-2 focus:ring-saffron-500"
                  />
                </div>
                <div className="relative">
                  <Building2 className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    placeholder="Business Name (optional)"
                    value={regForm.company_name}
                    onChange={(e) => setRegForm({ ...regForm, company_name: e.target.value })}
                    className="w-full pl-8 pr-3 py-2 rounded-xl border border-stone-300 bg-white/85 text-xs focus:outline-none focus:ring-2 focus:ring-saffron-500"
                  />
                </div>
              </div>

              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  required
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="Email Address"
                  value={regForm.email}
                  onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-stone-300 bg-white/85 text-xs focus:outline-none focus:ring-2 focus:ring-saffron-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    name="tel"
                    autoComplete="tel"
                    placeholder="Phone (+254...)"
                    value={regForm.phone}
                    onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                    className="w-full pl-8 pr-3 py-2 rounded-xl border border-stone-300 bg-white/85 text-xs focus:outline-none focus:ring-2 focus:ring-saffron-500"
                  />
                </div>
                <div className="relative">
                  <MapPin className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    name="street-address"
                    autoComplete="street-address"
                    placeholder="Delivery Address"
                    value={regForm.address}
                    onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                    className="w-full pl-8 pr-3 py-2 rounded-xl border border-stone-300 bg-white/85 text-xs focus:outline-none focus:ring-2 focus:ring-saffron-500"
                  />
                </div>
              </div>

              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  required
                  name="new-password"
                  type={showRegPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={6}
                  placeholder="Password (min 6 characters)"
                  value={regForm.password}
                  onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                  className="w-full pl-8 pr-9 py-2 rounded-xl border border-stone-300 bg-white/85 text-xs focus:outline-none focus:ring-2 focus:ring-saffron-500"
                />
                <button
                  type="button"
                  onClick={() => setShowRegPassword((prev) => !prev)}
                  aria-label={showRegPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-800 transition"
                >
                  {showRegPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>

              <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoSave}
                  onChange={(e) => setAutoSave(e.target.checked)}
                  className="rounded border-stone-300 text-saffron-600 focus:ring-saffron-500"
                />
                Autosave my login on this browser
              </label>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-saffron-500 hover:bg-saffron-600 text-white font-semibold text-sm rounded-xl inline-flex items-center justify-center gap-2 shadow-sm transition"
              >
                {loading ? 'Creating account...' : 'Create Client Account & Enter'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : forgotStep === 'email' ? (
            <form onSubmit={handleRequestReset} className="space-y-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-saffron-700 mb-1">
                  <KeyRound className="w-4 h-4" />
                  Forgot Password
                </div>
                <h2 className="text-xl font-bold text-stone-900">Verify Your Account</h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  Enter your registered email address to proceed to changing your password.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-800 mb-1">Registered Email</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-stone-300 bg-white/85 text-sm focus:outline-none focus:ring-2 focus:ring-saffron-500"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-saffron-500 hover:bg-saffron-600 text-white font-semibold text-sm rounded-xl inline-flex items-center justify-center gap-2 shadow-sm transition"
              >
                {loading ? 'Verifying...' : 'Proceed to Change Password'}
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setError('');
                  setMode('login');
                }}
                className="w-full py-2 text-xs font-semibold text-stone-600 hover:text-stone-900"
              >
                Back to Sign In
              </button>
            </form>
          ) : (
            <form onSubmit={handleChangePassword} className="space-y-3.5">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-saffron-700 mb-1">
                  <KeyRound className="w-4 h-4" />
                  Change Password
                </div>
                <h2 className="text-xl font-bold text-stone-900">Set a New Password</h2>
                <p className="text-xs text-stone-600 mt-0.5">
                  Account verified for <strong>{forgotEmail}</strong>.
                </p>
              </div>

              {issuedCodeHint && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                  Verification Code: <strong className="font-mono tracking-widest">{issuedCodeHint}</strong>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-stone-800 mb-1">Verification Code</label>
                <input
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="6-digit verification code"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white/85 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-saffron-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-800 mb-1">New Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-9 pr-10 py-2 rounded-xl border border-stone-300 bg-white/85 text-sm focus:outline-none focus:ring-2 focus:ring-saffron-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((prev) => !prev)}
                    aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-800 transition"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-800 mb-1">Confirm New Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    className="w-full pl-9 pr-10 py-2 rounded-xl border border-stone-300 bg-white/85 text-sm focus:outline-none focus:ring-2 focus:ring-saffron-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((prev) => !prev)}
                    aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-500 hover:text-stone-800 transition"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-saffron-500 hover:bg-saffron-600 text-white font-semibold text-sm rounded-xl inline-flex items-center justify-center gap-2 shadow-sm transition"
              >
                {loading ? 'Updating password...' : 'Change Password'}
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setError('');
                  setForgotStep('email');
                  setMode('login');
                }}
                className="w-full py-2 text-xs font-semibold text-stone-600 hover:text-stone-900"
              >
                Cancel &amp; Back to Sign In
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
