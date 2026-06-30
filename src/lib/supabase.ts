import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('Missing Supabase environment variables');
}

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true
  }
});

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          user_id: string;
          username: string | null;
          avatar_url: string | null;
          email: string;
          phone: string | null;
          kyc_verified: boolean;
          kyc_submitted_at: string | null;
          is_active: boolean;
          frozen_balance: number;
          referral_code: string;
          referred_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          username?: string | null;
          avatar_url?: string | null;
          email: string;
          phone?: string | null;
          kyc_verified?: boolean;
          kyc_submitted_at?: string | null;
          is_active?: boolean;
          frozen_balance?: number;
          referral_code?: string;
          referred_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          username?: string | null;
          avatar_url?: string | null;
          phone?: string | null;
          kyc_verified?: boolean;
          kyc_submitted_at?: string | null;
          is_active?: boolean;
          frozen_balance?: number;
          updated_at?: string;
        };
      };
      wallets: {
        Row: {
          id: string;
          user_id: string;
          balance: number;
          escrow_balance: number;
          total_profit: number;
          total_loss: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          balance?: number;
          escrow_balance?: number;
          total_profit?: number;
          total_loss?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          balance?: number;
          escrow_balance?: number;
          total_profit?: number;
          total_loss?: number;
          updated_at?: string;
        };
      };
      deposit_addresses: {
        Row: {
          id: string;
          user_id: string;
          network: string;
          address: string;
          derivation_path: string | null;
          is_active: boolean;
          last_used_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          network: string;
          address: string;
          derivation_path?: string | null;
          is_active?: boolean;
          last_used_at?: string | null;
          created_at?: string;
        };
      };
      deposits: {
        Row: {
          id: string;
          user_id: string;
          address_id: string | null;
          tx_hash: string | null;
          amount: number;
          network: string;
          confirmations: number;
          required_confirmations: number;
          status: string;
          confirmed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          address_id?: string | null;
          tx_hash?: string | null;
          amount: number;
          network: string;
          confirmations?: number;
          required_confirmations?: number;
          status?: string;
          confirmed_at?: string | null;
          created_at?: string;
        };
      };
      withdrawal_requests: {
        Row: {
          id: string;
          user_id: string;
          amount: number;
          network: string;
          to_address: string;
          tx_hash: string | null;
          otp_verified: boolean;
          owner_approved: boolean;
          approved_by: string | null;
          approved_at: string | null;
          status: string;
          rejection_reason: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          amount: number;
          network: string;
          to_address: string;
          tx_hash?: string | null;
          otp_verified?: boolean;
          owner_approved?: boolean;
          approved_by?: string | null;
          approved_at?: string | null;
          status?: string;
          rejection_reason?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      trades: {
        Row: {
          id: string;
          user_id: string;
          trade_type_id: string;
          amount: number;
          direction: string;
          entry_price: number | null;
          exit_price: number | null;
          payout_rate: number;
          result: string | null;
          profit: number;
          status: string;
          duration_seconds: number;
          start_time: string;
          end_time: string | null;
          completed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          trade_type_id: string;
          amount: number;
          direction: string;
          entry_price?: number | null;
          exit_price?: number | null;
          payout_rate?: number;
          result?: string | null;
          profit?: number;
          status?: string;
          duration_seconds: number;
          start_time?: string;
          end_time?: string | null;
          completed_at?: string | null;
          created_at?: string;
        };
      };
      trade_types: {
        Row: {
          id: string;
          name: string;
          symbol: string;
          category: string;
          is_active: boolean;
          payout_percentage: number;
          min_amount: number;
          max_amount: number;
          created_at: string;
        };
      };
      investment_plans: {
        Row: {
          id: string;
          name: string;
          description: string | null;
          duration_days: number;
          daily_profit_percentage: number;
          min_investment: number;
          max_investment: number | null;
          escrow_percentage: number;
          plan_type: string;
          is_active: boolean;
          created_at: string;
        };
      };
      user_investments: {
        Row: {
          id: string;
          user_id: string;
          plan_id: string;
          principal_amount: number;
          daily_profit: number;
          total_profit: number;
          escrow_amount: number;
          days_completed: number;
          total_days: number;
          status: string;
          start_date: string;
          end_date: string | null;
          last_profit_date: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          plan_id: string;
          principal_amount: number;
          daily_profit: number;
          total_profit?: number;
          escrow_amount?: number;
          days_completed?: number;
          total_days: number;
          status?: string;
          start_date?: string;
          end_date?: string | null;
          last_profit_date?: string | null;
          created_at?: string;
        };
      };
      whitelisted_addresses: {
        Row: {
          id: string;
          user_id: string;
          label: string | null;
          network: string;
          address: string;
          is_verified: boolean;
          verification_code: string | null;
          verified_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          label?: string | null;
          network: string;
          address: string;
          is_verified?: boolean;
          verification_code?: string | null;
          verified_at?: string | null;
          created_at?: string;
        };
      };
      kyc_documents: {
        Row: {
          id: string;
          user_id: string;
          document_type: string;
          document_url: string;
          status: string;
          reviewed_at: string | null;
          reviewed_by: string | null;
          rejection_reason: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          document_type: string;
          document_url: string;
          status?: string;
          reviewed_at?: string | null;
          reviewed_by?: string | null;
          rejection_reason?: string | null;
          created_at?: string;
        };
      };
      announcements: {
        Row: {
          id: string;
          title: string;
          message: string;
          is_active: boolean;
          show_popup: boolean;
          priority: number;
          expires_at: string | null;
          created_by: string | null;
          created_at: string;
        };
      };
      apk_settings: {
        Row: {
          id: string;
          version: string;
          download_url: string;
          changelog: string | null;
          is_active: boolean;
          force_update: boolean;
          min_version: string | null;
          updated_at: string;
          updated_by: string | null;
        };
      };
      owner_settings: {
        Row: {
          id: string;
          whatsapp_number: string | null;
          telegram_id: string | null;
          email_alerts: boolean;
          push_notifications: boolean;
          updated_at: string;
        };
      };
      otp_codes: {
        Row: {
          id: string;
          user_id: string;
          code: string;
          type: string;
          expires_at: string;
          used: boolean;
          used_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          code: string;
          type: string;
          expires_at: string;
          used?: boolean;
          used_at?: string | null;
          created_at?: string;
        };
      };
    };
  };
};

export type Profile = Database['public']['Tables']['profiles']['Row'];
export type Wallet = Database['public']['Tables']['wallets']['Row'];
export type Deposit = Database['public']['Tables']['deposits']['Row'];
export type WithdrawalRequest = Database['public']['Tables']['withdrawal_requests']['Row'];
export type Trade = Database['public']['Tables']['trades']['Row'];
export type TradeType = Database['public']['Tables']['trade_types']['Row'];
export type InvestmentPlan = Database['public']['Tables']['investment_plans']['Row'];
export type UserInvestment = Database['public']['Tables']['user_investments']['Row'];
export type DepositAddress = Database['public']['Tables']['deposit_addresses']['Row'];
export type WhitelistedAddress = Database['public']['Tables']['whitelisted_addresses']['Row'];
export type Announcement = Database['public']['Tables']['announcements']['Row'];
export type KycDocument = Database['public']['Tables']['kyc_documents']['Row'];
