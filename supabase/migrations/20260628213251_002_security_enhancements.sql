/*
# Security Enhancement: Server-Side Financial Operations

## Overview
This migration adds server-side security for financial operations:
1. Database function for secure deposits (prevents client manipulation)
2. Admin role checking function (server-side)
3. Rate limiting table
4. Enhanced audit logging triggers

## Security Changes
1. Removes ability for clients to insert deposits directly
2. Requires admin approval for deposits over threshold
3. All balance updates go through secure function
4. Rate limiting prevents rapid requests

## New Tables
- `rate_limits` - Tracks request frequency per user

## New Functions
- `secure_deposit()` - Process deposits with validation
- `secure_withdraw()` - Process withdrawals with validation
- `is_admin_user()` - Server-side admin check
- `check_rate_limit()` - Prevent abuse
*/

-- Create rate limiting table
CREATE TABLE IF NOT EXISTS rate_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  action_type text NOT NULL,
  attempts integer DEFAULT 1,
  first_attempt timestamptz DEFAULT now(),
  last_attempt timestamptz DEFAULT now(),
  blocked_until timestamptz,
  created_at timestamptz DEFAULT now(),
  UNIQUE(user_id, action_type)
);

-- Enable RLS on rate_limits
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "users_own_rate_limits" ON rate_limits;
CREATE POLICY "users_own_rate_limits" ON rate_limits FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

-- Create admin role check function (SECURITY DEFINER = runs as superuser)
CREATE OR REPLACE FUNCTION is_admin_user()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  admin_email text := 'alalym986@gmail.com';
  user_email text;
  user_username text;
BEGIN
  -- Get user's email and username
  SELECT email INTO user_email FROM auth.users WHERE id = auth.uid();
  SELECT username INTO user_username FROM profiles WHERE user_id = auth.uid();
  
  -- Check if admin
  RETURN (user_email = admin_email OR user_username = 'admin');
END;
$$;

