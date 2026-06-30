import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase, Profile, WithdrawalRequest, Trade, Deposit, UserInvestment, Announcement } from '../lib/supabase';
import {
  Shield,
  Users,
  DollarSign,
  TrendingUp,
  AlertTriangle,
  CheckCircle,
  Loader2,
  RefreshCcw,
  X,
  Settings,
  Bell,
  MessageSquare,
  Download,
  Clock,
  Eye,
  ChevronDown,
  Search,
  Filter,
  Edit3,
  BarChart3
} from 'lucide-react';

type AdminTab = 'dashboard' | 'withdrawals' | 'users' | 'trades' | 'deposits' | 'investments' | 'announcements' | 'settings' | 'errors';

export function Admin() {
  const { user, isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminTab>('dashboard');
  const [loading, setLoading] = useState(true);

  // Data states
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);
  const [trades, setTrades] = useState<any[]>([]);
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [investments, setInvestments] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [errors, setErrors] = useState<any[]>([]);

  // Form states
  const [searchQuery, setSearchQuery] = useState('');
  const [announcementForm, setAnnouncementForm] = useState({ title: '', message: '', show_popup: true });

  // Stats
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalBalance: 0,
    pendingWithdrawals: 0,
    pendingWithdrawalsAmount: 0,
    totalDeposits: 0,
    totalWithdrawals: 0,
    activeTrades: 0
  });

  useEffect(() => {
    if (user && isAdmin) {
      fetchAllData();
    }
  }, [user, isAdmin]);

  const fetchAllData = async () => {
    setLoading(true);

    await Promise.all([
      fetchWithdrawals(),
      fetchUsers(),
      fetchTrades(),
      fetchDeposits(),
      fetchInvestments(),
      fetchAnnouncements(),
      fetchErrors()
    ]);

    setLoading(false);
  };

  const fetchWithdrawals = async () => {
    const { data } = await supabase
      .from('withdrawal_requests')
      .select('*, profiles(email, username)')
      .order('created_at', { ascending: false });
    setWithdrawals(data || []);

    if (data) {
      setStats(prev => ({
        ...prev,
        pendingWithdrawals: data.filter(w => w.status === 'pending').length,
        pendingWithdrawalsAmount: data.filter(w => w.status === 'pending').reduce((sum, w) => sum + w.amount, 0)
      }));
    }
  };

  const fetchUsers = async () => {
    const { data } = await supabase
      .from('profiles')
      .select('*, wallets(balance, total_profit, total_loss)')
      .order('created_at', { ascending: false })
      .limit(100);

    setUsers(data || []);

    if (data) {
      setStats(prev => ({
        ...prev,
        totalUsers: data.length,
        totalBalance: data.reduce((sum, u: any) => sum + (u.wallets?.balance || 0), 0)
      }));
    }
  };

  const fetchTrades = async () => {
    const { data } = await supabase
      .from('trades')
      .select('*, profiles(email, username), trade_types(name, symbol)')
      .order('created_at', { ascending: false })
      .limit(100);
    setTrades(data || []);

    if (data) {
      setStats(prev => ({ ...prev, activeTrades: data.filter(t => t.status === 'active').length }));
    }
  };

  const fetchDeposits = async () => {
    const { data } = await supabase
      .from('deposits')
      .select('*, profiles(email, username)')
      .order('created_at', { ascending: false })
      .limit(100);
    setDeposits(data || []);

    if (data) {
      setStats(prev => ({
        ...prev,
        totalDeposits: data.filter(d => d.status === 'confirmed').reduce((sum, d) => sum + d.amount, 0)
      }));
    }
  };

  const fetchInvestments = async () => {
    const { data } = await supabase
      .from('user_investments')
      .select('*, profiles(email, username), investment_plans(name)')
      .order('created_at', { ascending: false })
      .limit(100);
    setInvestments(data || []);
  };

  const fetchAnnouncements = async () => {
    const { data } = await supabase
      .from('announcements')
      .select('*')
      .order('created_at', { ascending: false });
    setAnnouncements(data || []);
  };

  const fetchErrors = async () => {
    const { data } = await supabase
      .from('error_logs')
      .select('*')
      .eq('resolved', false)
      .order('created_at', { ascending: false })
      .limit(50);
    setErrors(data || []);
  };

  // Withdrawal actions
  const handleApproveWithdrawal = async (id: string) => {
    const withdrawal = withdrawals.find(w => w.id === id);
    if (!withdrawal || !user) return;

    await supabase.from('withdrawal_requests').update({
      status: 'approved',
      owner_approved: true,
      approved_by: user.id,
      approved_at: new Date().toISOString()
    }).eq('id', id);

    // For demo, we'll also mark as completed immediately
    const { data: wallet } = await supabase
      .from('wallets')
      .select('balance')
      .eq('user_id', withdrawal.user_id)
      .maybeSingle();

    if (wallet) {
      await supabase.from('withdrawal_requests').update({
        status: 'completed',
        tx_hash: '0x' + Math.random().toString(16).slice(2)
      }).eq('id', id);
    }

    fetchWithdrawals();
  };

  const handleRejectWithdrawal = async (id: string, reason: string) => {
    const withdrawal = withdrawals.find(w => w.id === id);
    if (!withdrawal) return;

    // Refund the balance
    const { data: wallet } = await supabase
      .from('wallets')
      .select('balance')
      .eq('user_id', withdrawal.user_id)
      .maybeSingle();

    if (wallet) {
      await supabase.from('wallets').update({
        balance: wallet.balance + withdrawal.amount
      }).eq('user_id', withdrawal.user_id);
    }

    await supabase.from('withdrawal_requests').update({
      status: 'rejected',
      rejection_reason: reason
    }).eq('id', id);

    fetchWithdrawals();
  };

  // User actions
  const handleUpdateUserBalance = async (userId: string, newBalance: number) => {
    await supabase.from('wallets').update({ balance: newBalance }).eq('user_id', userId);
    fetchUsers();
  };

  // Announcement actions
  const handleCreateAnnouncement = async () => {
    if (!user) return;

    await supabase.from('announcements').insert({
      title: announcementForm.title,
      message: announcementForm.message,
      show_popup: announcementForm.show_popup,
      created_by: user.id
    });

    setAnnouncementForm({ title: '', message: '', show_popup: true });
    fetchAnnouncements();
  };

  const handleToggleAnnouncement = async (id: string, isActive: boolean) => {
    await supabase.from('announcements').update({ is_active: isActive }).eq('id', id);
    fetchAnnouncements();
  };

  // Trade actions (admin can change result)
  const handleUpdateTradeResult = async (id: string, result: 'win' | 'loss' | 'draw') => {
    const trade = trades.find(t => t.id === id);
    if (!trade) return;

    const profit = result === 'win' ? trade.amount * (trade.payout_rate / 100) : result === 'loss' ? 0 : trade.amount;

    await supabase.from('trades').update({
      result,
      profit,
      status: 'completed'
    }).eq('id', id);

    fetchTrades();
  };

  if (!isAdmin) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <div className="text-center">
          <Shield className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-white mb-2">Access Denied</h2>
          <p className="text-slate-400">You don't have permission to view this page</p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <Loader2 className="w-12 h-12 text-emerald-500 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Shield className="w-8 h-8 text-amber-400" />
          <h1 className="text-2xl font-bold text-white">Admin Control Panel</h1>
        </div>
        <button
          onClick={fetchAllData}
          className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
        >
          <RefreshCcw className="w-5 h-5" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {[
          { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
          { id: 'withdrawals', label: 'Withdrawals', icon: DollarSign },
          { id: 'users', label: 'Users', icon: Users },
          { id: 'trades', label: 'Trades', icon: TrendingUp },
          { id: 'deposits', label: 'Deposits', icon: DollarSign },
          { id: 'investments', label: 'Investments', icon: TrendingUp },
          { id: 'announcements', label: 'Announcements', icon: Bell },
          { id: 'settings', label: 'Settings', icon: Settings },
          { id: 'errors', label: 'Errors', icon: AlertTriangle }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as AdminTab)}
            className={`flex items-center gap-2 px-4 py-3 rounded-xl transition-all whitespace-nowrap ${activeTab === tab.id
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                : 'bg-slate-800/50 text-slate-400 hover:text-white border border-slate-700/50'
              }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Dashboard Tab */}
      {activeTab === 'dashboard' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-cyan-500/20 rounded-xl flex items-center justify-center">
                <Users className="w-6 h-6 text-cyan-400" />
              </div>
              <div>
                <p className="text-slate-400 text-sm">Total Users</p>
                <p className="text-2xl font-bold text-white">{stats.totalUsers}</p>
              </div>
            </div>
          </div>

          <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-emerald-500/20 rounded-xl flex items-center justify-center">
                <DollarSign className="w-6 h-6 text-emerald-400" />
              </div>
              <div>
                <p className="text-slate-400 text-sm">Total Balances</p>
                <p className="text-2xl font-bold text-white">${stats.totalBalance.toFixed(2)}</p>
              </div>
            </div>
          </div>

          <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-amber-500/20 rounded-xl flex items-center justify-center">
                <DollarSign className="w-6 h-6 text-amber-400" />
              </div>
              <div>
                <p className="text-slate-400 text-sm">Pending Withdrawals</p>
                <p className="text-2xl font-bold text-amber-400">{stats.pendingWithdrawals}</p>
                <p className="text-xs text-slate-400">${stats.pendingWithdrawalsAmount.toFixed(2)}</p>
              </div>
            </div>
          </div>

          <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-amber-500/20 rounded-xl flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-amber-400" />
              </div>
              <div>
                <p className="text-slate-400 text-sm">Active Trades</p>
                <p className="text-2xl font-bold text-white">{stats.activeTrades}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Withdrawals Tab */}
      {activeTab === 'withdrawals' && (
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-white mb-6">Withdrawal Requests</h2>

          {withdrawals.length === 0 ? (
            <p className="text-slate-400 text-center py-8">No withdrawal requests</p>
          ) : (
            <div className="space-y-4">
              {withdrawals.map((w) => (
                <div key={w.id} className="flex items-center justify-between p-4 bg-slate-900/50 rounded-lg border border-slate-700/50">
                  <div className="flex items-center gap-4">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${w.status === 'pending' ? 'bg-amber-500/20' : w.status === 'completed' ? 'bg-emerald-500/20' : 'bg-red-500/20'}`}>
                      <DollarSign className={`w-5 h-5 ${w.status === 'pending' ? 'text-amber-400' : w.status === 'completed' ? 'text-emerald-400' : 'text-red-400'}`} />
                    </div>
                    <div>
                      <p className="text-white font-medium">${w.amount.toFixed(2)}</p>
                      <p className="text-xs text-slate-400">{w.network} | {(w as any).profiles?.email || 'Unknown'}</p>
                      <p className="text-xs text-slate-500 font-mono truncate max-w-xs">{w.to_address}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${w.status === 'pending' ? 'bg-amber-500/20 text-amber-400' :
                        w.status === 'approved' ? 'bg-cyan-500/20 text-cyan-400' :
                          w.status === 'completed' ? 'bg-emerald-500/20 text-emerald-400' :
                            'bg-red-500/20 text-red-400'
                      }`}>
                      {w.status}
                    </span>
                    {w.status === 'pending' && (
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleApproveWithdrawal(w.id)}
                          className="px-3 py-1.5 bg-emerald-500/20 text-emerald-400 rounded-lg hover:bg-emerald-500/30 transition-colors text-sm"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => handleRejectWithdrawal(w.id, 'Rejected by admin')}
                          className="px-3 py-1.5 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30 transition-colors text-sm"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Users Tab */}
      {activeTab === 'users' && (
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold text-white">Users</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 pr-4 py-2 bg-slate-900/50 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                placeholder="Search users..."
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-slate-400 text-sm border-b border-slate-700">
                  <th className="pb-3">User</th>
                  <th className="pb-3">Email</th>
                  <th className="pb-3">Balance</th>
                  <th className="pb-3">Status</th>
                  <th className="pb-3">Actions</th>
                </tr>
              </thead>
              <tbody className="text-sm">
                {users.filter(u => !searchQuery || u.email?.includes(searchQuery) || u.username?.includes(searchQuery)).map((u) => (
                  <tr key={u.id} className="border-b border-slate-700/50">
                    <td className="py-3">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500 to-cyan-500 flex items-center justify-center overflow-hidden">
                          {u.avatar_url ? (
                            <img src={u.avatar_url} className="w-full h-full object-cover" />
                          ) : (
                            <Users className="w-4 h-4 text-white" />
                          )}
                        </div>
                        <span className="text-white">{u.username || 'N/A'}</span>
                      </div>
                    </td>
                    <td className="py-3 text-slate-300">{u.email}</td>
                    <td className="py-3 text-emerald-400">${((u as any).wallets?.balance || 0).toFixed(2)}</td>
                    <td className="py-3">
                      <span className={`px-2 py-1 rounded text-xs ${u.kyc_verified ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'}`}>
                        {u.kyc_verified ? 'Verified' : 'Unverified'}
                      </span>
                    </td>
                    <td className="py-3">
                      <button
                        onClick={() => {
                          const newBalance = prompt('Enter new balance:', ((u as any).wallets?.balance || 0).toString());
                          if (newBalance !== null) {
                            handleUpdateUserBalance(u.user_id, parseFloat(newBalance) || 0);
                          }
                        }}
                        className="px-2 py-1 bg-slate-700 text-slate-300 rounded text-xs hover:bg-slate-600 transition-colors"
                      >
                        Edit Balance
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Trades Tab */}
      {activeTab === 'trades' && (
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-white mb-6">Trades</h2>

          <div className="space-y-4">
            {trades.slice(0, 20).map((trade) => (
              <div key={trade.id} className="flex items-center justify-between p-4 bg-slate-900/50 rounded-lg border border-slate-700/50">
                <div className="flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${trade.direction === 'call' ? 'bg-emerald-500/20' : 'bg-red-500/20'}`}>
                    <TrendingUp className={`w-5 h-5 ${trade.direction === 'call' ? 'text-emerald-400' : 'text-red-400'}`} />
                  </div>
                  <div>
                    <p className="text-white font-medium">${trade.amount.toFixed(2)} {trade.direction.toUpperCase()}</p>
                    <p className="text-xs text-slate-400">{trade.trade_types?.name || 'Trade'} | {(trade as any).profiles?.email || 'Unknown'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`px-2 py-1 rounded text-xs font-medium ${trade.result === 'win' ? 'bg-emerald-500/20 text-emerald-400' :
                      trade.result === 'loss' ? 'bg-red-500/20 text-red-400' :
                        'bg-amber-500/20 text-amber-400'
                    }`}>
                    {trade.result || trade.status}
                  </span>
                  {trade.status === 'active' && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleUpdateTradeResult(trade.id, 'win')}
                        className="px-2 py-1 bg-emerald-500/20 text-emerald-400 rounded text-xs hover:bg-emerald-500/30"
                      >
                        Win
                      </button>
                      <button
                        onClick={() => handleUpdateTradeResult(trade.id, 'loss')}
                        className="px-2 py-1 bg-red-500/20 text-red-400 rounded text-xs hover:bg-red-500/30"
                      >
                        Loss
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Announcements Tab */}
      {activeTab === 'announcements' && (
        <div className="space-y-6">
          {/* Create Announcement */}
          <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
            <h2 className="text-lg font-semibold text-white mb-4">Create Announcement</h2>

            <div className="space-y-4">
              <input
                type="text"
                value={announcementForm.title}
                onChange={(e) => setAnnouncementForm({ ...announcementForm, title: e.target.value })}
                className="w-full px-4 py-3 bg-slate-900/50 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                placeholder="Announcement title"
              />

              <textarea
                value={announcementForm.message}
                onChange={(e) => setAnnouncementForm({ ...announcementForm, message: e.target.value })}
                className="w-full px-4 py-3 bg-slate-900/50 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 min-h-32"
                placeholder="Announcement message..."
              />

              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={announcementForm.show_popup}
                  onChange={(e) => setAnnouncementForm({ ...announcementForm, show_popup: e.target.checked })}
                  className="w-4 h-4 rounded bg-slate-700 border-slate-600 text-emerald-500 focus:ring-emerald-500"
                />
                <span className="text-slate-300">Show as popup when users open the app</span>
              </div>

              <button
                onClick={handleCreateAnnouncement}
                disabled={!announcementForm.title || !announcementForm.message}
                className="px-6 py-3 bg-gradient-to-r from-emerald-500 to-cyan-500 text-white font-semibold rounded-lg hover:from-emerald-600 hover:to-cyan-600 transition-all disabled:opacity-50"
              >
                Create Announcement
              </button>
            </div>
          </div>

          {/* Announcements List */}
          <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
            <h2 className="text-lg font-semibold text-white mb-4">All Announcements</h2>

            <div className="space-y-3">
              {announcements.map((a) => (
                <div key={a.id} className="flex items-center justify-between p-4 bg-slate-900/50 rounded-lg border border-slate-700/50">
                  <div>
                    <p className="text-white font-medium">{a.title}</p>
                    <p className="text-sm text-slate-400 truncate max-w-md">{a.message}</p>
                    <p className="text-xs text-slate-500 mt-1">{new Date(a.created_at).toLocaleDateString()}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`px-2 py-1 rounded text-xs ${a.is_active ? 'bg-emerald-500/20 text-emerald-400' : 'bg-slate-500/20 text-slate-400'}`}>
                      {a.is_active ? 'Active' : 'Inactive'}
                    </span>
                    <button
                      onClick={() => handleToggleAnnouncement(a.id, !a.is_active)}
                      className={`px-3 py-1.5 rounded-lg text-sm ${a.is_active ? 'bg-red-500/20 text-red-400' : 'bg-emerald-500/20 text-emerald-400'}`}
                    >
                      {a.is_active ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Settings Tab */}
      {activeTab === 'settings' && (
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-white mb-6">Owner Settings</h2>

          <div className="space-y-6">
            <div>
              <label className="text-slate-400 text-sm mb-2 block">WhatsApp Number (for alerts)</label>
              <input
                type="text"
                className="w-full px-4 py-3 bg-slate-900/50 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                placeholder="+1234567890"
              />
            </div>

            <div>
              <label className="text-slate-400 text-sm mb-2 block">Telegram ID (for alerts)</label>
              <input
                type="text"
                className="w-full px-4 py-3 bg-slate-900/50 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                placeholder="@username or user ID"
              />
            </div>

            <button
              className="px-6 py-3 bg-emerald-500/20 text-emerald-400 rounded-lg hover:bg-emerald-500/30 transition-colors"
            >
              Save Settings
            </button>
          </div>
        </div>
      )}

      {/* Errors Tab */}
      {activeTab === 'errors' && (
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-white mb-6">Error Logs</h2>

          {errors.length === 0 ? (
            <p className="text-slate-400 text-center py-8">No unresolved errors</p>
          ) : (
            <div className="space-y-3">
              {errors.map((error) => (
                <div key={error.id} className="p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-red-400 font-medium">{error.error_type}</span>
                    <span className="text-slate-500 text-xs">{new Date(error.created_at).toLocaleString()}</span>
                  </div>
                  <p className="text-slate-300 text-sm">{error.error_message}</p>
                  {error.stack_trace && (
                    <pre className="text-xs text-slate-500 mt-2 p-2 bg-slate-900/50 rounded overflow-x-auto">
                      {error.stack_trace}
                    </pre>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Deposits Tab */}
      {activeTab === 'deposits' && (
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-white mb-6">Deposits</h2>

          <div className="space-y-3">
            {deposits.map((d) => (
              <div key={d.id} className="flex items-center justify-between p-4 bg-slate-900/50 rounded-lg border border-slate-700/50">
                <div className="flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${d.status === 'confirmed' ? 'bg-emerald-500/20' : 'bg-amber-500/20'}`}>
                    <DollarSign className={`w-5 h-5 ${d.status === 'confirmed' ? 'text-emerald-400' : 'text-amber-400'}`} />
                  </div>
                  <div>
                    <p className="text-white font-medium">${d.amount.toFixed(2)}</p>
                    <p className="text-xs text-slate-400">{d.network} | {(d as any).profiles?.email || 'Unknown'}</p>
                    {d.tx_hash && <p className="text-xs text-slate-500 font-mono truncate max-w-xs">{d.tx_hash}</p>}
                  </div>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-medium ${d.status === 'confirmed' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'}`}>
                  {d.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Investments Tab */}
      {activeTab === 'investments' && (
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-white mb-6">User Investments</h2>

          <div className="space-y-3">
            {investments.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between p-4 bg-slate-900/50 rounded-lg border border-slate-700/50">
                <div className="flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${inv.status === 'active' ? 'bg-amber-500/20' : 'bg-emerald-500/20'}`}>
                    <TrendingUp className={`w-5 h-5 ${inv.status === 'active' ? 'text-amber-400' : 'text-emerald-400'}`} />
                  </div>
                  <div>
                    <p className="text-white font-medium">${inv.principal_amount.toFixed(2)}</p>
                    <p className="text-xs text-slate-400">{inv.investment_plans?.name || 'Plan'} | {(inv as any).profiles?.email || 'Unknown'}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-emerald-400 font-medium">${inv.total_profit.toFixed(2)} earned</p>
                  <p className="text-xs text-slate-400">{inv.days_completed}/{inv.total_days} days</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
