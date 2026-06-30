import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase, Trade, Deposit, WithdrawalRequest, UserInvestment } from '../lib/supabase';
import {
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  Loader2,
  Filter,
  ArrowDownToLine,
  ArrowUpFromLine,
  Calendar
} from 'lucide-react';

type FilterType = 'all' | 'trades' | 'deposits' | 'withdrawals' | 'investments';

export function History() {
  const { user } = useAuth();
  const [filter, setFilter] = useState<FilterType>('all');
  const [trades, setTrades] = useState<Trade[]>([]);
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [investments, setInvestments] = useState<UserInvestment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user) {
      fetchData();
    }
  }, [user]);

  const fetchData = async () => {
    if (!user) return;

    setLoading(true);

    const { data: tradesData } = await supabase
      .from('trades')
      .select('*, trade_types(name, symbol)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(100);

    const { data: depositsData } = await supabase
      .from('deposits')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);

    const { data: withdrawalsData } = await supabase
      .from('withdrawal_requests')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);

    const { data: investmentsData } = await supabase
      .from('user_investments')
      .select('*, investment_plans(name)')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);

    setTrades(tradesData || []);
    setDeposits(depositsData || []);
    setWithdrawals(withdrawalsData || []);
    setInvestments(investmentsData || []);

    setLoading(false);
  };

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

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
        <h1 className="text-2xl font-bold text-white">Transaction History</h1>
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {[
          { id: 'all', label: 'All' },
          { id: 'trades', label: 'Trades' },
          { id: 'deposits', label: 'Deposits' },
          { id: 'withdrawals', label: 'Withdrawals' },
          { id: 'investments', label: 'Investments' }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setFilter(tab.id as FilterType)}
            className={`flex items-center gap-2 px-4 py-3 rounded-xl transition-all whitespace-nowrap ${filter === tab.id
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                : 'bg-slate-800/50 text-slate-400 hover:text-white border border-slate-700/50'
              }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* History List */}
      <div className="space-y-4">
        {/* Trades */}
        {(filter === 'all' || filter === 'trades') && trades.map((trade) => (
          <div key={trade.id} className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${trade.direction === 'call' ? 'bg-emerald-500/20' : 'bg-red-500/20'}`}>
                  {trade.result === 'win' ? (
                    <TrendingUp className="w-6 h-6 text-emerald-400" />
                  ) : trade.result === 'loss' ? (
                    <TrendingDown className="w-6 h-6 text-red-400" />
                  ) : (
                    <Clock className="w-6 h-6 text-amber-400" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-white font-medium">
                      ${(trade as any).trade_types?.name || 'Trade'}
                    </p>
                    <span className={`text-xs px-2 py-0.5 rounded ${trade.direction === 'call' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-red-500/20 text-red-400'}`}>
                      {trade.direction.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-sm text-slate-400">${trade.amount.toFixed(2)} | {trade.duration_seconds}s | {formatDate(trade.created_at)}</p>
                </div>
              </div>
              <div className="text-right">
                {trade.result === 'win' ? (
                  <span className="text-emerald-400 font-bold">+${trade.profit.toFixed(2)}</span>
                ) : trade.result === 'loss' ? (
                  <span className="text-red-400 font-bold">-${trade.amount.toFixed(2)}</span>
                ) : trade.result === 'draw' ? (
                  <span className="text-slate-400">$0.00</span>
                ) : (
                  <span className="text-amber-400">{trade.status}</span>
                )}
              </div>
            </div>
          </div>
        ))}

        {/* Deposits */}
        {(filter === 'all' || filter === 'deposits') && deposits.map((deposit) => (
          <div key={deposit.id} className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-emerald-500/20 flex items-center justify-center">
                  <ArrowDownToLine className="w-6 h-6 text-emerald-400" />
                </div>
                <div>
                  <p className="text-white font-medium">Deposit</p>
                  <p className="text-sm text-slate-400">{deposit.network} | {formatDate(deposit.created_at)}</p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-emerald-400 font-bold">+${deposit.amount.toFixed(2)}</span>
                <p className={`text-xs mt-1 px-2 py-0.5 rounded inline-block ${deposit.status === 'confirmed' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'}`}>
                  {deposit.status}
                </p>
              </div>
            </div>
          </div>
        ))}

        {/* Withdrawals */}
        {(filter === 'all' || filter === 'withdrawals') && withdrawals.map((withdrawal) => (
          <div key={withdrawal.id} className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-xl bg-cyan-500/20 flex items-center justify-center">
                  <ArrowUpFromLine className="w-6 h-6 text-cyan-400" />
                </div>
                <div>
                  <p className="text-white font-medium">Withdrawal</p>
                  <p className="text-sm text-slate-400">{withdrawal.network} | {formatDate(withdrawal.created_at)}</p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-cyan-400 font-bold">-${withdrawal.amount.toFixed(2)}</span>
                <p className={`text-xs mt-1 px-2 py-0.5 rounded inline-block ${withdrawal.status === 'completed' ? 'bg-emerald-500/20 text-emerald-400' :
                    withdrawal.status === 'approved' ? 'bg-emerald-500/20 text-emerald-400' :
                      withdrawal.status === 'pending' ? 'bg-amber-500/20 text-amber-400' :
                        withdrawal.status === 'rejected' ? 'bg-red-500/20 text-red-400' :
                          'bg-slate-500/20 text-slate-400'
                  }`}>
                  {withdrawal.status}
                </p>
              </div>
            </div>
          </div>
        ))}

        {/* Investments */}
        {(filter === 'all' || filter === 'investments') && investments.map((inv) => (
          <div key={inv.id} className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-4">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${inv.status === 'active' ? 'bg-amber-500/20' : 'bg-emerald-500/20'}`}>
                  <TrendingUp className={`w-6 h-6 ${inv.status === 'active' ? 'text-amber-400' : 'text-emerald-400'}`} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <p className="text-white font-medium">{(inv as any).investment_plans?.name || 'Investment'}</p>
                    <span className={`text-xs px-2 py-0.5 rounded ${inv.status === 'active' ? 'bg-amber-500/20 text-amber-400' : 'bg-emerald-500/20 text-emerald-400'}`}>
                      {inv.status}
                    </span>
                  </div>
                  <p className="text-sm text-slate-400">${inv.principal_amount.toFixed(2)} | {formatDate(inv.created_at)}</p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-emerald-400 font-bold">+${inv.total_profit.toFixed(2)}</span>
                <p className="text-xs text-slate-400 mt-1">{inv.days_completed}/{inv.total_days} days</p>
              </div>
            </div>
          </div>
        ))}

        {/* Empty State */}
        {trades.length === 0 && deposits.length === 0 && withdrawals.length === 0 && investments.length === 0 && (
          <div className="text-center py-16">
            <Clock className="w-12 h-12 text-slate-600 mx-auto mb-4" />
            <p className="text-slate-400">No transactions yet</p>
          </div>
        )}
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
        <div className="text-center">
          <p className="text-slate-400 text-sm mb-1">Total Trades</p>
          <p className="text-2xl font-bold text-white">{trades.length}</p>
        </div>
        <div className="text-center">
          <p className="text-slate-400 text-sm mb-1">Win Rate</p>
          <p className="text-2xl font-bold text-emerald-400">
            {trades.filter(t => t.result === 'win').length > 0
              ? ((trades.filter(t => t.result === 'win').length / trades.filter(t => t.result).length) * 100).toFixed(1)
              : '0'}%
          </p>
        </div>
        <div className="text-center">
          <p className="text-slate-400 text-sm mb-1">Total Deposits</p>
          <p className="text-2xl font-bold text-emerald-400">
            ${deposits.filter(d => d.status === 'confirmed').reduce((sum, d) => sum + d.amount, 0).toFixed(2)}
          </p>
        </div>
        <div className="text-center">
          <p className="text-slate-400 text-sm mb-1">Total Withdrawals</p>
          <p className="text-2xl font-bold text-cyan-400">
            ${withdrawals.filter(w => w.status === 'completed').reduce((sum, w) => sum + w.amount, 0).toFixed(2)}
          </p>
        </div>
      </div>
    </div>
  );
}
