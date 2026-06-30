/*
# Auto-create Profile and Wallet on User Signup

## Overview
Adds a PostgreSQL trigger that automatically creates a profile and wallet
row when a new user registers in auth.users.

## Why this matters
Previously, profile/wallet creation happened client-side AFTER signup,
creating a race condition where onAuthStateChange would fire before
the profile/wallet existed. This trigger eliminates that race condition.

## Changes
- New trigger function `handle_new_user()` runs on INSERT to auth.users
- Creates profile row with email and a random referral code
- Creates wallet row with zero balance
- Trigger fires AFTER INSERT on auth.users
*/

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Create profile
  INSERT INTO public.profiles (user_id, email)
  VALUES (NEW.id, NEW.email)
  ON CONFLICT (user_id) DO NOTHING;

  -- Create wallet
  INSERT INTO public.wallets (user_id, balance, escrow_balance)
  VALUES (NEW.id, 0, 0)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

-- Drop trigger if it exists, then recreate
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION handle_new_user();
