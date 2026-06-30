import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase, Trade, UserInvestment, Announcement } from '../lib/supabase';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Clock,
  Target,
  DollarSign,
  AlertTriangle,
  X,
  ArrowUpRight,
  ArrowDownRight,
  Zap
} from 'lucide-react';

interface Stats {
  totalTrades: number;
  winRate: number;
  totalProfit: number;
  activeInvestments: number;
}

export function Home({ onNavigate }: { onNavigate: (page: string) => void }) {
  const { user, profile, wallet } = useAuth();
  const [recentTrades, setRecentTrades] = useState<Trade[]>([]);
  const [investments, setInvestments] = useState<UserInvestment[]>([]);
  const [announcement, setAnnouncement] = useState<Announcement | null>(null);
  const [stats, setStats] = useState<Stats>({
    totalTrades: 0,
    winRate: 0,
    totalProfit: 0,
    activeInvestments: 0
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchData();
      fetchAnnouncement();
    }
  }, [user]);

  const fetchData = async () => {
    if (!user) return;

    setLoading(true);

    const { data: trades } = await supabase
      .from('trades')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(5);

    const { data: invData } = await supabase
      .from('user_investments')
      .select('*')
      .eq('user_id', user.id)
      .eq('status', 'active');

    const { data: tradeCount } = await supabase
      .from('trades')
      .select('id, result, profit')
      .eq('user_id', user.id);

    setRecentTrades(trades || []);
    setInvestments(invData || []);

    if (wallet) {
      const wins = tradeCount?.filter(t => t.result === 'win').length || 0;
      const total = tradeCount?.length || 0;
      setStats({
        totalTrades: total,
        winRate: total > 0 ? (wins / total) * 100 : 0,
        totalProfit: wallet.total_profit - wallet.total_loss,
        activeInvestments: invData?.length || 0
      });
    }

    setLoading(false);
  };

  const fetchAnnouncement = async () => {
    const { data } = await supabase
      .from('announcements')
      .select('*')
      .eq('is_active', true)
      .eq('show_popup', true)
      .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)
      .order('priority', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (data) {
      setAnnouncement(data);
    }
  };

  const dismissAnnouncement = () => {
    setAnnouncement(null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-4 border-emerald-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Announcement Popup */}
      {announcement && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="relative max-w-md w-full bg-slate-800 rounded-2xl border border-slate-700 shadow-2xl overflow-hidden">
            <button
              onClick={dismissAnnouncement}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="p-6">
              <div className="w-16 h-16 bg-gradient-to-br from-emerald-500 to-cyan-500 rounded-2xl flex items-center justify-center mb-4">
                <AlertTriangle className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-xl font-bold text-white mb-2">{announcement.title}</h2>
              <p className="text-slate-300 leading-relaxed">{announcement.message}</p>
            </div>

            <div className="px-6 pb-6">
              <button
                onClick={dismissAnnouncement}
                className="w-full py-3 bg-gradient-to-r from-emerald-500 to-cyan-500 text-white font-semibold rounded-xl hover:from-emerald-600 hover:to-cyan-600 transition-all duration-200"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-emerald-500/20 via-cyan-500/20 to-emerald-500/20 rounded-2xl border border-emerald-500/20 p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white mb-2">
              Welcome back, {profile?.username || 'Trader'}!
            </h1>
            <p className="text-slate-400">Your trading dashboard is ready</p>
          </div>
          <button
            onClick={() => onNavigate('trade')}
            className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-emerald-500 to-cyan-500 text-white font-semibold rounded-xl hover:from-emerald-600 hover:to-cyan-600 transition-all duration-200"
          >
            <Zap className="w-5 h-5" />
            Start Trading
          </button>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6 hover:border-emerald-500/30 transition-colors">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-emerald-500/20 rounded-xl flex items-center justify-center">
              <Wallet className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <p className="text-slate-400 text-sm">Balance</p>
              <p className="text-2xl font-bold text-white">${wallet?.balance?.toFixed(2) || '0.00'}</p>
            </div>
          </div>
        </div>

        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6 hover:border-cyan-500/30 transition-colors">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-cyan-500/20 rounded-xl flex items-center justify-center">
              <Target className="w-6 h-6 text-cyan-400" />
            </div>
            <div>
              <p className="text-slate-400 text-sm">Win Rate</p>
              <p className="text-2xl font-bold text-white">{stats.winRate.toFixed(1)}%</p>
            </div>
          </div>
        </div>

        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6 hover:border-emerald-500/30 transition-colors">
          <div className="flex items-center gap-4">
            <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${stats.totalProfit >= 0 ? 'bg-emerald-500/20' : 'bg-red-500/20'}`}>
              {stats.totalProfit >= 0 ? (
                <TrendingUp className="w-6 h-6 text-emerald-400" />
              ) : (
                <TrendingDown className="w-6 h-6 text-red-400" />
              )}
            </div>
            <div>
              <p className="text-slate-400 text-sm">Total Profit</p>
              <p className={`text-2xl font-bold ${stats.totalProfit >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                ${stats.totalProfit.toFixed(2)}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6 hover:border-amber-500/30 transition-colors">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-amber-500/20 rounded-xl flex items-center justify-center">
              <Clock className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <p className="text-slate-400 text-sm">Active Investments</p>
              <p className="text-2xl font-bold text-white">{stats.activeInvestments}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Trades */}
        <div className="lg:col-span-2 bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold text-white">Recent Trades</h2>
            <button
              onClick={() => onNavigate('history')}
              className="text-emerald-400 hover:text-emerald-300 text-sm flex items-center gap-1"
            >
              View All <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          {recentTrades.length === 0 ? (
            <div className="text-center py-12">
              <Target className="w-12 h-12 text-slate-600 mx-auto mb-4" />
              <p className="text-slate-400 mb-4">No trades yet</p>
              <button
                onClick={() => onNavigate('trade')}
                className="px-4 py-2 bg-emerald-500/20 text-emerald-400 rounded-lg hover:bg-emerald-500/30 transition-colors"
              >
                Start Trading
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {recentTrades.map((trade) => (
                <div
                  key={trade.id}
                  className="flex items-center justify-between p-4 bg-slate-900/50 rounded-lg border border-slate-700/50"
                >
                  <div className="flex items-center gap-4">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${trade.direction === 'call' ? 'bg-emerald-500/20' : 'bg-red-500/20'}`}>
                      {trade.direction === 'call' ? (
                        <ArrowUpRight className="w-5 h-5 text-emerald-400" />
                      ) : (
                        <ArrowDownRight className="w-5 h-5 text-red-400" />
                      )}
                    </div>
                    <div>
                      <p className="text-white font-medium">
                        ${trade.amount.toFixed(2)} {trade.direction.toUpperCase()}
                      </p>
                      <p className="text-sm text-slate-400">
                        {trade.duration_seconds}s | {new Date(trade.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    {trade.result === 'win' ? (
                      <span className="text-emerald-400 font-semibold">+${trade.profit.toFixed(2)}</span>
                    ) : trade.result === 'loss' ? (
                      <span className="text-red-400 font-semibold">-${trade.amount.toFixed(2)}</span>
                    ) : (
                      <span className="text-slate-400">-{trade.status}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Active Investments */}
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-semibold text-white">Active Investments</h2>
            <button
              onClick={() => onNavigate('invest')}
              className="text-emerald-400 hover:text-emerald-300 text-sm flex items-center gap-1"
            >
              View All <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>

          {investments.length === 0 ? (
            <div className="text-center py-12">
              <DollarSign className="w-12 h-12 text-slate-600 mx-auto mb-4" />
              <p className="text-slate-400 mb-4">No active investments</p>
              <button
                onClick={() => onNavigate('invest')}
                className="px-4 py-2 bg-emerald-500/20 text-emerald-400 rounded-lg hover:bg-emerald-500/30 transition-colors"
              >
                Start Investing
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {investments.map((inv) => (
                <div
                  key={inv.id}
                  className="p-4 bg-slate-900/50 rounded-lg border border-slate-700/50"
                >
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-white font-medium">${inv.principal_amount.toFixed(2)}</p>
                    <span className="text-emerald-400 text-sm">
                      {inv.days_completed}/{inv.total_days} days
                    </span>
                  </div>
                  <div className="w-full bg-slate-700 rounded-full h-2 mb-2">
                    <div
                      className="bg-gradient-to-r from-emerald-500 to-cyan-500 h-2 rounded-full transition-all"
                      style={{ width: `${(inv.days_completed / inv.total_days) * 100}%` }}
                    />
                  </div>
                  <p className="text-sm text-slate-400">Earned: ${inv.total_profit.toFixed(2)}</p>
                </div>
              ))}
            </div>
          )}

          <button
            onClick={() => onNavigate('wallet')}
            className="w-full mt-4 py-3 bg-slate-700/50 text-white rounded-xl hover:bg-slate-700 transition-colors flex items-center justify-center gap-2"
          >
            <Wallet className="w-5 h-5" />
            Deposit Funds
          </button>
        </div>
      </div>
    </div>
  );
}
