import React, { useEffect, useState } from 'react';
import { Users, Shield, Plus, Activity } from 'lucide-react';
import { api } from '../api/client';
import { Role, User } from '../types';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/Modal';

export function AdminPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'Admin';

  const [users, setUsers] = useState<User[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [showNewUser, setShowNewUser] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'Warehouse Manager' as Role });

  async function loadAll() {
    const logRes = await api<{ logs: any[] }>('/analytics/audit-logs');
    setLogs(logRes.logs);
    if (isAdmin) {
      const userRes = await api<{ users: User[] }>('/auth/users');
      setUsers(userRes.users);
    }
  }

  useEffect(() => {
    loadAll();
  }, [isAdmin]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg('');
    try {
      await api('/auth/users', { method: 'POST', body: form });
      setShowNewUser(false);
      setForm({ name: '', email: '', password: '', role: 'Warehouse Manager' });
      await loadAll();
    } catch (err: any) {
      setErrorMsg(err.message);
    }
  }

  async function toggleUserActive(u: User) {
    await api(`/auth/users/${u.id}`, {
      method: 'PATCH',
      body: { active: !u.active },
    });
    await loadAll();
  }

  return (
    <div className="space-y-6">
      {isAdmin && (
        <div className="bg-white border border-stone-200 rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-stone-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-saffron-600" />
                Role-Based Access Control (RBAC) Directory
              </h2>
              <p className="text-xs text-stone-500">
                Manage Admin, Warehouse Manager, Quality Assurance, and Sales accounts
              </p>
            </div>
            <button
              onClick={() => setShowNewUser(true)}
              className="px-3.5 py-2 rounded-xl bg-saffron-600 hover:bg-saffron-700 text-white text-xs font-medium inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add Staff Account
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-stone-200 text-stone-500 text-left">
                  <th className="py-2.5 px-2">Name</th>
                  <th className="py-2.5 px-2">Email</th>
                  <th className="py-2.5 px-2">Role</th>
                  <th className="py-2.5 px-2">Status</th>
                  <th className="py-2.5 px-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 px-2 font-semibold text-stone-900">{u.name}</td>
                    <td className="py-2.5 px-2 font-mono text-stone-600">{u.email}</td>
                    <td className="py-2.5 px-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-stone-100 text-stone-800 font-medium">
                        <Shield className="w-3 h-3 text-saffron-600" />
                        {u.role}
                      </span>
                    </td>
                    <td className="py-2.5 px-2">
                      {u.active ? (
                        <span className="text-emerald-700 font-medium">Active</span>
                      ) : (
                        <span className="text-red-600 font-medium">Disabled</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right">
                      {u.id !== user?.id && (
                        <button
                          onClick={() => toggleUserActive(u)}
                          className="px-2.5 py-1 rounded-lg border border-stone-300 hover:bg-stone-50 text-[11px]"
                        >
                          {u.active ? 'Disable' : 'Enable'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Immutable Audit Trail */}
      <div className="bg-white border border-stone-200 rounded-2xl p-5">
        <h3 className="text-sm font-semibold text-stone-900 flex items-center gap-2 mb-3">
          <Activity className="w-4 h-4 text-cardamom-600" />
          Immutable Compliance &amp; System Audit Trail
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-stone-200 text-stone-500 text-left">
                <th className="py-2 px-2">Timestamp</th>
                <th className="py-2 px-2">Actor</th>
                <th className="py-2 px-2">Action</th>
                <th className="py-2 px-2">Entity</th>
                <th className="py-2 px-2">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {logs.map((l) => (
                <tr key={l.id} className="hover:bg-stone-50/70">
                  <td className="py-2 px-2 font-mono text-[11px] text-stone-400 whitespace-nowrap">{l.created_at}</td>
                  <td className="py-2 px-2">
                    <span className="font-medium text-stone-900">{l.user_name}</span>{' '}
                    <span className="text-stone-400">({l.user_role})</span>
                  </td>
                  <td className="py-2 px-2 font-mono font-semibold text-saffron-700">{l.action}</td>
                  <td className="py-2 px-2 font-mono text-stone-600">
                    {l.entity_type} #{l.entity_id}
                  </td>
                  <td className="py-2 px-2 text-stone-700">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={showNewUser} onClose={() => setShowNewUser(false)} title="Create Staff Account" size="md">
        <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
          {errorMsg && <div className="p-2.5 rounded-lg bg-red-50 text-red-700">{errorMsg}</div>}
          <input required placeholder="Full Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 border border-stone-300 rounded-lg" />
          <input required type="email" placeholder="Work Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 border border-stone-300 rounded-lg" />
          <input required type="password" placeholder="Temporary Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="w-full px-3 py-2 border border-stone-300 rounded-lg" />
          <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })} className="w-full px-3 py-2 border border-stone-300 rounded-lg bg-white">
            <option value="Client">Client (Buyer)</option>
            <option value="Warehouse Manager">Warehouse Manager</option>
            <option value="Quality Assurance">Quality Assurance</option>
            <option value="Sales">Sales</option>
            <option value="Admin">Admin</option>
          </select>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setShowNewUser(false)} className="px-4 py-2 rounded-lg bg-stone-100">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-saffron-600 text-white font-medium">Create User</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
