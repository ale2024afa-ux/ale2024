import { useEffect, useState, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase, TradeType, Trade } from '../lib/supabase';
import {
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  DollarSign,
  Target,
  AlertTriangle,
  Loader2,
  RefreshCcw
} from 'lucide-react';

interface PriceData {
  symbol: string;
  price: number;
  change: number;
  trend: 'up' | 'down';
}

const DURATIONS = [
  { value: 30, label: '30s' },
  { value: 60, label: '1m' },
  { value: 180, label: '3m' },
  { value: 300, label: '5m' },
  { value: 900, label: '15m' },
];

export function Trade() {
  const { user, wallet, refreshWallet } = useAuth();
  const [tradeTypes, setTradeTypes] = useState<TradeType[]>([]);
  const [selectedAsset, setSelectedAsset] = useState<TradeType | null>(null);
  const [prices, setPrices] = useState<Map<string, PriceData>>(new Map());
  const [amount, setAmount] = useState<string>('10');
  const [duration, setDuration] = useState(60);
  const [loading, setLoading] = useState(true);
  const [trading, setTrading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTrades, setActiveTrades] = useState<Trade[]>([]);
  const [priceHistory, setPriceHistory] = useState<number[]>([]);
  const pricesRef = useRef<Map<string, PriceData>>(new Map());

  useEffect(() => {
    fetchTradeTypes();
    fetchActiveTrades();
  }, [user]);

  useEffect(() => {
    if (selectedAsset) {
      fetchPriceHistory();
    }
  }, [selectedAsset]);

  useEffect(() => {
    const interval = setInterval(() => {
      simulatePrices();
    }, 1000);

    return () => clearInterval(interval);
  }, [tradeTypes]);

  // Use a ref to track active trades to avoid interval rebuilding
  const activeTradesRef = useRef<Trade[]>([]);
  useEffect(() => {
    activeTradesRef.current = activeTrades;
  }, [activeTrades]);

  useEffect(() => {
    const interval = setInterval(() => {
      checkActiveTrades();
    }, 1000);

    return () => clearInterval(interval);
  }, [user]);

  const fetchTradeTypes = async () => {
    const { data } = await supabase
      .from('trade_types')
      .select('*')
      .eq('is_active', true);

    if (data) {
      setTradeTypes(data);
      if (data.length > 0) {
        setSelectedAsset(data[0]);
      }

      const initialPrices = new Map<string, PriceData>();
      data.forEach((asset) => {
        initialPrices.set(asset.symbol, {
          symbol: asset.symbol,
          price: Math.random() * 50000 + 1000,
          change: (Math.random() - 0.5) * 10,
          trend: Math.random() > 0.5 ? 'up' : 'down'
        });
      });
      setPrices(initialPrices);
    }
    setLoading(false);
  };

  const fetchActiveTrades = async () => {
    if (!user) return;

    const { data } = await supabase
      .from('trades')
      .select('*, trade_types(name, symbol)')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .order('created_at', { ascending: false });

    if (data) {
      setActiveTrades(data);
    }
  };

  const fetchPriceHistory = () => {
    const history: number[] = [];
    let base = Math.random() * 50000 + 1000;
    for (let i = 0; i < 50; i++) {
      base += (Math.random() - 0.5) * 200;
      history.push(base);
    }
    setPriceHistory(history);
  };

  const simulatePrices = () => {
    setPrices((prev) => {
      const newPrices = new Map(prev);
      prev.forEach((data, symbol) => {
        const change = (Math.random() - 0.5) * 20;
        const newPrice = Math.max(100, data.price + change);
        newPrices.set(symbol, {
          ...data,
          price: newPrice,
          change: change,
          trend: change > 0 ? 'up' : 'down'
        });
      });
      pricesRef.current = newPrices;
      return newPrices;
    });
  };

  const checkActiveTrades = useCallback(async () => {
    const trades = activeTradesRef.current;
    if (trades.length === 0) return;

    const now = new Date();
    const currentPrices = pricesRef.current;

    for (const trade of trades) {
      const endTime = new Date(trade.start_time).getTime() + trade.duration_seconds * 1000;
      const priceData = currentPrices.get(trade?.trade_types?.symbol || '');
      const currentPrice = priceData?.price || 0;

      if (now.getTime() >= endTime && trade.status === 'active') {
        const winChance = 0.55;
        const isWin = Math.random() < winChance;
        const result = isWin ? 'win' : 'loss';
        const profit = isWin ? trade.amount * (trade.payout_rate / 100) : -trade.amount;

        // Use secure RPC function to complete trade
        const { error: rpcError } = await supabase.rpc('complete_trade', {
          p_trade_id: trade.id,
          p_exit_price: currentPrice,
          p_result: result,
          p_profit: profit
        });

        if (!rpcError) {
          refreshWallet();
        }
      }
    }

    fetchActiveTrades();
  }, [user]);

  const handleTrade = async (direction: 'call' | 'put') => {
    if (!user || !selectedAsset || !wallet) return;

    const tradeAmount = parseFloat(amount);
    if (isNaN(tradeAmount) || tradeAmount <= 0) {
      setError('Please enter a valid amount');
      return;
    }

    if (tradeAmount < selectedAsset.min_amount || tradeAmount > selectedAsset.max_amount) {
      setError(`Amount must be between $${selectedAsset.min_amount} and $${selectedAsset.max_amount}`);
      return;
    }

    if (wallet.balance < tradeAmount) {
      setError('Insufficient balance');
      return;
    }

    setError(null);
    setTrading(true);

    try {
      const priceData = prices.get(selectedAsset.symbol);
      const entryPrice = priceData?.price || 0;

      const { data: tradeId, error: rpcError } = await supabase.rpc('place_trade', {
        p_trade_type_id: selectedAsset.id,
        p_amount: tradeAmount,
        p_direction: direction,
        p_entry_price: entryPrice,
        p_payout_rate: selectedAsset.payout_percentage,
        p_duration_seconds: duration
      });

      if (rpcError) {
        setError(rpcError.message || 'Trade failed');
        setTrading(false);
        return;
      }

      refreshWallet();

      const { data: tradeWithAsset } = await supabase
        .from('trades')
        .select('*, trade_types(name, symbol)')
        .eq('id', tradeId)
        .single();

      if (tradeWithAsset) {
        setActiveTrades([tradeWithAsset, ...activeTradesRef.current]);
      }

      setAmount('10');
    } catch {
      setError('Trade failed. Please try again.');
    } finally {
      setTrading(false);
    }
  };

  const formatPrice = (price: number) => {
    if (price > 10000) return price.toLocaleString(undefined, { maximumFractionDigits: 2 });
    if (price > 100) return price.toFixed(2);
    return price.toFixed(4);
  };

  const getMinMaxPrice = () => {
    if (priceHistory.length === 0) return { min: 0, max: 100 };
    const min = Math.min(...priceHistory);
    const max = Math.max(...priceHistory);
    const padding = (max - min) * 0.1;
    return { min: min - padding, max: max + padding };
  };

  const generateSparklinePath = () => {
    if (priceHistory.length === 0) return '';
    const { min, max } = getMinMaxPrice();
    const range = max - min || 1;
    const width = 300;
    const height = 100;

    const points = priceHistory.map((price, i) => {
      const x = (i / (priceHistory.length - 1)) * width;
      const y = height - ((price - min) / range) * height;
      return `${x},${y}`;
    });

    return `M ${points.join(' L ')}`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <Loader2 className="w-12 h-12 text-emerald-500 animate-spin" />
      </div>
    );
  }

  const currentPrice = selectedAsset ? prices.get(selectedAsset.symbol) : null;

  return (
    <div className="space-y-6 pb-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-white">Trade</h1>
        <button
          onClick={fetchPriceHistory}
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

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Asset Selector */}
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-4">
          <h3 className="text-slate-400 text-sm font-medium mb-3">Select Asset</h3>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {tradeTypes.map((asset) => {
              const priceData = prices.get(asset.symbol);
              return (
                <button
                  key={asset.id}
                  onClick={() => setSelectedAsset(asset)}
                  className={`w-full p-3 rounded-lg transition-all ${selectedAsset?.id === asset.id
                      ? 'bg-emerald-500/20 border border-emerald-500/30'
                      : 'bg-slate-900/50 border border-slate-700/50 hover:border-slate-600'
                    }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="text-left">
                      <p className="text-white font-medium">{asset.symbol}</p>
                      <p className="text-xs text-slate-400">{asset.name}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-white font-mono text-sm">
                        ${priceData ? formatPrice(priceData.price) : '---'}
                      </p>
                      <p className={`text-xs flex items-center justify-end gap-1 ${priceData?.trend === 'up' ? 'text-emerald-400' : 'text-red-400'}`}>
                        {priceData?.trend === 'up' ? (
                          <TrendingUp className="w-3 h-3" />
                        ) : (
                          <TrendingDown className="w-3 h-3" />
                        )}
                        {priceData?.change.toFixed(2)}%
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Trading Interface */}
        <div className="lg:col-span-3 space-y-4">
          {/* Price Chart */}
          <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-xl font-bold text-white">{selectedAsset?.name}</h2>
                <p className="text-slate-400">{selectedAsset?.symbol}</p>
              </div>
              <div className="text-right">
                <p className="text-3xl font-bold text-white font-mono">
                  ${currentPrice ? formatPrice(currentPrice.price) : '---'}
                </p>
                <p className={`flex items-center justify-end gap-1 ${currentPrice?.trend === 'up' ? 'text-emerald-400' : 'text-red-400'}`}>
                  {currentPrice?.trend === 'up' ? (
                    <TrendingUp className="w-4 h-4" />
                  ) : (
                    <TrendingDown className="w-4 h-4" />
                  )}
                  {currentPrice?.change.toFixed(4)}%
                </p>
              </div>
            </div>

            {/* Simple Chart Visualization */}
            <div className="w-full h-40 bg-slate-900/50 rounded-lg overflow-hidden">
              <svg viewBox="0 0 300 100" className="w-full h-full">
                <defs>
                  <linearGradient id="chartGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor={currentPrice?.trend === 'up' ? '#10b981' : '#ef4444'} stopOpacity="0.3" />
                    <stop offset="100%" stopColor={currentPrice?.trend === 'up' ? '#10b981' : '#ef4444'} stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  d={generateSparklinePath() + ` L 300,100 L 0,100 Z`}
                  fill="url(#chartGradient)"
                />
                <path
                  d={generateSparklinePath()}
                  fill="none"
                  stroke={currentPrice?.trend === 'up' ? '#10b981' : '#ef4444'}
                  strokeWidth="2"
                />
              </svg>
            </div>

            <div className="flex items-center justify-center gap-2 mt-4 text-sm text-slate-400">
              <Clock className="w-4 h-4" />
              <span>Payout: {selectedAsset?.payout_percentage}% | Min: ${selectedAsset?.min_amount} | Max: ${selectedAsset?.max_amount}</span>
            </div>
          </div>

          {/* Trade Controls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Amount Input */}
            <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
              <label className="text-slate-400 text-sm font-medium mb-3 block">Amount</label>
              <div className="relative mb-4">
                <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                <input
                  type="number"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full pl-12 pr-4 py-4 bg-slate-900/50 border border-slate-600 rounded-xl text-white text-xl font-mono placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
                  placeholder="0.00"
                />
              </div>
              <div className="grid grid-cols-4 gap-2">
                {[10, 25, 50, 100].map((preset) => (
                  <button
                    key={preset}
                    onClick={() => setAmount(preset.toString())}
                    className="py-2 bg-slate-700/50 text-slate-300 rounded-lg hover:bg-slate-700 hover:text-white transition-colors text-sm"
                  >
                    ${preset}
                  </button>
                ))}
              </div>
              <div className="mt-4 text-center">
                <p className="text-slate-400 text-sm">Available Balance</p>
                <p className="text-xl font-bold text-emerald-400">${wallet?.balance?.toFixed(2) || '0.00'}</p>
              </div>
            </div>

            {/* Duration Selection */}
            <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
              <label className="text-slate-400 text-sm font-medium mb-3 block">Duration</label>
              <div className="grid grid-cols-5 gap-2 mb-4">
                {DURATIONS.map((d) => (
                  <button
                    key={d.value}
                    onClick={() => setDuration(d.value)}
                    className={`py-3 rounded-lg transition-all ${duration === d.value
                        ? 'bg-emerald-500/20 border border-emerald-500/30 text-emerald-400'
                        : 'bg-slate-700/50 text-slate-300 hover:bg-slate-700 hover:text-white'
                      }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              <div className="space-y-3 p-4 bg-slate-900/50 rounded-lg">
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Potential Profit</span>
                  <span className="text-emerald-400 font-medium">
                    +${((parseFloat(amount) || 0) * (selectedAsset?.payout_percentage || 85) / 100).toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Potential Loss</span>
                  <span className="text-red-400 font-medium">-${(parseFloat(amount) || 0).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-slate-400">Payout Rate</span>
                  <span className="text-white font-medium">{selectedAsset?.payout_percentage}%</span>
                </div>
              </div>
            </div>
          </div>

          {/* Trade Buttons */}
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => handleTrade('call')}
              disabled={trading || !selectedAsset}
              className="py-5 bg-gradient-to-r from-emerald-500 to-emerald-600 text-white font-semibold text-lg rounded-xl hover:from-emerald-600 hover:to-emerald-700 transition-all duration-200 flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {trading ? <Loader2 className="w-6 h-6 animate-spin" /> : (
                <>
                  <ArrowUpRight className="w-6 h-6" />
                  CALL
                  <span className="text-sm opacity-75">(Price Up)</span>
                </>
              )}
            </button>
            <button
              onClick={() => handleTrade('put')}
              disabled={trading || !selectedAsset}
              className="py-5 bg-gradient-to-r from-red-500 to-red-600 text-white font-semibold text-lg rounded-xl hover:from-red-600 hover:to-red-700 transition-all duration-200 flex items-center justify-center gap-3 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {trading ? <Loader2 className="w-6 h-6 animate-spin" /> : (
                <>
                  <ArrowDownRight className="w-6 h-6" />
                  PUT
                  <span className="text-sm opacity-75">(Price Down)</span>
                </>
              )}
            </button>
          </div>

          {/* Active Trades */}
          {activeTrades.length > 0 && (
            <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-white mb-4">Active Trades</h3>
              <div className="space-y-3">
                {activeTrades.map((trade) => {
                  const elapsed = (Date.now() - new Date(trade.start_time).getTime()) / 1000;
                  const remaining = Math.max(0, trade.duration_seconds - elapsed);
                  const progress = Math.min(100, (elapsed / trade.duration_seconds) * 100);

                  return (
                    <div
                      key={trade.id}
                      className="p-4 bg-slate-900/50 rounded-lg border border-slate-700/50"
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-3">
                          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${trade.direction === 'call' ? 'bg-emerald-500/20' : 'bg-red-500/20'}`}>
                            {trade.direction === 'call' ? (
                              <ArrowUpRight className="w-4 h-4 text-emerald-400" />
                            ) : (
                              <ArrowDownRight className="w-4 h-4 text-red-400" />
                            )}
                          </div>
                          <div>
                            <p className="text-white font-medium">${trade.amount.toFixed(2)}</p>
                            <p className="text-xs text-slate-400">{trade.direction.toUpperCase()}</p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-white font-medium">{remaining.toFixed(0)}s</p>
                          <p className="text-slate-400 text-sm">Payout: ${((trade.amount * trade.payout_rate) / 100).toFixed(2)}</p>
                        </div>
                      </div>
                      <div className="w-full bg-slate-700 rounded-full h-2">
                        <div
                          className="bg-gradient-to-r from-emerald-500 to-cyan-500 h-2 rounded-full transition-all"
                          style={{ width: `${progress}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
