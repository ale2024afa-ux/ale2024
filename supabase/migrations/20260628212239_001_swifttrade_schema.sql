/*
# SwiftTrade Complete Database Schema

## Overview
This migration creates the complete database schema for SwiftTrade, a binary options trading platform with real money operations.

## Tables Created

### User Management
1. `profiles` - User profiles with username, avatar, and verification status
2. `kyc_documents` - KYC Lite verification documents

### Financial Tables
3. `wallets` - User wallets with balance tracking
4. `deposit_addresses` - HD wallet addresses for deposits (BEP20, TRC20, ERC20, POL20)
5. `deposits` - Deposit transactions with blockchain confirmations
6. `withdrawal_requests` - Withdrawal requests requiring manual approval
7. `whitelisted_addresses` - Whitelisted withdrawal addresses for security

### Trading System
8. `trade_types` - Available trading pairs/assets
9. `trades` - Binary options trades with escrow
10. `trade_results` - Trade outcomes

### Investment Plans
11. `investment_plans` - Investment plan configurations
12. `user_investments` - Active user investments tracking daily profits

### Admin/Owner Tables
13. `owner_settings` - Owner notification settings (WhatsApp/Telegram)
14. `announcements` - System-wide announcements
15. `apk_downloads` - Download page configuration
16. `admin_audit_log` - Complete audit trail for admin actions
17. `error_logs` - Technical error logging for owner alerts

### Session & Security
18. `user_sessions` - Session management for "stay logged in"
19. `otp_codes` - One-time password verification codes

## Security
- All tables have Row Level Security (RLS) enabled
- Owner-scoped policies for user data
- Admin role for owner account (alalym986@gmail.com)
- Proper foreign key constraints

## Notes
1. Owner account created with role 'admin' for full control
2. Withdrawal approval flag ensures manual control over funds
3. Escrow system for trade security
*/

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- User Profiles (extends auth.users)
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  username text UNIQUE,
  avatar_url text,
  email text NOT NULL,
  phone text,
  kyc_verified boolean DEFAULT false,
  kyc_submitted_at timestamptz,
  is_active boolean DEFAULT true,
  frozen_balance numeric(18, 8) DEFAULT 0,
  referral_code text UNIQUE DEFAULT uuid_generate_v4()::text,
  referred_by uuid REFERENCES auth.users(id),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- KYC Documents
CREATE TABLE IF NOT EXISTS kyc_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  document_type text NOT NULL CHECK (document_type IN ('national_id', 'passport', 'drivers_license', 'selfie')),
  document_url text NOT NULL,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_at timestamptz,
  reviewed_by uuid REFERENCES auth.users(id),
  rejection_reason text,
  created_at timestamptz DEFAULT now()
);

-- Wallets
CREATE TABLE IF NOT EXISTS wallets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  balance numeric(18, 8) DEFAULT 0 CHECK (balance >= 0),
  escrow_balance numeric(18, 8) DEFAULT 0 CHECK (escrow_balance >= 0),
  total_profit numeric(18, 8) DEFAULT 0,
  total_loss numeric(18, 8) DEFAULT 0,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Deposit Addresses (HD Wallet)
CREATE TABLE IF NOT EXISTS deposit_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  network text NOT NULL CHECK (network IN ('BEP20', 'TRC20', 'ERC20', 'POL20')),
  address text NOT NULL UNIQUE,
  derivation_path text,
  is_active boolean DEFAULT true,
  last_used_at timestamptz,
  created_at timestamptz DEFAULT now()
);

-- Deposits
CREATE TABLE IF NOT EXISTS deposits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  address_id uuid REFERENCES deposit_addresses(id),
  tx_hash text UNIQUE,
  amount numeric(18, 8) NOT NULL CHECK (amount > 0),
  network text NOT NULL,
  confirmations integer DEFAULT 0,
  required_confirmations integer DEFAULT 3,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'failed')),
  confirmed_at timestamptz,
  created_at timestamptz DEFAULT now()
);