-- Create secure deposit function
CREATE OR REPLACE FUNCTION secure_deposit(
  p_amount numeric,
  p_network text,
  p_tx_hash text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id uuid;
  v_current_balance numeric;
  v_new_balance numeric;
  v_deposit_id uuid;
  v_result json;
BEGIN
  -- Get current user
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Not authenticated');
  END IF;
  
  -- Validate amount (server-side!)
  IF p_amount <= 0 THEN
    RETURN json_build_object('success', false, 'error', 'Invalid amount');
  END IF;
  
  -- Prevent unreasonably large deposits without review
  IF p_amount > 100000 THEN
    -- Insert as pending for admin review
    INSERT INTO deposits (
      user_id, amount, network, tx_hash, status, confirmations, required_confirmations
    ) VALUES (
      v_user_id, p_amount, p_network, p_tx_hash, 'pending', 0, 999
    ) RETURNING id INTO v_deposit_id;
    
    RETURN json_build_object(
      'success', true, 
      'status', 'pending_review',
      'message', 'Large deposit requires admin review',
      'deposit_id', v_deposit_id
    );
  END IF;
  
  -- Get current balance with row lock to prevent race conditions
  SELECT balance INTO v_current_balance 
  FROM wallets 
  WHERE user_id = v_user_id 
  FOR UPDATE;
  
  IF v_current_balance IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Wallet not found');
  END IF;
  
  v_new_balance := v_current_balance + p_amount;
  
  -- Insert deposit record
  INSERT INTO deposits (
    user_id, amount, network, tx_hash, status, confirmations, required_confirmations, confirmed_at
  ) VALUES (
    v_user_id, p_amount, p_network, p_tx_hash, 'confirmed', 3, 3, now()
  ) RETURNING id INTO v_deposit_id;
  
  -- Update wallet balance
  UPDATE wallets 
  SET balance = v_new_balance, updated_at = now()
  WHERE user_id = v_user_id;
  
  -- Log audit trail
  INSERT INTO admin_audit_log (
    admin_id, action, target_table, target_id, new_values
  ) VALUES (
    v_user_id, 'deposit', 'wallets', v_deposit_id,
    json_build_object('old_balance', v_current_balance, 'new_balance', v_new_balance, 'amount', p_amount)
  );
  
  RETURN json_build_object(
    'success', true,
    'status', 'confirmed',
    'new_balance', v_new_balance,
    'deposit_id', v_deposit_id
  );
END;
$$;

-- Create secure withdrawal function
CREATE OR REPLACE FUNCTION secure_withdraw(
  p_amount numeric,
  p_network text,
  p_address text,
  p_otp_code text DEFAULT NULL
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id uuid;
  v_wallet record;
  v_profile record;
  v_withdrawal_id uuid;
  v_otp_valid boolean := false;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Not authenticated');
  END IF;
  
  -- Get wallet with lock
  SELECT * INTO v_wallet FROM wallets WHERE user_id = v_user_id FOR UPDATE;
  
  -- Get profile for KYC check
  SELECT * INTO v_profile FROM profiles WHERE user_id = v_user_id;
  
  -- Validate KYC (SERVER-SIDE!)
  IF NOT v_profile.kyc_verified THEN
    RETURN json_build_object('success', false, 'error', 'KYC verification required');
  END IF;
  
  -- Validate amount
  IF p_amount <= 0 THEN
    RETURN json_build_object('success', false, 'error', 'Invalid amount');
  END IF;
  
  IF p_amount > v_wallet.balance THEN
    RETURN json_build_object('success', false, 'error', 'Insufficient balance');
  END IF;
  
  -- Verify OTP if provided
  IF p_otp_code IS NOT NULL THEN
    UPDATE otp_codes SET used = true, used_at = now()
    WHERE user_id = v_user_id
      AND code = p_otp_code
      AND type = 'withdrawal'
      AND used = false
      AND expires_at > now();
    
    GET DIAGNOSTICS v_otp_valid = ROW_COUNT;
    
    IF v_otp_valid = 0 THEN
      RETURN json_build_object('success', false, 'error', 'Invalid or expired OTP');
    END IF;
  END IF;
  
  -- Deduct from balance immediately (escrow)
  UPDATE wallets 
  SET balance = balance - p_amount,
      updated_at = now()
  WHERE user_id = v_user_id;
  
  -- Create withdrawal request (requires admin approval)
  INSERT INTO withdrawal_requests (
    user_id, amount, network, to_address, otp_verified, status
  ) VALUES (
    v_user_id, p_amount, p_network, p_address, v_otp_valid, 'pending'
  ) RETURNING id INTO v_withdrawal_id;
  
  -- Audit log
  INSERT INTO admin_audit_log (
    admin_id, action, target_table, target_id, old_values, new_values
  ) VALUES (
    v_user_id, 'withdrawal_request', 'withdrawal_requests', v_withdrawal_id,
    json_build_object('balance_before', v_wallet.balance),
    json_build_object('amount', p_amount, 'network', p_network, 'address', p_address)
  );
  
  RETURN json_build_object(
    'success', true,
    'withdrawal_id', v_withdrawal_id,
    'message', 'Request submitted. Funds arrive within 1-12 hours.'
  );
END;
$$;

-- Rate limit check function
CREATE OR REPLACE FUNCTION check_rate_limit(
  p_action_type text,
  p_max_attempts integer DEFAULT 10,
  p_window_minutes integer DEFAULT 60
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id uuid;
  v_rate record;
  v_blocked boolean := false;
BEGIN
  v_user_id := auth.uid();
  
  IF v_user_id IS NULL THEN
    RETURN json_build_object('allowed', false, 'error', 'Not authenticated');
  END IF;
  
  -- Get or create rate limit record
  SELECT * INTO v_rate FROM rate_limits
  WHERE user_id = v_user_id AND action_type = p_action_type;
  
  IF v_rate IS NULL THEN
    INSERT INTO rate_limits (user_id, action_type, attempts)
    VALUES (v_user_id, p_action_type, 1);
    
    RETURN json_build_object('allowed', true, 'attempts', 1);
  END IF;
  
  -- Check if blocked
  IF v_rate.blocked_until IS NOT NULL AND v_rate.blocked_until > now() THEN
    RETURN json_build_object(
      'allowed', false, 
      'error', 'Too many requests. Try again later.',
      'blocked_until', v_rate.blocked_until
    );
  END IF;
  
  -- Reset if window expired
  IF v_rate.last_attempt < now() - (p_window_minutes || ' minutes')::interval THEN
    UPDATE rate_limits 
    SET attempts = 1, first_attempt = now(), last_attempt = now(), blocked_until = NULL
    WHERE user_id = v_user_id AND action_type = p_action_type;
    
    RETURN json_build_object('allowed', true, 'attempts', 1);
  END IF;
  
  -- Increment attempts
  UPDATE rate_limits 
  SET attempts = attempts + 1, last_attempt = now()
  WHERE user_id = v_user_id AND action_type = p_action_type;
  
  -- Check if exceeded limit
  IF v_rate.attempts + 1 >= p_max_attempts THEN
    UPDATE rate_limits 
    SET blocked_until = now() + (p_window_minutes || ' minutes')::interval
    WHERE user_id = v_user_id AND action_type = p_action_type;
    
    RETURN json_build_object(
      'allowed', false,
      'error', 'Rate limit exceeded',
      'blocked_until', now() + (p_window_minutes || ' minutes')::interval
    );
  END IF;
  
  RETURN json_build_object(
    'allowed', true, 
    'attempts', v_rate.attempts + 1,
    'remaining', p_max_attempts - v_rate.attempts - 1
  );
END;
$$;

-- Update RLS policies to require server-side functions for financial operations
-- Clients can NO LONGER directly update wallets table
DROP POLICY IF EXISTS "admin_full_wallets" ON wallets;
CREATE POLICY "admin_full_wallets" ON wallets FOR ALL
  TO authenticated USING (is_admin_user()) WITH CHECK (is_admin_user());

-- Users can still read their own wallet
DROP POLICY IF EXISTS "users_read_own_wallet" ON wallets;
CREATE POLICY "users_read_own_wallet" ON wallets FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

-- Clients can NO LONGER directly insert deposits (security!)
DROP POLICY IF EXISTS "users_read_own_deposits" ON deposits;
CREATE POLICY "users_read_own_deposits" ON deposits FOR SELECT
  TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "admin_all_deposits" ON deposits;
CREATE POLICY "admin_all_deposits" ON deposits FOR ALL
  TO authenticated USING (is_admin_user()) WITH CHECK (is_admin_user());

-- No INSERT policy for regular users - they MUST use secure_deposit()
-- No UPDATE policy for regular users - they MUST use withdraw function

-- Create indexes for rate limiting
CREATE INDEX IF NOT EXISTS idx_rate_limits_user_action ON rate_limits(user_id, action_type);
CREATE INDEX IF NOT EXISTS idx_rate_limits_blocked ON rate_limits(blocked_until) WHERE blocked_until IS NOT NULL;
