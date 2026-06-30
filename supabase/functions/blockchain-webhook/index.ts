import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    if (req.method === "POST") {
      const body = await req.json();

      // Handle blockchain webhook (deposit confirmation)
      const { address, amount, tx_hash, network, confirmations } = body;

      if (!address || !amount) {
        return new Response(
          JSON.stringify({ error: "Missing required fields" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Find the deposit address
      const { data: depositAddress, error: addrError } = await supabase
        .from("deposit_addresses")
        .select("*, profiles(user_id)")
        .eq("address", address)
        .eq("is_active", true)
        .maybeSingle();

      if (!depositAddress || addrError) {
        return new Response(
          JSON.stringify({ error: "Address not found" }),
          { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Check if deposit already exists
      const { data: existingDeposit } = await supabase
        .from("deposits")
        .select("id")
        .eq("tx_hash", tx_hash)
        .maybeSingle();

      if (existingDeposit) {
        return new Response(
          JSON.stringify({ message: "Deposit already processed" }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Create or update deposit record
      const requiredConfirmations = 3;
      const isConfirmed = (confirmations || 0) >= requiredConfirmations;

      const { data: deposit, error: depositError } = await supabase
        .from("deposits")
        .insert({
          user_id: depositAddress.user_id,
          address_id: depositAddress.id,
          tx_hash,
          amount: parseFloat(amount),
          network: network || depositAddress.network,
          confirmations: confirmations || 0,
          required_confirmations: requiredConfirmations,
          status: isConfirmed ? "confirmed" : "pending",
          confirmed_at: isConfirmed ? new Date().toISOString() : null
        })
        .select()
        .single();

      if (depositError) {
        throw depositError;
      }

      // If confirmed, credit the wallet
      if (isConfirmed) {
        const { data: wallet } = await supabase
          .from("wallets")
          .select("balance")
          .eq("user_id", depositAddress.user_id)
          .maybeSingle();

        if (wallet) {
          await supabase
            .from("wallets")
            .update({
              balance: wallet.balance + parseFloat(amount),
              updated_at: new Date().toISOString()
            })
            .eq("user_id", depositAddress.user_id);
        }

        // Update deposit address last used
        await supabase
          .from("deposit_addresses")
          .update({ last_used_at: new Date().toISOString() })
          .eq("id", depositAddress.id);
      }

      // Log to admin audit log
      await supabase.from("admin_audit_log").insert({
        admin_id: null,
        action: isConfirmed ? "deposit_confirmed" : "deposit_pending",
        target_table: "deposits",
        target_id: deposit.id,
        new_values: { amount, address, tx_hash, network }
      });

      return new Response(
        JSON.stringify({
          success: true,
          deposit_id: deposit.id,
          status: deposit.status
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ error: "Method not allowed" }),
      { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Unknown error";

    // Log error
    try {
      const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
      const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
      const supabase = createClient(supabaseUrl, supabaseServiceKey);

      await supabase.from("error_logs").insert({
        error_type: "blockchain_webhook_error",
        error_message: errorMessage,
        stack_trace: err instanceof Error ? err.stack : null,
        request_data: { method: req.method }
      });
    } catch {
      // Ignore logging errors
    }

    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