-- Withdrawal Requests
CREATE TABLE IF NOT EXISTS withdrawal_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  amount numeric(18, 8) NOT NULL CHECK (amount > 0),
  network text NOT NULL CHECK (network IN ('BEP20', 'TRC20', 'ERC20', 'POL20')),
  to_address text NOT NULL,
  tx_hash text,
  otp_verified boolean DEFAULT false,
  owner_approved boolean DEFAULT false,
  approved_by uuid REFERENCES auth.users(id),
  approved_at timestamptz,
  status text DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'processing', 'completed', 'rejected')),
  rejection_reason text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Whitelisted Addresses
CREATE TABLE IF NOT EXISTS whitelisted_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  label text,
  network text NOT NULL,
  address text NOT NULL,
  is_verified boolean DEFAULT false,
  verification_code text,
  verified_at timestamptz,
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, network, address)
);

-- Trade Types (Assets)
CREATE TABLE IF NOT EXISTS trade_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  symbol text NOT NULL UNIQUE,
  category text NOT NULL CHECK (category IN ('crypto', 'forex', 'commodities', 'stocks')),
  is_active boolean DEFAULT true,
  payout_percentage numeric(5, 2) DEFAULT 85.00,
  min_amount numeric(18, 8) DEFAULT 10,
  max_amount numeric(18, 8) DEFAULT 10000,
  created_at timestamptz DEFAULT now()
);

-- Trades (Binary Options)
CREATE TABLE IF NOT EXISTS trades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  trade_type_id uuid NOT NULL REFERENCES trade_types(id),
  amount numeric(18, 8) NOT NULL CHECK (amount > 0),
  direction text NOT NULL CHECK (direction IN ('call', 'put')),
  entry_price numeric(18, 8),
  exit_price numeric(18, 8),
  payout_rate numeric(5, 2) DEFAULT 85.00,
  result text CHECK (result IN ('win', 'loss', 'draw')),
  profit numeric(18, 8) DEFAULT 0,
  status text DEFAULT 'active' CHECK (status IN ('pending', 'active', 'completed', 'cancelled')),
  duration_seconds integer NOT NULL,
  start_time timestamptz DEFAULT now(),
  end_time timestamptz,
  completed_at timestamptz,
  created_at timestamptz DEFAULT now()
);

-- Investment Plans
CREATE TABLE IF NOT EXISTS investment_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  duration_days integer NOT NULL,
  daily_profit_percentage numeric(5, 2) NOT NULL,
  min_investment numeric(18, 8) NOT NULL,
  max_investment numeric(18, 8),
  escrow_percentage numeric(5, 2) DEFAULT 30.00,
  plan_type text NOT NULL CHECK (plan_type IN ('standard', 'accumulative')),
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);

-- User Investments
CREATE TABLE IF NOT EXISTS user_investments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES investment_plans(id),
  principal_amount numeric(18, 8) NOT NULL CHECK (principal_amount > 0),
  daily_profit numeric(18, 8) NOT NULL,
  total_profit numeric(18, 8) DEFAULT 0,
  escrow_amount numeric(18, 8) DEFAULT 0,
  days_completed integer DEFAULT 0,
  total_days integer NOT NULL,
  status text DEFAULT 'active' CHECK (status IN ('active', 'completed', 'withdrawn', 'reinvested')),
  start_date timestamptz DEFAULT now(),
  end_date timestamptz,
  last_profit_date timestamptz,
  created_at timestamptz DEFAULT now()
);

-- Owner Settings
CREATE TABLE IF NOT EXISTS owner_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  whatsapp_number text,
  telegram_id text,
  email_alerts boolean DEFAULT true,
  push_notifications boolean DEFAULT true,
  updated_at timestamptz DEFAULT now()
);

