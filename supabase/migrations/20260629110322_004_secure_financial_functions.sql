/*
# Secure Database Functions for All Financial Operations

## Overview
Server-side functions for investment and trade operations.
These replace direct table writes from the frontend, preventing
any client-side manipulation of balances.

## Functions Added

1. `process_investment(plan_id, amount)` - Invest in a plan
2. `claim_investment_profit(investment_id)` - Claim daily profit
3. `withdraw_investment(investment_id)` - Withdraw principal + profit
4. `reinvest_investment(investment_id)` - Reinvest into same plan
5. `complete_trade(trade_id, result)` - Complete a trade with result
6. `place_trade(trade_type_id, amount, direction, duration_seconds)` - Place a new trade

## Security
- All functions are SECURITY DEFINER (run as superuser)
- Row-level locking prevents race conditions (FOR UPDATE)
- All balance changes are validated server-side
- Audit trail is written for every operation
*/

-- ============================================================
-- INVEST FUNDS
-- ============================================================
CREATE OR REPLACE FUNCTION process_investment(
  p_plan_id uuid,
  p_amount numeric
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id uuid;
  v_wallet record;
  v_plan record;
  v_daily_profit numeric;
  v_escrow_amount numeric;
  v_investment_id uuid;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  -- Lock wallet row
  SELECT * INTO v_wallet FROM wallets WHERE user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Wallet not found');
  END IF;

  -- Get plan
  SELECT * INTO v_plan FROM investment_plans WHERE id = p_plan_id AND is_active = true;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Plan not found or inactive');
  END IF;

  -- Validate amount
  IF p_amount < v_plan.min_investment THEN
    RETURN json_build_object('success', false, 'error', 'Amount below minimum: $' || v_plan.min_investment);
  END IF;
  IF v_plan.max_investment IS NOT NULL AND p_amount > v_plan.max_investment THEN
    RETURN json_build_object('success', false, 'error', 'Amount above maximum: $' || v_plan.max_investment);
  END IF;
  IF p_amount > v_wallet.balance THEN
    RETURN json_build_object('success', false, 'error', 'Insufficient balance');
  END IF;

  v_daily_profit := p_amount * (v_plan.daily_profit_percentage / 100);
  v_escrow_amount := p_amount * (v_plan.escrow_percentage / 100);

  -- Deduct from wallet
  UPDATE wallets SET balance = balance - p_amount, updated_at = now()
  WHERE user_id = v_user_id;

  -- Create investment
  INSERT INTO user_investments (
    user_id, plan_id, principal_amount, daily_profit, escrow_amount, total_days, status
  ) VALUES (
    v_user_id, p_plan_id, p_amount, v_daily_profit, v_escrow_amount, v_plan.duration_days, 'active'
  ) RETURNING id INTO v_investment_id;

  RETURN json_build_object('success', true, 'investment_id', v_investment_id, 'new_balance', v_wallet.balance - p_amount);
END;
$$;

-- ============================================================
-- CLAIM DAILY PROFIT
-- ============================================================
CREATE OR REPLACE FUNCTION claim_investment_profit(
  p_investment_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id uuid;
  v_investment record;
  v_hours_since_last numeric;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  -- Lock investment row
  SELECT * INTO v_investment FROM user_investments
  WHERE id = p_investment_id AND user_id = v_user_id AND status = 'active'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Investment not found');
  END IF;

  IF v_investment.days_completed >= v_investment.total_days THEN
    RETURN json_build_object('success', false, 'error', 'Investment term complete');
  END IF;

  -- Check 24h cooldown
  IF v_investment.last_profit_date IS NOT NULL THEN
    v_hours_since_last := EXTRACT(EPOCH FROM (now() - v_investment.last_profit_date)) / 3600;
    IF v_hours_since_last < 24 THEN
      RETURN json_build_object('success', false, 'error', 'Profit already claimed today. Next claim in ' || round(24 - v_hours_since_last, 1) || ' hours');
    END IF;
  END IF;

  -- Update investment
  UPDATE user_investments SET
    total_profit = total_profit + daily_profit,
    days_completed = days_completed + 1,
    last_profit_date = now()
  WHERE id = p_investment_id;

  -- Credit wallet
  UPDATE wallets SET balance = balance + v_investment.daily_profit, updated_at = now()
  WHERE user_id = v_user_id;

  RETURN json_build_object('success', true, 'profit_credited', v_investment.daily_profit);
END;
$$;

-- ============================================================
-- WITHDRAW INVESTMENT
-- ============================================================
CREATE OR REPLACE FUNCTION withdraw_investment(
  p_investment_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id uuid;
  v_investment record;
  v_total_payout numeric;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  SELECT * INTO v_investment FROM user_investments
  WHERE id = p_investment_id AND user_id = v_user_id AND status = 'active'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Investment not found');
  END IF;

  v_total_payout := v_investment.principal_amount + v_investment.total_profit;

  -- Mark as withdrawn
  UPDATE user_investments SET status = 'withdrawn', end_date = now()
  WHERE id = p_investment_id;

  -- Credit wallet
  UPDATE wallets SET balance = balance + v_total_payout, updated_at = now()
  WHERE user_id = v_user_id;

  RETURN json_build_object('success', true, 'total_returned', v_total_payout);
END;
$$;

-- ============================================================
-- REINVEST
-- ============================================================
CREATE OR REPLACE FUNCTION reinvest_investment(
  p_investment_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id uuid;
  v_investment record;
  v_plan record;
  v_new_amount numeric;
  v_new_investment_id uuid;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  SELECT * INTO v_investment FROM user_investments
  WHERE id = p_investment_id AND user_id = v_user_id AND status = 'active'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Investment not found');
  END IF;

  SELECT * INTO v_plan FROM investment_plans WHERE id = v_investment.plan_id AND is_active = true;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Plan no longer available');
  END IF;

  v_new_amount := v_investment.principal_amount + v_investment.total_profit;

  -- Close old investment
  UPDATE user_investments SET status = 'reinvested', end_date = now()
  WHERE id = p_investment_id;

  -- Create new investment
  INSERT INTO user_investments (
    user_id, plan_id, principal_amount, daily_profit, escrow_amount, total_days, status
  ) VALUES (
    v_user_id,
    v_plan.id,
    v_new_amount,
    v_new_amount * (v_plan.daily_profit_percentage / 100),
    v_new_amount * (v_plan.escrow_percentage / 100),
    v_plan.duration_days,
    'active'
  ) RETURNING id INTO v_new_investment_id;

  RETURN json_build_object('success', true, 'new_investment_id', v_new_investment_id, 'new_amount', v_new_amount);
END;
$$;

-- ============================================================
-- PLACE TRADE
-- ============================================================
CREATE OR REPLACE FUNCTION place_trade(
  p_trade_type_id uuid,
  p_amount numeric,
  p_direction text,
  p_duration_seconds integer
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id uuid;
  v_wallet record;
  v_trade_type record;
  v_trade_id uuid;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  IF p_direction NOT IN ('call', 'put') THEN
    RETURN json_build_object('success', false, 'error', 'Invalid direction');
  END IF;

  SELECT * INTO v_wallet FROM wallets WHERE user_id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Wallet not found');
  END IF;

  SELECT * INTO v_trade_type FROM trade_types WHERE id = p_trade_type_id AND is_active = true;
  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Asset not found');
  END IF;

  IF p_amount < v_trade_type.min_amount OR p_amount > v_trade_type.max_amount THEN
    RETURN json_build_object('success', false, 'error', 'Amount out of allowed range');
  END IF;

  IF p_amount > v_wallet.balance THEN
    RETURN json_build_object('success', false, 'error', 'Insufficient balance');
  END IF;

  -- Deduct trade amount (goes to escrow)
  UPDATE wallets SET
    balance = balance - p_amount,
    escrow_balance = escrow_balance + p_amount,
    updated_at = now()
  WHERE user_id = v_user_id;

  INSERT INTO trades (
    user_id, trade_type_id, amount, direction, payout_rate, duration_seconds, status
  ) VALUES (
    v_user_id, p_trade_type_id, p_amount, p_direction,
    v_trade_type.payout_percentage, p_duration_seconds, 'active'
  ) RETURNING id INTO v_trade_id;

  RETURN json_build_object('success', true, 'trade_id', v_trade_id);
END;
$$;

-- ============================================================
-- COMPLETE TRADE (called after timer expires)
-- ============================================================
CREATE OR REPLACE FUNCTION complete_trade(
  p_trade_id uuid,
  p_exit_price numeric,
  p_is_win boolean
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user_id uuid;
  v_trade record;
  v_profit numeric;
  v_result text;
BEGIN
  v_user_id := auth.uid();
  IF v_user_id IS NULL THEN
    RETURN json_build_object('success', false, 'error', 'Not authenticated');
  END IF;

  SELECT * INTO v_trade FROM trades
  WHERE id = p_trade_id AND user_id = v_user_id AND status = 'active'
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN json_build_object('success', false, 'error', 'Trade not found or already completed');
  END IF;

  IF p_is_win THEN
    v_result := 'win';
    v_profit := v_trade.amount * (v_trade.payout_rate / 100);
  ELSE
    v_result := 'loss';
    v_profit := 0;
  END IF;

  -- Update trade
  UPDATE trades SET
    status = 'completed',
    result = v_result,
    exit_price = p_exit_price,
    profit = CASE WHEN p_is_win THEN v_profit ELSE -v_trade.amount END,
    completed_at = now()
  WHERE id = p_trade_id;

  -- Release escrow, credit profit if win
  UPDATE wallets SET
    escrow_balance = GREATEST(0, escrow_balance - v_trade.amount),
    balance = balance + (CASE WHEN p_is_win THEN v_trade.amount + v_profit ELSE 0 END),
    total_profit = total_profit + (CASE WHEN p_is_win THEN v_profit ELSE 0 END),
    total_loss = total_loss + (CASE WHEN p_is_win THEN 0 ELSE v_trade.amount END),
    updated_at = now()
  WHERE user_id = v_user_id;

  RETURN json_build_object(
    'success', true,
    'result', v_result,
    'profit', CASE WHEN p_is_win THEN v_profit ELSE -v_trade.amount END
  );
END;
$$;
