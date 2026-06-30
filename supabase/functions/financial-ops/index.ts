import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

// Rate limiting configuration
const RATE_LIMITS: Record<string, { max: number; window: number }> = {
  deposit: { max: 10, window: 3600000 }, // 10 deposits per hour
  withdraw: { max: 5, window: 3600000 }, // 5 withdrawals per hour
  trade: { max: 100, window: 60000 }, // 100 trades per minute
  otp: { max: 3, window: 300000 } // 3 OTP requests per 5 min
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    // Get auth header
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Missing authorization" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Verify JWT and get user
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return new Response(
        JSON.stringify({ error: "Invalid token" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const body = await req.json();
    const { action, data } = body;

    // Rate limiting check
    const rateKey = `${user.id}:${action}`;
    const { data: rateResult } = await supabase.rpc("check_rate_limit", {
      p_action_type: action,
      p_max_attempts: RATE_LIMITS[action]?.max || 10,
      p_window_minutes: Math.floor((RATE_LIMITS[action]?.window || 3600000) / 60000)
    });

    if (!rateResult?.allowed) {
      return new Response(
        JSON.stringify({
          error: "Rate limit exceeded",
          retry_after: rateResult?.blocked_until
        }),
        { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Process action securely on server-side
    let result;

    switch (action) {
      case "deposit":
        // SERVER-SIDE VALIDATION!
        result = await supabase.rpc("secure_deposit", {
          p_amount: parseFloat(data.amount),
          p_network: data.network,
          p_tx_hash: data.tx_hash
        });
        break;

      case "withdraw":
        result = await supabase.rpc("secure_withdraw", {
          p_amount: parseFloat(data.amount),
          p_network: data.network,
          p_address: data.address,
          p_otp_code: data.otp_code
        });
        break;

      case "check_admin":
        result = await supabase.rpc("is_admin_user");
        break;

      case "generate_otp":
        // Generate and store OTP server-side
        const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
        await supabase.from("otp_codes").insert({
          user_id: user.id,
          code: otpCode,
          type: data.type || "withdrawal",
          expires_at: new Date(Date.now() + 600000).toISOString()
        });
        result = { data: { code: otpCode, expires_in: 600 } };
        break;

      default:
        return new Response(
          JSON.stringify({ error: "Invalid action" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
    }

    // Log all financial operations
    await supabase.from("admin_audit_log").insert({
      admin_id: user.id,
      action: `api:${action}`,
      target_table: action,
      new_values: { ...data, ip: req.headers.get("x-forwarded-for") }
    });

    return new Response(
      JSON.stringify(result.data || result),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Unknown error";

    // Log error
    try {
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      const supabase = createClient(supabaseUrl, supabaseServiceKey);

      await supabase.from("error_logs").insert({
        error_type: "financial_ops_error",
        error_message: errorMessage,
        stack_trace: err instanceof Error ? err.stack : null
      });
    } catch {
      // Ignore logging errors
    }

    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