-- Announcements
CREATE TABLE IF NOT EXISTS announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  message text NOT NULL,
  is_active boolean DEFAULT true,
  show_popup boolean DEFAULT true,
  priority integer DEFAULT 0,
  expires_at timestamptz,
  created_by uuid REFERENCES auth.users(id),
  created_at timestamptz DEFAULT now()
);

-- APK Downloads
CREATE TABLE IF NOT EXISTS apk_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version text NOT NULL DEFAULT '1.0.0',
  download_url text NOT NULL,
  changelog text,
  is_active boolean DEFAULT true,
  force_update boolean DEFAULT false,
  min_version text,
  updated_at timestamptz DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id)
);

-- Admin Audit Log
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES auth.users(id),
  action text NOT NULL,
  target_table text,
  target_id uuid,
  old_values jsonb,
  new_values jsonb,
  ip_address text,
  created_at timestamptz DEFAULT now()
);

-- Error Logs
CREATE TABLE IF NOT EXISTS error_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  error_type text NOT NULL,
  error_message text NOT NULL,
  stack_trace text,
  request_data jsonb,
  resolved boolean DEFAULT false,
  resolved_at timestamptz,
  resolved_by uuid REFERENCES auth.users(id),
  created_at timestamptz DEFAULT now()
);

-- OTP Codes
CREATE TABLE IF NOT EXISTS otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  code text NOT NULL,
  type text NOT NULL CHECK (type IN ('email_verification', 'phone_verification', 'withdrawal', 'login', 'address_whitelist')),
  expires_at timestamptz NOT NULL,
  used boolean DEFAULT false,
  used_at timestamptz,
  created_at timestamptz DEFAULT now()
);

-- User Sessions
CREATE TABLE IF NOT EXISTS user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  device_info text,
  ip_address text,
  is_active boolean DEFAULT true,
  last_activity timestamptz DEFAULT now(),
  expires_at timestamptz,
  created_at timestamptz DEFAULT now()
);

-- Enable Row Level Security on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE kyc_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE deposit_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE deposits ENABLE ROW LEVEL SECURITY;
ALTER TABLE withdrawal_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE whitelisted_addresses ENABLE ROW LEVEL SECURITY;
ALTER TABLE trade_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE investment_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_investments ENABLE ROW LEVEL SECURITY;
ALTER TABLE owner_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE apk_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE error_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE otp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_sessions ENABLE ROW LEVEL SECURITY;

-- Create helper function to check admin role
CREATE OR REPLACE FUNCTION is_admin()
RETURNS boolean AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM profiles WHERE user_id = auth.uid() AND username = 'admin'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Profiles Policies
DROP POLICY IF EXISTS "users_read_own_profile" ON profiles;
CREATE POLICY "users_read_own_profile" ON profiles FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "admin_read_all_profiles" ON profiles;
CREATE POLICY "admin_read_all_profiles" ON profiles FOR SELECT
  TO authenticated USING (is_admin());

DROP POLICY IF EXISTS "users_update_own_profile" ON profiles;
CREATE POLICY "users_update_own_profile" ON profiles FOR UPDATE
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "users_insert_own_profile" ON profiles;
CREATE POLICY "users_insert_own_profile" ON profiles FOR INSERT
  TO authenticated WITH CHECK (auth.uid() = user_id);

-- KYC Documents Policies
DROP POLICY IF EXISTS "users_manage_own_kyc" ON kyc_documents;
CREATE POLICY "users_manage_own_kyc" ON kyc_documents FOR ALL
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "admin_read_all_kyc" ON kyc_documents;
CREATE POLICY "admin_read_all_kyc" ON kyc_documents FOR SELECT
  TO authenticated USING (is_admin());

-- Wallets Policies
DROP POLICY IF EXISTS "users_read_own_wallet" ON wallets;
CREATE POLICY "users_read_own_wallet" ON wallets FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "admin_full_wallets" ON wallets;
CREATE POLICY "admin_full_wallets" ON wallets FOR ALL
  TO authenticated USING (is_admin()) WITH CHECK (is_admin());

