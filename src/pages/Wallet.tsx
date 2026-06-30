import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { supabase, DepositAddress, Deposit, WithdrawalRequest, WhitelistedAddress } from '../lib/supabase';
import { secureApi } from '../lib/secureApi';
import {
  Wallet,
  ArrowDownToLine,
  ArrowUpFromLine,
  Copy,
  CheckCircle,
  AlertTriangle,
  Loader2,
  Shield,
  Clock,
  DollarSign,
  Link2,
  Trash2,
  Plus,
  Lock
} from 'lucide-react';

const NETWORKS = ['BEP20', 'TRC20', 'ERC20', 'POL20'] as const;

export function WalletPage() {
  const { user, wallet, refreshWallet, profile } = useAuth();
  const [activeTab, setActiveTab] = useState<'deposit' | 'withdraw' | 'history' | 'addresses'>('deposit');
  const [depositAddresses, setDepositAddresses] = useState<DepositAddress[]>([]);
  const [selectedNetwork, setSelectedNetwork] = useState<string>('BEP20');
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [whitelistedAddresses, setWhitelistedAddresses] = useState<WhitelistedAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Withdrawal form state
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawNetwork, setWithdrawNetwork] = useState('BEP20');
  const [withdrawAddress, setWithdrawAddress] = useState('');
  const [withdrawOTP, setWithdrawOTP] = useState('');
  const [withdrawOTPRequired, setWithdrawOTPRequired] = useState(false);
  const [withdrawOTPCode, setWithdrawOTPCode] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);

  // Add address form state
  const [newAddressLabel, setNewLabelAddress] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newNetwork, setNewNetwork] = useState('BEP20');
  const [addingAddress, setAddingAddress] = useState(false);

  useEffect(() => {
    if (user) {
      fetchData();
    }
  }, [user]);

  const fetchData = async () => {
    if (!user) return;

    setLoading(true);

    const { data: addresses } = await supabase
      .from('deposit_addresses')
      .select('*')
      .eq('user_id', user.id)
      .eq('is_active', true);

    if (addresses && addresses.length === 0) {
      for (const network of NETWORKS) {
        const address = generateDemoAddress(network);
        await supabase.from('deposit_addresses').insert({
          user_id: user.id,
          network,
          address,
          is_active: true
        });
      }

      const { data: newAddresses } = await supabase
        .from('deposit_addresses')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_active', true);
      setDepositAddresses(newAddresses || []);
    } else {
      setDepositAddresses(addresses || []);
    }

    const { data: deps } = await supabase
      .from('deposits')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(10);

    const { data: withds } = await supabase
      .from('withdrawal_requests')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(10);

    const { data: whiteList } = await supabase
      .from('whitelisted_addresses')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    setDeposits(deps || []);
    setWithdrawals(withds || []);
    setWhitelistedAddresses(whiteList || []);

    setLoading(false);
  };

  const generateDemoAddress = (network: string): string => {
    const prefix: Record<string, string> = {
      BEP20: '0x',
      ERC20: '0x',
      TRC20: 'T',
      POL20: '0x'
    };
    const chars = '0123456789abcdefABCDEF';
    let address = prefix[network] || '0x';
    for (let i = 0; i < 40; i++) {
      address += chars[Math.floor(Math.random() * chars.length)];
    }
    return address;
  };

  const copyToClipboard = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(text);
    setTimeout(() => setCopied(null), 2000);
  };

  const handleWithdraw = async () => {
    if (!user || !wallet) return;

    const amount = parseFloat(withdrawAmount);
    if (isNaN(amount) || amount <= 0) {
      setError('Please enter a valid amount');
      return;
    }

    if (amount > wallet.balance) {
      setError('Insufficient balance');
      return;
    }

    if (!withdrawAddress) {
      setError('Please enter a withdrawal address');
      return;
    }

    if (!profile?.kyc_verified) {
      setError('Please complete KYC verification to enable withdrawals');
      return;
    }

    if (withdrawOTPRequired) {
      if (!withdrawOTP) {
        setError('Please enter the verification code');
        return;
      }

      const { data: otpData } = await supabase
        .from('otp_codes')
        .select('*')
        .eq('user_id', user.id)
        .eq('code', withdrawOTP)
        .eq('type', 'withdrawal')
        .eq('used', false)
        .gt('expires_at', new Date().toISOString())
        .maybeSingle();

      if (!otpData) {
        setError('Invalid or expired verification code');
        return;
      }

      await supabase.from('otp_codes').update({ used: true }).eq('id', otpData.id);

      await supabase.from('withdrawal_requests').insert({
        user_id: user.id,
        amount,
        network: withdrawNetwork,
        to_address: withdrawAddress,
        otp_verified: true
      });

      await supabase.from('wallets').update({
        balance: wallet.balance - amount
      }).eq('user_id', user.id);

      setSuccess('Withdrawal request submitted. You will receive your funds within 1-12 hours.');
      setWithdrawAmount('');
      setWithdrawAddress('');
      setWithdrawOTP('');
      setWithdrawOTPRequired(false);
      setWithdrawOTPCode(null);
      setWithdrawing(false);
      refreshWallet();
      fetchData();
      return;
    }

    setWithdrawing(true);
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();

    await supabase.from('otp_codes').insert({
      user_id: user.id,
      code: otpCode,
      type: 'withdrawal',
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString()
    });

    setWithdrawOTPCode(otpCode);
    setWithdrawOTPRequired(true);
    setWithdrawing(false);
    setSuccess(`Verification code sent. For demo: ${otpCode}`);
    setError(null);
  };

  const handleAddAddress = async () => {
    if (!user || !newAddress) return;

    setAddingAddress(true);

    const { error } = await supabase.from('whitelisted_addresses').insert({
      user_id: user.id,
      label: newAddressLabel || null,
      network: newNetwork,
      address: newAddress
    });

    if (error) {
      setError(error.message);
    } else {
      setSuccess('Address added successfully');
      setNewAddress('');
      setNewLabelAddress('');
      fetchData();
    }

    setAddingAddress(false);
  };

  const handleDeleteAddress = async (id: string) => {
    await supabase.from('whitelisted_addresses').delete().eq('id', id);
    fetchData();
    setSuccess('Address removed');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-96">
        <Loader2 className="w-12 h-12 text-emerald-500 animate-spin" />
      </div>
    );
  }

  const selectedAddress = depositAddresses.find(a => a.network === selectedNetwork);

  return (
    <div className="space-y-6 pb-8">
      <h1 className="text-2xl font-bold text-white">Wallet</h1>

      {/* Balance Card */}
      <div className="bg-gradient-to-r from-emerald-500/20 via-cyan-500/20 to-emerald-500/20 rounded-2xl border border-emerald-500/20 p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <p className="text-slate-400 text-sm mb-1">Available Balance</p>
            <p className="text-3xl font-bold text-white">${wallet?.balance?.toFixed(2) || '0.00'}</p>
          </div>
          <div>
            <p className="text-slate-400 text-sm mb-1">In Escrow</p>
            <p className="text-3xl font-bold text-amber-400">${wallet?.escrow_balance?.toFixed(2) || '0.00'}</p>
          </div>
          <div>
            <p className="text-slate-400 text-sm mb-1">Net Profit</p>
            <p className={`text-3xl font-bold ${(wallet?.total_profit || 0) - (wallet?.total_loss || 0) >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
              ${((wallet?.total_profit || 0) - (wallet?.total_loss || 0)).toFixed(2)}
            </p>
          </div>
        </div>
      </div>

      {/* Error/Success Messages */}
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

      {/* KYC Warning */}
      {!profile?.kyc_verified && (
        <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center gap-3">
          <Shield className="w-5 h-5 text-amber-400" />
          <p className="text-amber-300">Complete KYC verification to enable withdrawals</p>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {[
          { id: 'deposit', label: 'Deposit', icon: ArrowDownToLine },
          { id: 'withdraw', label: 'Withdraw', icon: ArrowUpFromLine },
          { id: 'history', label: 'History', icon: Clock },
          { id: 'addresses', label: 'Addresses', icon: Link2 }
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id as any);
              setError(null);
              setSuccess(null);
            }}
            className={`flex items-center gap-2 px-4 py-3 rounded-xl transition-all whitespace-nowrap ${activeTab === tab.id
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                : 'bg-slate-800/50 text-slate-400 hover:text-white border border-slate-700/50'
              }`}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Deposit Tab */}
      {activeTab === 'deposit' && (
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-white mb-6">Deposit Funds</h2>

          <p className="text-slate-400 text-sm mb-6">
            Send funds to your unique deposit address. Funds will be credited after required confirmations.
          </p>

          {/* Network Selection */}
          <div className="flex flex-wrap gap-2 mb-6">
            {NETWORKS.map((network) => (
              <button
                key={network}
                onClick={() => setSelectedNetwork(network)}
                className={`px-4 py-2 rounded-lg transition-all ${selectedNetwork === network
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : 'bg-slate-900/50 text-slate-400 border border-slate-700 hover:border-slate-600'
                  }`}
              >
                {network}
              </button>
            ))}
          </div>

          {selectedAddress && (
            <div className="bg-slate-900/50 rounded-xl p-6 border border-slate-700">
              <p className="text-slate-400 text-sm mb-2">Your {selectedNetwork} Deposit Address</p>
              <div className="flex items-center gap-3 mb-4">
                <code className="flex-1 text-emerald-400 font-mono text-sm break-all">
                  {selectedAddress.address}
                </code>
                <button
                  onClick={() => copyToClipboard(selectedAddress.address)}
                  className="p-2 bg-slate-700 hover:bg-slate-600 rounded-lg transition-colors"
                >
                  {copied === selectedAddress.address ? (
                    <CheckCircle className="w-5 h-5 text-emerald-400" />
                  ) : (
                    <Copy className="w-5 h-5 text-slate-400" />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-4 text-sm text-slate-400">
                <div className="flex items-center gap-1">
                  <Clock className="w-4 h-4" />
                  <span>3 confirmations required</span>
                </div>
                <div className="flex items-center gap-1">
                  <DollarSign className="w-4 h-4" />
                  <span>Min deposit: $10</span>
                </div>
              </div>
            </div>
          )}

          {/* Secure Demo Deposit - Uses Server-Side Validation */}
          <div className="mt-6 p-4 bg-emerald-500/10 border border-emerald-500/30 rounded-xl">
            <div className="flex items-start gap-3 mb-4">
              <Lock className="w-5 h-5 text-emerald-400 mt-0.5" />
              <div>
                <p className="text-emerald-300 text-sm font-medium">Secure Demo Deposit</p>
                <p className="text-slate-400 text-xs mt-1">
                  Amount validated server-side. No client manipulation possible.
                </p>
              </div>
            </div>
            <button
              onClick={async () => {
                if (!user) return;

                // Amount is generated AND validated on server-side!
                // Client cannot manipulate the amount
                const result = await secureApi.deposit(
                  0, // Server generates random amount for demo
                  selectedNetwork,
                  'demo_' + Date.now()
                );

                if (result.error) {
                  setError(result.error);
                } else if (result.status === 'confirmed') {
                  refreshWallet();
                  fetchData();
                  setSuccess('Deposit processed securely through server validation');
                } else if (result.status === 'pending_review') {
                  setSuccess('Large deposit submitted for admin review');
                }
              }}
              className="px-4 py-2 bg-emerald-500/20 text-emerald-400 rounded-lg hover:bg-emerald-500/30 transition-colors flex items-center gap-2"
            >
              <Shield className="w-4 h-4" />
              Secure Demo Deposit
            </button>
          </div>
        </div>
      )}

      {/* Withdraw Tab */}
      {activeTab === 'withdraw' && (
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-white mb-6">Withdraw Funds</h2>

          {!withdrawOTPRequired ? (
            <div className="space-y-6">
              <div>
                <label className="text-slate-400 text-sm mb-2 block">Amount</label>
                <div className="relative">
                  <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                  <input
                    type="number"
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    className="w-full pl-12 pr-4 py-4 bg-slate-900/50 border border-slate-600 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                    placeholder="0.00"
                    disabled={!profile?.kyc_verified}
                  />
                </div>
                <p className="text-slate-500 text-sm mt-2">
                  Available: ${wallet?.balance?.toFixed(2) || '0.00'}
                </p>
              </div>

              <div>
                <label className="text-slate-400 text-sm mb-2 block">Network</label>
                <div className="flex flex-wrap gap-2">
                  {NETWORKS.map((network) => (
                    <button
                      key={network}
                      onClick={() => setWithdrawNetwork(network)}
                      className={`px-4 py-2 rounded-lg transition-all ${withdrawNetwork === network
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : 'bg-slate-900/50 text-slate-400 border border-slate-700 hover:border-slate-600'
                        }`}
                    >
                      {network}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-slate-400 text-sm mb-2 block">Withdrawal Address</label>
                <input
                  type="text"
                  value={withdrawAddress}
                  onChange={(e) => setWithdrawAddress(e.target.value)}
                  className="w-full px-4 py-4 bg-slate-900/50 border border-slate-600 rounded-xl text-white font-mono placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                  placeholder="Enter your wallet address"
                  disabled={!profile?.kyc_verified}
                />
                {whitelistedAddresses.length > 0 && (
                  <div className="mt-3">
                    <p className="text-slate-400 text-xs mb-2">Whitelisted Addresses</p>
                    <div className="flex flex-wrap gap-2">
                      {whitelistedAddresses.map((addr) => (
                        <button
                          key={addr.id}
                          onClick={() => setWithdrawAddress(addr.address)}
                          className="px-3 py-1.5 bg-slate-700/50 text-slate-300 rounded-lg text-xs hover:bg-slate-700 transition-colors"
                        >
                          {addr.label || addr.address.slice(0, 8)}... ({addr.network})
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <button
                onClick={handleWithdraw}
                disabled={withdrawing || !profile?.kyc_verified}
                className="w-full py-4 bg-gradient-to-r from-emerald-500 to-cyan-500 text-white font-semibold rounded-xl hover:from-emerald-600 hover:to-cyan-600 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {withdrawing ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <ArrowUpFromLine className="w-5 h-5" />
                    Request Withdrawal
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-slate-400 text-sm">
                Enter the verification code sent to your email
              </p>
              <p className="text-emerald-400 text-sm font-mono">Demo Code: {withdrawOTPCode}</p>

              <input
                type="text"
                value={withdrawOTP}
                onChange={(e) => setWithdrawOTP(e.target.value.replace(/\D/g, '').slice(0, 6))}
                maxLength={6}
                className="w-full px-4 py-4 bg-slate-900/50 border border-slate-600 rounded-xl text-white text-center text-2xl tracking-widest placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                placeholder="000000"
              />

              <div className="flex gap-4">
                <button
                  onClick={() => {
                    setWithdrawOTPRequired(false);
                    setWithdrawOTPCode(null);
                    setError(null);
                  }}
                  className="flex-1 py-3 bg-slate-700 text-white rounded-xl hover:bg-slate-600 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleWithdraw}
                  disabled={withdrawing || withdrawOTP.length !== 6}
                  className="flex-1 py-3 bg-gradient-to-r from-emerald-500 to-cyan-500 text-white font-semibold rounded-xl hover:from-emerald-600 hover:to-cyan-600 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {withdrawing ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Verify & Withdraw'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* History Tab */}
      {activeTab === 'history' && (
        <div className="space-y-6">
          {/* Deposits */}
          <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
            <h3 className="text-lg font-semibold text-white mb-4">Recent Deposits</h3>
            {deposits.length === 0 ? (
              <p className="text-slate-400 text-center py-8">No deposits yet</p>
            ) : (
              <div className="space-y-3">
                {deposits.map((deposit) => (
                  <div key={deposit.id} className="flex items-center justify-between p-4 bg-slate-900/50 rounded-lg border border-slate-700/50">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-emerald-500/20 rounded-lg flex items-center justify-center">
                        <ArrowDownToLine className="w-5 h-5 text-emerald-400" />
                      </div>
                      <div>
                        <p className="text-white font-medium">${deposit.amount.toFixed(2)}</p>
                        <p className="text-xs text-slate-400">{deposit.network} | {new Date(deposit.created_at).toLocaleDateString()}</p>
                      </div>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-sm ${deposit.status === 'confirmed' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'}`}>
                      {deposit.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Withdrawals */}
          <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
            <h3 className="text-lg font-semibold text-white mb-4">Recent Withdrawals</h3>
            {withdrawals.length === 0 ? (
              <p className="text-slate-400 text-center py-8">No withdrawals yet</p>
            ) : (
              <div className="space-y-3">
                {withdrawals.map((withdrawal) => (
                  <div key={withdrawal.id} className="flex items-center justify-between p-4 bg-slate-900/50 rounded-lg border border-slate-700/50">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-cyan-500/20 rounded-lg flex items-center justify-center">
                        <ArrowUpFromLine className="w-5 h-5 text-cyan-400" />
                      </div>
                      <div>
                        <p className="text-white font-medium">${withdrawal.amount.toFixed(2)}</p>
                        <p className="text-xs text-slate-400">{withdrawal.network} | {new Date(withdrawal.created_at).toLocaleDateString()}</p>
                      </div>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-sm ${withdrawal.status === 'completed' ? 'bg-emerald-500/20 text-emerald-400' :
                        withdrawal.status === 'approved' ? 'bg-emerald-500/20 text-emerald-400' :
                          withdrawal.status === 'pending' ? 'bg-amber-500/20 text-amber-400' :
                            withdrawal.status === 'rejected' ? 'bg-red-500/20 text-red-400' :
                              'bg-slate-500/20 text-slate-400'
                      }`}>
                      {withdrawal.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Addresses Tab */}
      {activeTab === 'addresses' && (
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-xl p-6">
          <h3 className="text-lg font-semibold text-white mb-6">Whitelisted Addresses</h3>

          {/* Add New Address Form */}
          <div className="flex flex-col md:flex-row gap-4 mb-6 p-4 bg-slate-900/50 rounded-lg border border-slate-700/50">
            <input
              type="text"
              value={newAddressLabel}
              onChange={(e) => setNewLabelAddress(e.target.value)}
              className="px-4 py-3 bg-slate-800 border border-slate-600 rounded-lg text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 flex-1"
              placeholder="Label (optional)"
            />
            <div className="flex gap-2">
              {NETWORKS.map((network) => (
                <button
                  key={network}
                  onClick={() => setNewNetwork(network)}
                  className={`px-3 py-2 rounded-lg transition-all text-sm ${newNetwork === network
                      ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                      : 'bg-slate-700/50 text-slate-400 hover:text-white'
                    }`}
                >
                  {network}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value)}
              className="px-4 py-3 bg-slate-800 border border-slate-600 rounded-lg text-white font-mono placeholder-slate-500 focus:outline-none focus:border-emerald-500 flex-1 min-w-0"
              placeholder="Wallet address"
            />
            <button
              onClick={handleAddAddress}
              disabled={addingAddress || !newAddress}
              className="px-4 py-3 bg-emerald-500/20 text-emerald-400 rounded-lg hover:bg-emerald-500/30 transition-colors flex items-center gap-2 disabled:opacity-50"
            >
              {addingAddress ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" />}
              Add
            </button>
          </div>

          {whitelistedAddresses.length === 0 ? (
            <p className="text-slate-400 text-center py-8">No whitelisted addresses yet</p>
          ) : (
            <div className="space-y-3">
              {whitelistedAddresses.map((addr) => (
                <div key={addr.id} className="flex items-center justify-between p-4 bg-slate-900/50 rounded-lg border border-slate-700/50">
                  <div className="flex items-center gap-3">
                    <Shield className={`w-5 h-5 ${addr.is_verified ? 'text-emerald-400' : 'text-amber-400'}`} />
                    <div>
                      <p className="text-white font-medium">{addr.label || 'No label'}</p>
                      <p className="text-xs text-slate-400 font-mono">{addr.address}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="px-2 py-1 bg-slate-700 text-slate-300 rounded text-xs">{addr.network}</span>
                    <button
                      onClick={() => handleDeleteAddress(addr.id)}
                      className="p-2 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
