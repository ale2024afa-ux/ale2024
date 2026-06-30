import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase, InvestmentPlan, UserInvestment } from '../lib/supabase';
import {
  TrendingUp,
  Clock,
  DollarSign,
  Loader2,
  AlertTriangle,
  CheckCircle,
  RefreshCcw,
  Calendar,
  ArrowUpRight
} from 'lucide-react';

export function Invest() {
  const { user, wallet, refreshWallet } = useAuth();
  const [plans, setPlans] = useState<InvestmentPlan[]>([]);
  const [investments, setInvestments] = useState<UserInvestment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [selectedPlan, setSelectedPlan] = useState<InvestmentPlan | null>(null);
  const [investAmount, setInvestAmount] = useState('');
  const [reinvesting, setReinvesting] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      fetchData();
    }
  }, [user]);

  const fetchData = async () => {
    if (!user) return;

    setLoading(true);

    const { data: plansData } = await supabase
      .from('investment_plans')
      .select('*')
      .eq('is_active', true);

    const { data: investmentsData } = await supabase
      .from('user_investments')
      .select('*')
      .eq('user_id', user.id)
      .in('status', ['active', 'completed'])
      .order('created_at', { ascending: false });

    setPlans(plansData || []);
    setInvestments(investmentsData || []);

    setLoading(false);
  };

  const handleInvest = async (plan: InvestmentPlan) => {
    if (!user || !wallet) return;

    const amount = parseFloat(investAmount);
    if (isNaN(amount) || amount <= 0) {
      setError('Please enter a valid amount');
      return;
    }

    if (amount < plan.min_investment) {
      setError(`Minimum investment is $${plan.min_investment}`);
      return;
    }

    if (plan.max_investment && amount > plan.max_investment) {
      setError(`Maximum investment is $${plan.max_investment}`);
      return;
    }

    if (wallet.balance < amount) {
      setError('Insufficient balance');
      return;
    }

    setError(null);
    setReinvesting(plan.id);

    try {
      const { error: rpcError } = await supabase.rpc('process_investment', {
        p_plan_id: plan.id,
        p_amount: amount
      });

      if (rpcError) {
        setError(rpcError.message || 'Failed to create investment');
        setReinvesting(null);
        return;
      }

      refreshWallet();
      fetchData();

      setSuccess('Investment created successfully! Daily profits will be credited automatically.');
      setInvestAmount('');
      setSelectedPlan(null);
    } catch {
      setError('Failed to create investment. Please try again.');
    }

    setReinvesting(null);
  };

  const handleReinvest = async (investment: UserInvestment) => {
    if (!user || !wallet) return;

    setReinvesting(investment.id);

    try {
      const { error: rpcError } = await supabase.rpc('reinvest_investment', {
        p_investment_id: investment.id
      });

      if (rpcError) {
        setError(rpcError.message || 'Failed to reinvest');
        setReinvesting(null);
        return;
      }

      fetchData();
      setSuccess('Reinvestment successful!');
    } catch {
      setError('Failed to reinvest. Please try again.');
    }

    setReinvesting(null);
  };

  const handleWithdrawInvestment = async (investment: UserInvestment) => {
    if (!user || !wallet) return;

    setReinvesting(investment.id);

    try {
      const { error: rpcError } = await supabase.rpc('withdraw_investment', {
        p_investment_id: investment.id
      });

      if (rpcError) {
        setError(rpcError.message || 'Failed to withdraw');
        setReinvesting(null);
        return;
      }

      refreshWallet();
      fetchData();
      const totalAmount = investment.principal_amount + investment.total_profit;
      setSuccess(`Withdrawn $${totalAmount.toFixed(2)} to your wallet`);
    } catch {
      setError('Failed to withdraw. Please try again.');
    }

    setReinvesting(null);
  };

  const claimDailyProfit = async (investment: UserInvestment) => {
    if (!user || !wallet) return;

    setReinvesting(investment.id);

    try {
      const { error: rpcError } = await supabase.rpc('claim_investment_profit', {
        p_investment_id: investment.id
      });

      if (rpcError) {
        setError(rpcError.message || 'Failed to claim profit');
        setReinvesting(null);
        return;
      }

      refreshWallet();
      fetchData();
      setSuccess(`Claimed $${investment.daily_profit.toFixed(2)} daily profit`);
    } catch {
      setError('Failed to claim profit. Please try again.');
    }

    setReinvesting(null);
  };

  const canClaimProfit = (investment: UserInvestment) => {
    if (!investment.last_profit_date) return true;
    const lastClaim = new Date(investment.last_profit_date);
    const now = new Date();
    const hoursDiff = (now.getTime() - lastClaim.getTime()) / (1000 * 60 * 60);
    return hoursDiff >= 24 && investment.days_completed < investment.total_days;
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
        <h1 className="text-2xl font-bold text-white">Investment Plans</h1>
        <button
          onClick={fetchData}
          className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
        >
          <RefreshCcw className="w-5 h-5" />
        </button>
      </div>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 rounded-xl flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400" />
          <p className="text-red-300">{error}</p>
        </div>
      )}

      {success && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center gap-3">
          <CheckCircle className="w-5 h-5 text-emerald-400" />
          <p className="text-emerald-300">{success}</p>
        </div>
      )}

      {/* Investment Plans */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {plans.map((plan) => (
          <div
            key={plan.id}
            className={`bg-slate-800/50 border rounded-2xl p-6 transition-all cursor-pointer ${selectedPlan?.id === plan.id
                ? 'border-emerald-500/50 ring-2 ring-emerald-500/20'
                : 'border-slate-700/50 hover:border-slate-600'
              }`}
            onClick={() => setSelectedPlan(plan)}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 rounded-xl flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-emerald-400" />
              </div>
              <span className={`px-3 py-1 rounded-full text-xs font-medium ${plan.plan_type === 'standard' ? 'bg-cyan-500/20 text-cyan-400' : 'bg-amber-500/20 text-amber-400'}`}>
                {plan.plan_type}
              </span>
            </div>

            <h3 className="text-xl font-bold text-white mb-2">{plan.name}</h3>
            {plan.description && (
              <p className="text-slate-400 text-sm mb-4">{plan.description}</p>
            )}

            <div className="space-y-3 mb-6">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Daily Profit</span>
                <span className="text-emerald-400 font-bold">{plan.daily_profit_percentage}%</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Duration</span>
                <span className="text-white font-medium">{plan.duration_days} days</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Min Investment</span>
                <span className="text-white font-medium">${plan.min_investment}</span>
              </div>
              {plan.max_investment && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Max Investment</span>
                  <span className="text-white font-medium">${plan.max_investment.toLocaleString()}</span>
                </div>
              )}
              {plan.escrow_percentage > 0 && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Escrow for 50-day</span>
                  <span className="text-amber-400 font-medium">{plan.escrow_percentage}%</span>
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-900/50 rounded-xl">
              <p className="text-slate-400 text-sm mb-2">Total Return</p>
              <p className="text-2xl font-bold text-emerald-400">
                +{(plan.daily_profit_percentage * plan.duration_days).toFixed(0)}%
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Investment Modal */}
      {selectedPlan && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="relative max-w-md w-full bg-slate-800 rounded-2xl border border-slate-700 shadow-2xl overflow-hidden">
            <div className="p-6">
              <h2 className="text-xl font-bold text-white mb-2">Invest in {selectedPlan.name}</h2>
              <p className="text-slate-400 text-sm mb-6">
                Daily profit: {selectedPlan.daily_profit_percentage}% | Duration: {selectedPlan.duration_days} days
              </p>

              <div className="mb-6">
                <label className="text-slate-400 text-sm mb-2 block">Investment Amount</label>
                <div className="relative">
                  <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type="number"
                    value={investAmount}
                    onChange={(e) => setInvestAmount(e.target.value)}
                    min={selectedPlan.min_investment}
                    max={selectedPlan.max_investment || undefined}
                    className="w-full pl-12 pr-4 py-4 bg-slate-900/50 border border-slate-600 rounded-xl text-white text-xl font-mono placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    placeholder={selectedPlan.min_investment.toString()}
                  />
                </div>
                <p className="text-slate-500 text-sm mt-2">
                  Min: ${selectedPlan.min_investment} | Max: ${selectedPlan.max_investment?.toLocaleString() || 'Unlimited'}
                </p>
              </div>

              <div className="bg-slate-900/50 rounded-xl p-4 mb-6">
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-slate-400">Daily Profit</span>
                  <span className="text-emerald-400">${((parseFloat(investAmount) || 0) * selectedPlan.daily_profit_percentage / 100).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-slate-400">Total Profit</span>
                  <span className="text-emerald-400">${((parseFloat(investAmount) || 0) * selectedPlan.daily_profit_percentage / 100 * selectedPlan.duration_days).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Available Balance</span>
                  <span className="text-white">${wallet?.balance?.toFixed(2) || '0.00'}</span>
                </div>
              </div>

              <div className="flex gap-4">
                <button
                  onClick={() => setSelectedPlan(null)}
                  className="flex-1 py-3 bg-slate-700 text-white rounded-xl hover:bg-slate-600 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={() => handleInvest(selectedPlan)}
                  disabled={reinvesting === selectedPlan.id || !investAmount}
                  className="flex-1 py-3 bg-gradient-to-r from-emerald-500 to-cyan-500 text-white font-semibold rounded-xl hover:from-emerald-600 hover:to-cyan-600 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {reinvesting === selectedPlan.id ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    'Invest Now'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active Investments */}
      <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
        <h2 className="text-lg font-semibold text-white mb-6">Your Investments</h2>

        {investments.length === 0 ? (
          <div className="text-center py-12">
            <TrendingUp className="w-12 h-12 text-slate-600 mx-auto mb-4" />
            <p className="text-slate-400 mb-4">No investments yet</p>
            <p className="text-slate-500 text-sm">Choose a plan above to start earning daily profits</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {investments.map((inv) => {
              const plan = plans.find(p => p.id === inv.plan_id);
              const isCompleted = inv.days_completed >= inv.total_days;
              const canClaim = canClaimProfit(inv);

              return (
                <div key={inv.id} className="bg-slate-900/50 rounded-xl border border-slate-700/50 p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h4 className="text-white font-medium">{plan?.name || 'Investment'}</h4>
                      <p className="text-sm text-slate-400">{inv.status}</p>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${isCompleted ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'}`}>
                      {isCompleted ? 'Completed' : 'Active'}
                    </span>
                  </div>

                  <div className="space-y-3 mb-4">
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-400">Principal</span>
                      <span className="text-white">${inv.principal_amount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-400">Daily Profit</span>
                      <span className="text-emerald-400">${inv.daily_profit.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-400">Total Earned</span>
                      <span className="text-emerald-400 font-bold">${inv.total_profit.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-slate-400">Progress</span>
                      <span className="text-white">{inv.days_completed}/{inv.total_days} days</span>
                    </div>
                  </div>

                  <div className="mb-4">
                    <div className="w-full bg-slate-700 rounded-full h-2">
                      <div
                        className="bg-gradient-to-r from-emerald-500 to-cyan-500 h-2 rounded-full transition-all"
                        style={{ width: `${(inv.days_completed / inv.total_days) * 100}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex gap-2">
                    {inv.status === 'active' && canClaim && (
                      <button
                        onClick={() => claimDailyProfit(inv)}
                        disabled={reinvesting === inv.id}
                        className="flex-1 py-2 bg-emerald-500/20 text-emerald-400 rounded-lg hover:bg-emerald-500/30 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                      >
                        {reinvesting === inv.id ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <DollarSign className="w-4 h-4" />
                            Claim ${inv.daily_profit.toFixed(2)}
                          </>
                        )}
                      </button>
                    )}

                    {isCompleted && inv.status === 'active' && (
                      <>
                        <button
                          onClick={() => handleReinvest(inv)}
                          disabled={reinvesting === inv.id}
                          className="flex-1 py-2 bg-cyan-500/20 text-cyan-400 rounded-lg hover:bg-cyan-500/30 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <RefreshCcw className="w-4 h-4" />
                          Reinvest
                        </button>
                        <button
                          onClick={() => handleWithdrawInvestment(inv)}
                          disabled={reinvesting === inv.id}
                          className="flex-1 py-2 bg-emerald-500/20 text-emerald-400 rounded-lg hover:bg-emerald-500/30 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          <ArrowUpRight className="w-4 h-4" />
                          Withdraw
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
