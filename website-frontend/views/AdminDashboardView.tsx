import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  CheckCircle,
  Clock,
  Database,
  Edit,
  FileKey,
  Fingerprint,
  Globe,
  Key,
  Lock,
  Power,
  RefreshCcw,
  RefreshCw,
  Save,
  Search,
  Server,
  Shield,
  ShieldAlert,
  UserCog,
  Users,
  XCircle,
} from 'lucide-react';
import { ViewState } from '../App';
import { AuditEvent, RecoverySnapshot, RecoveryStatus, SecuritySettings, SystemUser } from '../types';
import { portalApi } from '../services/portalApi';

const DEFAULT_SECURITY_SETTINGS: SecuritySettings = {
  minPasswordLength: 12,
  passwordExpirationDays: 90,
  nafathMandatory: true,
  sessionTimeout: 15,
  maxLoginAttempts: 5,
  lockoutDuration: 30,
  requireSpecialChars: true,
  ipWhitelist: '10.20.1.0/24\n192.168.100.0/24',
};

interface AdminDashboardViewProps {
  currentView: ViewState;
}

function scheduleClear(callback: () => void, delayMs: number) {
  window.setTimeout(callback, delayMs);
}

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({ currentView }) => {
  const [users, setUsers] = useState<SystemUser[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [usersLoading, setUsersLoading] = useState(false);
  const [accountMessage, setAccountMessage] = useState('');
  const [accountError, setAccountError] = useState('');
  const [editingUser, setEditingUser] = useState<SystemUser | null>(null);
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [isNewUser, setIsNewUser] = useState(false);
  const [isSavingUser, setIsSavingUser] = useState(false);

  const [securityForm, setSecurityForm] = useState<SecuritySettings>(DEFAULT_SECURITY_SETTINGS);
  const [securityLoading, setSecurityLoading] = useState(false);
  const [isSavingSecurity, setIsSavingSecurity] = useState(false);
  const [securityMessage, setSecurityMessage] = useState('');
  const [securityError, setSecurityError] = useState('');
  const [securityAuditEvents, setSecurityAuditEvents] = useState<AuditEvent[]>([]);

  const [replication, setReplication] = useState<RecoveryStatus | null>(null);
  const [snapshots, setSnapshots] = useState<RecoverySnapshot[]>([]);
  const [recoveryLoading, setRecoveryLoading] = useState(false);
  const [recoveryMessage, setRecoveryMessage] = useState('');
  const [recoveryError, setRecoveryError] = useState('');
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [restoreModalOpen, setRestoreModalOpen] = useState(false);
  const [selectedSnapshot, setSelectedSnapshot] = useState<RecoverySnapshot | null>(null);
  const [recoveryAuditEvents, setRecoveryAuditEvents] = useState<AuditEvent[]>([]);

  const filteredUsers = useMemo(() => {
    const query = userSearch.trim().toLowerCase();
    if (!query) return users;

    return users.filter((user) => {
      return (
        user.name.toLowerCase().includes(query) ||
        user.email.toLowerCase().includes(query) ||
        user.id.toLowerCase().includes(query)
      );
    });
  }, [userSearch, users]);

  useEffect(() => {
    if (currentView === ViewState.ADMIN_ACCOUNTS) {
      void loadUsers();
    }
    if (currentView === ViewState.ADMIN_SECURITY) {
      void loadSecurity();
    }
    if (currentView === ViewState.ADMIN_RECOVERY) {
      void loadRecovery();
    }
  }, [currentView]);

  const loadUsers = async () => {
    try {
      setUsersLoading(true);
      const response = await portalApi.getAdminUsers();
      setUsers(response.users);
      setAccountError('');
    } catch (err: any) {
      setAccountError(err?.message || 'Could not load account records.');
    } finally {
      setUsersLoading(false);
    }
  };

  const loadSecurity = async () => {
    try {
      setSecurityLoading(true);
      const response = await portalApi.getSecuritySettings();
      setSecurityForm(response.settings);
      setSecurityAuditEvents(response.auditEvents);
      setSecurityError('');
    } catch (err: any) {
      setSecurityError(err?.message || 'Could not load security settings.');
    } finally {
      setSecurityLoading(false);
    }
  };

  const loadRecovery = async () => {
    try {
      setRecoveryLoading(true);
      const response = await portalApi.getRecoveryData();
      setReplication(response.replication);
      setSnapshots(response.snapshots);
      setRecoveryAuditEvents(response.auditEvents);
      setRecoveryError('');
    } catch (err: any) {
      setRecoveryError(err?.message || 'Could not load recovery controls.');
    } finally {
      setRecoveryLoading(false);
    }
  };

  const openEditUser = (user: SystemUser) => {
    setEditingUser({ ...user });
    setIsNewUser(false);
    setIsUserModalOpen(true);
    setAccountError('');
  };

  const openNewUser = () => {
    setEditingUser({
      id: `USR-${Math.floor(Math.random() * 1000)}`,
      name: '',
      role: 'MoHU Staff',
      email: '',
      status: 'Active',
      lastLogin: 'Never',
      authType: 'NAFATH',
      badgeId: '',
      department: '',
      phone: '',
      location: '',
    });
    setIsNewUser(true);
    setIsUserModalOpen(true);
    setAccountError('');
  };

  const handleRoleChange = (roleValue: string) => {
    if (!editingUser) return;

    const authType = roleValue === 'MoHU Staff' ? 'NAFATH' : 'LOCAL';
    setEditingUser({
      ...editingUser,
      role: roleValue as SystemUser['role'],
      authType,
    });
  };

  const handleUserSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    try {
      setIsSavingUser(true);
      const response = isNewUser
        ? await portalApi.createAdminUser(editingUser)
        : await portalApi.updateAdminUser(editingUser.id, editingUser);

      await loadUsers();
      setIsUserModalOpen(false);
      setEditingUser(null);
      setAccountMessage(
        isNewUser && response.tempPassword
          ? `Profile created. Temporary password: ${response.tempPassword}`
          : 'Profile saved successfully.'
      );
      scheduleClear(() => setAccountMessage(''), 4000);
    } catch (err: any) {
      setAccountError(err?.message || 'Could not save the user profile.');
    } finally {
      setIsSavingUser(false);
    }
  };

  const handleCredentialReset = async () => {
    if (!editingUser || isNewUser || editingUser.authType !== 'LOCAL') return;

    try {
      const response = await portalApi.resetLocalCredentials(editingUser.id);
      setAccountMessage(`${response.message} Temporary password: ${response.tempPassword}`);
      setAccountError('');
      scheduleClear(() => setAccountMessage(''), 5000);
    } catch (err: any) {
      setAccountError(err?.message || 'Could not reset local credentials.');
    }
  };

  const handleSaveSecurity = async () => {
    try {
      setIsSavingSecurity(true);
      await portalApi.saveSecuritySettings(securityForm);
      setSecurityMessage('Global security policies updated successfully.');
      setSecurityError('');
      scheduleClear(() => setSecurityMessage(''), 3000);
    } catch (err: any) {
      setSecurityError(err?.message || 'Could not save security settings.');
    } finally {
      setIsSavingSecurity(false);
    }
  };

  const initiateRestore = (snapshot: RecoverySnapshot) => {
    setSelectedSnapshot(snapshot);
    setRestoreModalOpen(true);
    setRecoveryError('');
  };

  const handleCreateSnapshot = async () => {
    try {
      setRecoveryBusy(true);
      const response = await portalApi.createRecoverySnapshot();
      setRecoveryMessage(`${response.message} (${response.snapshotId})`);
      setRecoveryError('');
      await loadRecovery();
      scheduleClear(() => setRecoveryMessage(''), 4000);
    } catch (err: any) {
      setRecoveryError(err?.message || 'Could not create a recovery snapshot.');
    } finally {
      setRecoveryBusy(false);
    }
  };

  const handleSyncOperationalData = async () => {
    try {
      setRecoveryBusy(true);
      const response = await portalApi.syncOperationalData();
      if (response.syncStatus) {
        setReplication(response.syncStatus);
      }
      setRecoveryMessage(response.message);
      setRecoveryError('');
      await loadRecovery();
      scheduleClear(() => setRecoveryMessage(''), 4000);
    } catch (err: any) {
      setRecoveryError(err?.message || 'Could not refresh the operational mirror.');
    } finally {
      setRecoveryBusy(false);
    }
  };

  const confirmRestore = async () => {
    if (!selectedSnapshot) return;

    try {
      setRecoveryBusy(true);
      const response = await portalApi.restoreRecoverySnapshot(selectedSnapshot.id);
      setRecoveryMessage(response.message);
      setRestoreModalOpen(false);
      setSelectedSnapshot(null);
      setRecoveryError('');
      await loadRecovery();
      scheduleClear(() => setRecoveryMessage(''), 4000);
    } catch (err: any) {
      setRecoveryError(err?.message || 'Could not restore from the selected snapshot.');
    } finally {
      setRecoveryBusy(false);
    }
  };

  if (currentView === ViewState.ADMIN_ACCOUNTS) {
    return (
      <div className="h-full flex flex-col gap-6">
        <div className="flex justify-between items-end">
          <div>
            <h2 className="text-2xl font-bold text-charcoal font-serif">Account Management</h2>
            <p className="text-sm text-gray-500 mt-1">Manage operational profiles, roles, and credential resets.</p>
          </div>
          <button
            onClick={openNewUser}
            className="flex items-center gap-2 px-6 py-3 bg-dark-green text-white rounded-lg text-sm font-bold hover:bg-green-900 shadow-lg transition-all"
          >
            <Users size={18} />
            Create Profile
          </button>
        </div>

        {accountMessage && (
          <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {accountMessage}
          </div>
        )}
        {accountError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {accountError}
          </div>
        )}

        <div className="flex-1 bg-white rounded-xl shadow-sm border border-gray-100 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-gray-100 bg-gray-50 flex gap-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
              <input
                type="text"
                placeholder="Search by Name, ID or Email..."
                className="w-full pl-10 pr-4 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gold/20"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="flex-1 overflow-auto">
            <table className="w-full text-left">
              <thead className="bg-white border-b border-gray-100 sticky top-0 z-10">
                <tr>
                  <th className="p-4 text-xs font-bold text-gray-500 uppercase">User Identity</th>
                  <th className="p-4 text-xs font-bold text-gray-500 uppercase">System Role</th>
                  <th className="p-4 text-xs font-bold text-gray-500 uppercase">Authentication</th>
                  <th className="p-4 text-xs font-bold text-gray-500 uppercase">Status</th>
                  <th className="p-4 text-xs font-bold text-gray-500 uppercase text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {usersLoading && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-sm text-gray-500">
                      Loading account records...
                    </td>
                  </tr>
                )}
                {!usersLoading && filteredUsers.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-sm text-gray-500">
                      No users matched your filter.
                    </td>
                  </tr>
                )}
                {!usersLoading &&
                  filteredUsers.map((user) => (
                    <tr key={user.id} className="hover:bg-cream/30 group transition-colors">
                      <td className="p-4">
                        <p className="text-sm font-bold text-charcoal">{user.name}</p>
                        <p className="text-xs text-gray-400 font-mono">{user.email}</p>
                      </td>
                      <td className="p-4">
                        <span
                          className={`text-xs font-bold px-3 py-1 rounded-full border ${
                            user.role === 'Admin'
                              ? 'bg-purple-50 text-purple-700 border-purple-100'
                              : user.role === 'Volunteer'
                                ? 'bg-blue-50 text-blue-700 border-blue-100'
                                : 'bg-gold/10 text-gold-hover border-gold/20'
                          }`}
                        >
                          {user.role}
                        </span>
                      </td>
                      <td className="p-4">
                        <span
                          className={`flex items-center gap-1 text-xs font-bold px-2 py-1 rounded border w-fit ${
                            user.authType === 'NAFATH'
                              ? 'text-dark-green bg-green-50 border-green-100'
                              : 'text-gray-600 bg-gray-100 border-gray-200'
                          }`}
                        >
                          {user.authType === 'NAFATH' ? <Fingerprint size={12} /> : <Key size={12} />}
                          {user.authType === 'NAFATH' ? 'National Identity' : 'Local App PIN'}
                        </span>
                      </td>
                      <td className="p-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            user.status === 'Active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${user.status === 'Active' ? 'bg-green-600' : 'bg-gray-500'}`}
                          ></span>
                          {user.status}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <button
                          onClick={() => openEditUser(user)}
                          className="text-gray-400 hover:text-gold p-2 rounded hover:bg-gold/5 transition-colors"
                        >
                          <Edit size={18} />
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>

        {isUserModalOpen && editingUser && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-2xl rounded-xl shadow-2xl flex flex-col max-h-[90%] animate-in fade-in zoom-in duration-200">
              <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50 rounded-t-xl">
                <h3 className="text-lg font-bold text-charcoal flex items-center gap-2">
                  <UserCog size={20} className="text-gold" />
                  {isNewUser ? 'Create New Profile' : 'Modify User Profile'}
                </h3>
                <button
                  onClick={() => setIsUserModalOpen(false)}
                  className="text-gray-400 hover:text-red-500"
                >
                  <XCircle size={24} />
                </button>
              </div>

              <form id="admin-user-form" onSubmit={handleUserSave} className="flex-1 overflow-y-auto p-6 space-y-6">
                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider border-b border-gray-100 pb-2">
                    Personal Information
                  </h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Full Name</label>
                      <input
                        type="text"
                        required
                        className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg"
                        value={editingUser.name}
                        onChange={(e) => setEditingUser({ ...editingUser, name: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Email Address</label>
                      <input
                        type="email"
                        required
                        className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg"
                        value={editingUser.email}
                        onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Phone Number</label>
                      <input
                        type="text"
                        className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg"
                        value={editingUser.phone || ''}
                        onChange={(e) => setEditingUser({ ...editingUser, phone: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Badge ID / Employee #</label>
                      <input
                        type="text"
                        className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg font-mono"
                        value={editingUser.badgeId || ''}
                        onChange={(e) => setEditingUser({ ...editingUser, badgeId: e.target.value })}
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <h4 className="text-xs font-bold text-gray-400 uppercase tracking-wider border-b border-gray-100 pb-2">
                    Deployment & Role
                  </h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Department</label>
                      <input
                        type="text"
                        className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg"
                        value={editingUser.department || ''}
                        onChange={(e) => setEditingUser({ ...editingUser, department: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Assigned Zone / Location</label>
                      <input
                        type="text"
                        className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg"
                        value={editingUser.location || ''}
                        onChange={(e) => setEditingUser({ ...editingUser, location: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase mb-1">System Role</label>
                      <select
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
                        value={editingUser.role}
                        onChange={(e) => handleRoleChange(e.target.value)}
                      >
                        <option value="Admin">Administrator (Internal)</option>
                        <option value="MoHU Staff">MoHU Authority (Nafath)</option>
                        <option value="Volunteer">Volunteer (Internal)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Account Status</label>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingUser({
                            ...editingUser,
                            status: editingUser.status === 'Active' ? 'Inactive' : 'Active',
                          })
                        }
                        className={`w-full px-3 py-2 rounded-lg border flex items-center justify-center gap-2 font-bold text-sm ${
                          editingUser.status === 'Active'
                            ? 'bg-green-50 border-green-200 text-green-700'
                            : 'bg-red-50 border-red-200 text-red-700'
                        }`}
                      >
                        <Power size={14} />
                        {editingUser.status === 'Active' ? 'Active' : 'Deactivated'}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <div className="p-4 bg-gray-50 rounded-lg border border-gray-100">
                    <label className="block text-xs font-bold text-gold uppercase mb-3 flex items-center gap-2">
                      <Shield size={14} /> Authentication Method
                    </label>
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        {editingUser.authType === 'NAFATH' ? (
                          <Fingerprint size={24} className="text-dark-green" />
                        ) : (
                          <Key size={24} className="text-charcoal" />
                        )}
                        <div>
                          <p className="text-sm font-bold text-charcoal">
                            {editingUser.authType === 'NAFATH'
                              ? 'National Identity (Nafath)'
                              : 'Local System Credentials'}
                          </p>
                          <p className="text-xs text-gray-500">
                            {editingUser.authType === 'NAFATH'
                              ? 'Authentication is delegated to the national identity gateway.'
                              : 'Internal authentication is managed by the Mulabbi admin system.'}
                          </p>
                        </div>
                      </div>
                    </div>

                    {editingUser.authType === 'LOCAL' ? (
                      <div className="flex items-center justify-end border-t border-gray-200 pt-3">
                        <button
                          type="button"
                          onClick={() => void handleCredentialReset()}
                          disabled={isNewUser}
                          className="px-4 py-2 bg-white border border-gray-300 rounded text-sm font-bold text-charcoal hover:bg-gold hover:text-white hover:border-gold transition-colors shadow-sm flex items-center gap-2 disabled:opacity-60 disabled:hover:bg-white disabled:hover:text-charcoal disabled:hover:border-gray-300"
                        >
                          <RefreshCw size={14} />
                          Reset Local Credentials
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-end border-t border-gray-200 pt-3 opacity-60 cursor-not-allowed">
                        <button
                          type="button"
                          disabled
                          className="px-4 py-2 bg-gray-100 border border-gray-200 rounded text-sm font-bold text-gray-400 flex items-center gap-2"
                        >
                          <Lock size={14} />
                          Reset Disabled (External Auth)
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </form>

              <div className="p-4 bg-gray-50 rounded-b-xl border-t border-gray-100 flex justify-end gap-3">
                <button
                  onClick={() => setIsUserModalOpen(false)}
                  className="px-6 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 font-bold hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="admin-user-form"
                  disabled={isSavingUser}
                  className="px-6 py-2 rounded-lg bg-dark-green text-white font-bold hover:bg-green-900 shadow disabled:opacity-60"
                >
                  {isSavingUser ? 'Saving...' : 'Save Profile'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (currentView === ViewState.ADMIN_SECURITY) {
    return (
      <div className="max-w-5xl mx-auto h-full flex flex-col gap-6">
        <div className="flex justify-between items-end">
          <div>
            <h2 className="text-2xl font-bold text-charcoal font-serif">Security Authentication Management</h2>
            <p className="text-sm text-gray-500 mt-1">Persist global password, access, and Nafath security policies.</p>
            {securityForm.lastUpdatedAt && (
              <p className="text-xs text-gray-400 mt-2">Last policy update: {new Date(securityForm.lastUpdatedAt).toLocaleString()}</p>
            )}
          </div>
          <button
            onClick={() => void handleSaveSecurity()}
            disabled={isSavingSecurity || securityLoading}
            className="flex items-center gap-2 px-6 py-3 bg-gold text-white font-bold rounded-lg shadow-lg hover:bg-gold-hover transition-all disabled:opacity-50"
          >
            {isSavingSecurity ? <Activity className="animate-spin" size={18} /> : <Save size={18} />}
            {isSavingSecurity ? 'Updating Policy...' : 'Save Configuration'}
          </button>
        </div>

        {securityMessage && (
          <div className="p-4 bg-green-50 border border-green-200 rounded-lg flex items-center gap-2 text-green-700">
            <CheckCircle size={20} />
            {securityMessage}
          </div>
        )}
        {securityError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {securityError}
          </div>
        )}

        {securityLoading ? (
          <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-sm text-gray-500">
            Loading security settings...
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
              <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wide mb-4 flex items-center gap-2">
                <Key size={16} /> Password Policy
              </h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Min Length</label>
                  <input
                    type="number"
                    min={8}
                    max={128}
                    value={securityForm.minPasswordLength}
                    onChange={(e) => setSecurityForm({ ...securityForm, minPasswordLength: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-charcoal font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Expiration</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={securityForm.passwordExpirationDays}
                    onChange={(e) => setSecurityForm({ ...securityForm, passwordExpirationDays: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-charcoal font-bold"
                  />
                </div>
                <label className="flex items-center gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    className="hidden"
                    checked={securityForm.requireSpecialChars}
                    onChange={(e) => setSecurityForm({ ...securityForm, requireSpecialChars: e.target.checked })}
                  />
                  <div
                    className={`w-5 h-5 rounded border flex items-center justify-center ${
                      securityForm.requireSpecialChars ? 'bg-dark-green border-dark-green' : 'border-gray-300 bg-white'
                    }`}
                  >
                    {securityForm.requireSpecialChars && <CheckCircle size={14} className="text-white" />}
                  </div>
                  <span className="text-sm font-medium text-gray-700">Require symbols and numbers</span>
                </label>
              </div>
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
              <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wide mb-4 flex items-center gap-2">
                <ShieldAlert size={16} /> Access Control
              </h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Idle Timeout</label>
                  <input
                    type="number"
                    min={5}
                    max={240}
                    value={securityForm.sessionTimeout}
                    onChange={(e) => setSecurityForm({ ...securityForm, sessionTimeout: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-charcoal font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Max Failed Attempts</label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={securityForm.maxLoginAttempts}
                    onChange={(e) => setSecurityForm({ ...securityForm, maxLoginAttempts: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-charcoal font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Lockout Duration</label>
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    value={securityForm.lockoutDuration}
                    onChange={(e) => setSecurityForm({ ...securityForm, lockoutDuration: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-charcoal font-bold"
                  />
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
              <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wide mb-4 flex items-center gap-2">
                <Globe size={16} /> Network Security
              </h3>
              <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Allowed IP Ranges (CIDR)</label>
              <textarea
                value={securityForm.ipWhitelist}
                onChange={(e) => setSecurityForm({ ...securityForm, ipWhitelist: e.target.value })}
                className="w-full h-32 px-3 py-2 bg-white border border-gray-300 rounded-lg text-charcoal font-mono text-xs resize-none"
              />
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 md:col-span-2 lg:col-span-3">
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-4">
                  <div className="p-3 bg-green-50 text-dark-green rounded-lg border border-green-100">
                    <Fingerprint size={32} />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-charcoal mb-1">National Identity (Nafath) Integration</h3>
                    <p className="text-sm text-gray-500 max-w-2xl">
                      Enforce mandatory authentication through the national identity gateway for all MoHU authority staff.
                    </p>
                  </div>
                </div>
                <div className="flex flex-col items-end">
                  <button
                    onClick={() => setSecurityForm({ ...securityForm, nafathMandatory: !securityForm.nafathMandatory })}
                    className={`w-14 h-8 rounded-full flex items-center transition-colors duration-300 px-1 ${
                      securityForm.nafathMandatory ? 'bg-dark-green' : 'bg-gray-300'
                    }`}
                  >
                    <div
                      className={`w-6 h-6 rounded-full bg-white shadow-md transform transition-transform duration-300 ${
                        securityForm.nafathMandatory ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                  <span className={`text-xs font-bold mt-2 ${securityForm.nafathMandatory ? 'text-green-600' : 'text-gray-400'}`}>
                    {securityForm.nafathMandatory ? 'ENFORCED' : 'OPTIONAL'}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 md:col-span-2 lg:col-span-3">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wide">Security Audit Trail</h3>
                <span className="text-xs text-gray-400">{securityAuditEvents.length} recent events</span>
              </div>
              <div className="space-y-3">
                {securityAuditEvents.length === 0 && (
                  <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-500">
                    No recent security events were recorded.
                  </div>
                )}
                {securityAuditEvents.map((event) => (
                  <div key={event.id} className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-sm font-semibold text-charcoal">{event.summary}</p>
                        <p className="text-xs text-gray-500 mt-1">{event.actor}</p>
                      </div>
                      <div className="text-right">
                        <span className={`inline-flex px-2 py-1 rounded-full text-[11px] font-bold ${
                          event.severity === 'CRITICAL'
                            ? 'bg-red-100 text-red-700'
                            : event.severity === 'WARNING'
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-blue-100 text-blue-700'
                        }`}>
                          {event.severity}
                        </span>
                        <p className="text-xs text-gray-400 mt-2">{new Date(event.time).toLocaleString()}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (currentView === ViewState.ADMIN_RECOVERY) {
    return (
      <div className="max-w-5xl mx-auto h-full flex flex-col gap-6">
        <div className="flex justify-between items-end">
          <div>
            <h2 className="text-2xl font-bold text-charcoal font-serif">Recovery Control</h2>
            <p className="text-sm text-gray-500 mt-1">Manage snapshots, backup visibility, and failover recovery.</p>
          </div>
          <button
            onClick={() => void handleCreateSnapshot()}
            disabled={recoveryBusy || recoveryLoading}
            className="flex items-center gap-2 px-6 py-3 bg-charcoal text-white font-bold rounded-lg shadow-lg hover:bg-black transition-all disabled:opacity-60"
          >
            {recoveryBusy ? <RefreshCcw className="animate-spin" size={18} /> : <Database size={18} />}
            {recoveryBusy ? 'Creating Snapshot...' : 'Create Snapshot'}
          </button>
        </div>

        {recoveryMessage && (
          <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
            {recoveryMessage}
          </div>
        )}
        {recoveryError && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {recoveryError}
          </div>
        )}

        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wide mb-4">Data Replication Status</h3>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <p className="text-sm font-bold text-charcoal">Shared operational sync</p>
              <p className="text-xs text-gray-500">
                {replication?.syncMode === 'app-to-website-sync'
                  ? 'Website operational data mirrors the app backend and can be refreshed on demand.'
                  : 'Website operational data is currently using local recovery state.'}
              </p>
            </div>
            <button
              onClick={() => void handleSyncOperationalData()}
              disabled={recoveryBusy || recoveryLoading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gray-300 bg-white text-sm font-bold text-charcoal hover:bg-gray-100 disabled:opacity-60"
            >
              <RefreshCw size={14} className={recoveryBusy ? 'animate-spin' : ''} />
              Refresh from App
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-6">
            <div className="flex items-center gap-4 p-4 bg-green-50 border border-green-100 rounded-lg">
              <div className="p-3 bg-white rounded-full shadow-sm text-green-600">
                <Database size={24} />
              </div>
              <div>
                <p className="text-xs text-gray-500 font-bold uppercase">Primary Node</p>
                <p className="text-lg font-bold text-charcoal">{replication?.primaryNode || 'Unknown'}</p>
              </div>
            </div>
            <div className="flex items-center gap-4 p-4 bg-green-50 border border-green-100 rounded-lg">
              <div className="p-3 bg-white rounded-full shadow-sm text-green-600">
                <RefreshCcw size={24} />
              </div>
              <div>
                <p className="text-xs text-gray-500 font-bold uppercase">Replication Lag</p>
                <p className="text-lg font-bold text-charcoal">
                  {replication?.replicationLagLabel || '--'}{' '}
                  <span className="text-xs font-normal text-gray-500">({replication?.replicationLag || 'N/A'})</span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 p-4 bg-gray-50 border border-gray-200 rounded-lg">
              <div className="p-3 bg-white rounded-full shadow-sm text-blue-600">
                <Server size={24} />
              </div>
              <div>
                <p className="text-xs text-gray-500 font-bold uppercase">Disaster Recovery Site</p>
                <p className="text-lg font-bold text-charcoal">{replication?.disasterRecoverySite || 'Unknown'}</p>
              </div>
            </div>
            <div className="flex items-center gap-4 p-4 bg-blue-50 border border-blue-100 rounded-lg">
              <div className="p-3 bg-white rounded-full shadow-sm text-blue-600">
                <FileKey size={24} />
              </div>
              <div>
                <p className="text-xs text-gray-500 font-bold uppercase">Snapshot Count</p>
                <p className="text-lg font-bold text-charcoal">{replication?.snapshotCount ?? 0}</p>
              </div>
            </div>
            <div className="flex items-center gap-4 p-4 bg-amber-50 border border-amber-100 rounded-lg">
              <div className="p-3 bg-white rounded-full shadow-sm text-amber-600">
                <RefreshCw size={24} />
              </div>
              <div>
                <p className="text-xs text-gray-500 font-bold uppercase">Restore Events</p>
                <p className="text-lg font-bold text-charcoal">{replication?.restoreCount ?? 0}</p>
              </div>
            </div>
            <div className="flex items-center gap-4 p-4 bg-gray-50 border border-gray-200 rounded-lg">
              <div className="p-3 bg-white rounded-full shadow-sm text-gray-600">
                <Clock size={24} />
              </div>
              <div>
                <p className="text-xs text-gray-500 font-bold uppercase">Latest Snapshot</p>
                <p className="text-sm font-bold text-charcoal">
                  {replication?.latestSnapshotAt ? new Date(replication.latestSnapshotAt).toLocaleString() : 'Pending'}
                </p>
              </div>
            </div>
          </div>
          {replication?.lastSyncAt && (
            <div className="mt-4 rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm text-blue-800">
              Last app sync: {new Date(replication.lastSyncAt).toLocaleString()}
              {replication.lastSyncResult ? ` (${replication.lastSyncResult})` : ''}
              {replication.lastSyncError ? ` — ${replication.lastSyncError}` : ''}
            </div>
          )}
        </div>

        <div className="flex-1 bg-white rounded-xl shadow-sm border border-gray-100 flex flex-col overflow-hidden">
          <div className="p-4 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
            <h3 className="font-bold text-charcoal flex items-center gap-2">
              <FileKey size={18} className="text-gray-500" />
              Secure Backup Logs
            </h3>
          </div>
          <div className="flex-1 overflow-auto">
            <table className="w-full text-left">
              <thead className="bg-white border-b border-gray-100">
                <tr>
                  <th className="p-4 text-xs font-bold text-gray-500 uppercase">Backup ID</th>
                  <th className="p-4 text-xs font-bold text-gray-500 uppercase">Timestamp (UTC)</th>
                  <th className="p-4 text-xs font-bold text-gray-500 uppercase">Size</th>
                  <th className="p-4 text-xs font-bold text-gray-500 uppercase">Integrity</th>
                  <th className="p-4 text-xs font-bold text-gray-500 uppercase text-right">Recovery</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {recoveryLoading && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-sm text-gray-500">
                      Loading recovery snapshots...
                    </td>
                  </tr>
                )}
                {!recoveryLoading && snapshots.length === 0 && (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-sm text-gray-500">
                      No recovery snapshots have been created yet.
                    </td>
                  </tr>
                )}
                {!recoveryLoading &&
                  snapshots.map((snapshot) => (
                    <tr key={snapshot.id} className="hover:bg-cream/30">
                      <td className="p-4 font-mono text-sm text-gray-600">{snapshot.id}</td>
                      <td className="p-4 text-sm text-charcoal">{snapshot.time}</td>
                      <td className="p-4 text-sm text-gray-500">{snapshot.size}</td>
                      <td className="p-4">
                        <span
                          className={`flex items-center gap-1 text-xs font-bold px-2 py-1 rounded w-fit ${
                            snapshot.status === 'SECURE'
                              ? 'text-green-600 bg-green-50'
                              : snapshot.status === 'WARNING'
                                ? 'text-amber-600 bg-amber-50'
                                : 'text-red-600 bg-red-50'
                          }`}
                        >
                          <CheckCircle size={12} /> {snapshot.status}
                        </span>
                      </td>
                      <td className="p-4 text-right">
                        <button
                          onClick={() => initiateRestore(snapshot)}
                          className="px-3 py-1 bg-red-50 text-red-700 border border-red-200 rounded text-xs font-bold hover:bg-red-600 hover:text-white transition-colors"
                        >
                          Initiate Recovery
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wide">Recovery Activity</h3>
            <span className="text-xs text-gray-400">{recoveryAuditEvents.length} recent events</span>
          </div>
          <div className="space-y-3">
            {recoveryAuditEvents.length === 0 && (
              <div className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-500">
                No recovery operations have been recorded yet.
              </div>
            )}
            {recoveryAuditEvents.map((event) => (
              <div key={event.id} className="rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-charcoal">{event.summary}</p>
                    <p className="text-xs text-gray-500 mt-1">{event.actor}</p>
                  </div>
                  <div className="text-right">
                    <span className={`inline-flex px-2 py-1 rounded-full text-[11px] font-bold ${
                      event.severity === 'CRITICAL'
                        ? 'bg-red-100 text-red-700'
                        : event.severity === 'WARNING'
                          ? 'bg-amber-100 text-amber-700'
                          : 'bg-blue-100 text-blue-700'
                    }`}>
                      {event.severity}
                    </span>
                    <p className="text-xs text-gray-400 mt-2">{new Date(event.time).toLocaleString()}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {restoreModalOpen && selectedSnapshot && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div className="bg-white max-w-lg w-full rounded-xl shadow-2xl overflow-hidden">
              <div className="bg-red-600 p-6 text-white flex items-center gap-4">
                <div className="p-2 bg-white/20 rounded-lg">
                  <AlertOctagon size={32} />
                </div>
                <div>
                  <h3 className="text-xl font-bold">System Recovery</h3>
                  <p className="text-red-100 text-sm">You are about to restore the selected backup state.</p>
                </div>
              </div>
              <div className="p-8">
                <p className="text-gray-700 mb-4">
                  You are restoring the live environment from backup point{' '}
                  <span className="font-bold text-charcoal">{selectedSnapshot.id}</span>.
                </p>
                <div className="p-4 bg-gray-100 rounded-lg text-sm text-gray-600 space-y-2 mb-6 border border-gray-200">
                  <p>- All operational data after this snapshot will be replaced.</p>
                  <p>- The backend will reload the SQLite file from the selected snapshot.</p>
                  <p>- This action should only be used for controlled recovery scenarios.</p>
                </div>
                <div className="flex gap-4">
                  <button
                    onClick={() => setRestoreModalOpen(false)}
                    className="flex-1 py-3 border border-gray-300 rounded-lg font-bold text-gray-600 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => void confirmRestore()}
                    disabled={recoveryBusy}
                    className="flex-1 py-3 bg-red-600 text-white rounded-lg font-bold hover:bg-red-700 shadow-lg flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {recoveryBusy ? <RefreshCw className="animate-spin" /> : <Power size={18} />}
                    {recoveryBusy ? 'Restoring...' : 'Confirm Failover'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return <div>Unknown Admin View</div>;
};