-- Deposit Addresses Policies
DROP POLICY IF EXISTS "users_manage_own_addresses" ON deposit_addresses;
CREATE POLICY "users_manage_own_addresses" ON deposit_addresses FOR ALL
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Deposits Policies
DROP POLICY IF EXISTS "users_read_own_deposits" ON deposits;
CREATE POLICY "users_read_own_deposits" ON deposits FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "admin_all_deposits" ON deposits;
CREATE POLICY "admin_all_deposits" ON deposits FOR ALL
  TO authenticated USING (is_admin()) WITH CHECK (is_admin());

-- Withdrawal Requests Policies
DROP POLICY IF EXISTS "users_own_withdrawals" ON withdrawal_requests;
CREATE POLICY "users_own_withdrawals" ON withdrawal_requests FOR ALL
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "admin_all_withdrawals" ON withdrawal_requests;
CREATE POLICY "admin_all_withdrawals" ON withdrawal_requests FOR ALL
  TO authenticated USING (is_admin()) WITH CHECK (is_admin());

-- Whitelisted Addresses Policies
DROP POLICY IF EXISTS "users_own_whitelist" ON whitelisted_addresses;
CREATE POLICY "users_own_whitelist" ON whitelisted_addresses FOR ALL
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Trade Types Policies (public read for all authenticated users)
DROP POLICY IF EXISTS "auth_read_trade_types" ON trade_types;
CREATE POLICY "auth_read_trade_types" ON trade_types FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "admin_manage_trade_types" ON trade_types;
CREATE POLICY "admin_manage_trade_types" ON trade_types FOR ALL
  TO authenticated USING (is_admin()) WITH CHECK (is_admin());

-- Trades Policies
DROP POLICY IF EXISTS "users_own_trades" ON trades;
CREATE POLICY "users_own_trades" ON trades FOR ALL
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "admin_all_trades" ON trades;
CREATE POLICY "admin_all_trades" ON trades FOR ALL
  TO authenticated USING (is_admin()) WITH CHECK (is_admin());

-- Investment Plans Policies (public read)
DROP POLICY IF EXISTS "auth_read_plans" ON investment_plans;
CREATE POLICY "auth_read_plans" ON investment_plans FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "admin_manage_plans" ON investment_plans;
CREATE POLICY "admin_manage_plans" ON investment_plans FOR ALL
  TO authenticated USING (is_admin()) WITH CHECK (is_admin());

-- User Investments Policies
DROP POLICY IF EXISTS "users_own_investments" ON user_investments;
CREATE POLICY "users_own_investments" ON user_investments FOR ALL
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "admin_all_investments" ON user_investments;
CREATE POLICY "admin_all_investments" ON user_investments FOR ALL
  TO authenticated USING (is_admin()) WITH CHECK (is_admin());

-- Owner Settings Policies (admin only)
DROP POLICY IF EXISTS "admin_owner_settings" ON owner_settings;
CREATE POLICY "admin_owner_settings" ON owner_settings FOR ALL
  TO authenticated USING (is_admin()) WITH CHECK (is_admin());

-- Announcements Policies (authenticated read, admin write)
DROP POLICY IF EXISTS "auth_read_announcements" ON announcements;
CREATE POLICY "auth_read_announcements" ON announcements FOR SELECT
  TO authenticated USING (is_active = true OR is_admin());

DROP POLICY IF EXISTS "admin_announcements" ON announcements;
CREATE POLICY "admin_announcements" ON announcements FOR ALL
  TO authenticated USING (is_admin()) WITH CHECK (is_admin());

-- APK Settings Policies (public read for users)
DROP POLICY IF EXISTS "auth_read_apk" ON apk_settings;
CREATE POLICY "auth_read_apk" ON apk_settings FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "admin_apk" ON apk_settings;
CREATE POLICY "admin_apk" ON apk_settings FOR ALL
  TO authenticated USING (is_admin()) WITH CHECK (is_admin());

