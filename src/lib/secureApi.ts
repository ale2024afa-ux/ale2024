import { supabase } from './supabase';

const FUNCTION_URL = import.meta.env.VITE_SUPABASE_URL + '/functions/v1/financial-ops';

interface SecureApiResponse<T = unknown> {
  success?: boolean;
  error?: string;
  data?: T;
  status?: string;
  message?: string;
  blocked_until?: string;
}

/**
 * Secure API wrapper for all financial operations
 * All requests go through server-side validation
 */
export const secureApi = {
  /**
   * Process deposit securely through server-side validation
   * NO client-side amount manipulation possible!
   */
  async deposit(amount: number, network: string, txHash?: string): Promise<SecureApiResponse> {
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
      return { error: 'Not authenticated' };
    }

    try {
      const response = await fetch(FUNCTION_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          action: 'deposit',
          data: {
            amount: amount.toString(),
            network,
            tx_hash: txHash
          }
        })
      });

      const result = await response.json();

      if (!response.ok) {
        return { error: result.error || 'Deposit failed' };
      }

      return result;
    } catch (err) {
      return { error: 'Network error. Please try again.' };
    }
  },

  /**
   * Process withdrawal securely through server-side validation
   * KYC and OTP verified on server!
   */
  async withdraw(
    amount: number,
    network: string,
    address: string,
    otpCode?: string
  ): Promise<SecureApiResponse> {
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
      return { error: 'Not authenticated' };
    }

    try {
      const response = await fetch(FUNCTION_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          action: 'withdraw',
          data: {
            amount: amount.toString(),
            network,
            address,
            otp_code: otpCode
          }
        })
      });

      const result = await response.json();

      if (!response.ok) {
        if (response.status === 429) {
          return {
            error: 'Too many requests. Please wait before trying again.',
            blocked_until: result.blocked_until
          };
        }
        return { error: result.error || 'Withdrawal failed' };
      }

      return result;
    } catch (err) {
      return { error: 'Network error. Please try again.' };
    }
  },

  /**
   * Check if current user is admin (server-side verification)
   */
  async checkAdmin(): Promise<boolean> {
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) return false;

    try {
      const response = await fetch(FUNCTION_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          action: 'check_admin',
          data: {}
        })
      });

      const result = await response.json();
      return result.data === true;
    } catch {
      return false;
    }
  },

  /**
   * Generate OTP for withdrawal (server-side)
   */
  async generateOTP(type: 'withdrawal' | 'email_verification' = 'withdrawal'): Promise<SecureApiResponse<{ code: string; expires_in: number }>> {
    const { data: { session } } = await supabase.auth.getSession();

    if (!session) {
      return { error: 'Not authenticated' };
    }

    try {
      const response = await fetch(FUNCTION_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session.access_token}`
        },
        body: JSON.stringify({
          action: 'generate_otp',
          data: { type }
        })
      });

      const result = await response.json();

      if (!response.ok) {
        return { error: result.error || 'Failed to generate OTP' };
      }

      return result;
    } catch (err) {
      return { error: 'Network error. Please try again.' };
    }
  }
};

/**
 * Legacy deposit function - REMOVED
 * All deposits must now go through secureApi.deposit()
 *
 * @deprecated Use secureApi.deposit() instead
 */
export function directDepositInsert() {
  throw new Error(
    'SECURITY: Direct deposit insertion is disabled. Use secureApi.deposit() for server-side validation.'
  );
}