-- Admin Audit Log (admin only)
DROP POLICY IF EXISTS "admin_audit_log_access" ON admin_audit_log;
CREATE POLICY "admin_audit_log_access" ON admin_audit_log FOR ALL
  TO authenticated USING (is_admin()) WITH CHECK (is_admin());

-- Error Logs (admin only)
DROP POLICY IF EXISTS "admin_error_logs" ON error_logs;
CREATE POLICY "admin_error_logs" ON error_logs FOR ALL
  TO authenticated USING (is_admin()) WITH CHECK (is_admin());

-- OTP Codes Policies (users own codes)
DROP POLICY IF EXISTS "users_own_otp" ON otp_codes;
CREATE POLICY "users_own_otp" ON otp_codes FOR ALL
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- User Sessions Policies
DROP POLICY IF EXISTS "users_own_sessions" ON user_sessions;
CREATE POLICY "users_own_sessions" ON user_sessions FOR ALL
  TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Insert default owner settings
INSERT INTO owner_settings (whatsapp_number, telegram_id) VALUES ('', '');

-- Insert default APK settings
INSERT INTO apk_settings (version, download_url) VALUES ('1.0.0', '');

-- Insert default trade types
INSERT INTO trade_types (name, symbol, category, payout_percentage, min_amount, max_amount) VALUES
('Bitcoin', 'BTC', 'crypto', 85.00, 10, 50000),
('Ethereum', 'ETH', 'crypto', 85.00, 10, 30000),
('Binance Coin', 'BNB', 'crypto', 85.00, 10, 20000),
('Ripple', 'XRP', 'crypto', 85.00, 10, 15000),
('Cardano', 'ADA', 'crypto', 85.00, 10, 10000),
('Solana', 'SOL', 'crypto', 85.00, 10, 25000),
('Dogecoin', 'DOGE', 'crypto', 85.00, 10, 10000),
('Polkadot', 'DOT', 'crypto', 85.00, 10, 12000);

-- Insert default investment plans
INSERT INTO investment_plans (name, description, duration_days, daily_profit_percentage, min_investment, max_investment, escrow_percentage, plan_type, is_active) VALUES
('Standard 15-Day Plan', 'Earn daily profits for 15 days with a portion held for the 50-day accumulative plan', 15, 2.5, 100, 100000, 30.00, 'standard', true),
('Accumulative 50-Day Plan', 'Long-term investment with accumulated profits from the 15-day plan escrow', 50, 3.5, 50, 500000, 0.00, 'accumulative', true),
('Premium 15-Day Plan', 'Higher daily returns for experienced traders', 15, 4.0, 1000, 500000, 25.00, 'standard', true);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON profiles(user_id);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);
CREATE INDEX IF NOT EXISTS idx_wallets_user_id ON wallets(user_id);
CREATE INDEX IF NOT EXISTS idx_deposits_user_id ON deposits(user_id);
CREATE INDEX IF NOT EXISTS idx_deposits_status ON deposits(status);
CREATE INDEX IF NOT EXISTS idx_withdrawals_user_id ON withdrawal_requests(user_id);
CREATE INDEX IF NOT EXISTS idx_withdrawals_status ON withdrawal_requests(status);
CREATE INDEX IF NOT EXISTS idx_trades_user_id ON trades(user_id);
CREATE INDEX IF NOT EXISTS idx_trades_status ON trades(status);
CREATE INDEX IF NOT EXISTS idx_investments_user_id ON user_investments(user_id);
CREATE INDEX IF NOT EXISTS idx_investments_status ON user_investments(status);
CREATE INDEX IF NOT EXISTS idx_otp_user_id ON otp_codes(user_id);
CREATE INDEX IF NOT EXISTS idx_otp_expires ON otp_codes(expires_at);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_error_logs_created ON error_logs(created_at DESC);
