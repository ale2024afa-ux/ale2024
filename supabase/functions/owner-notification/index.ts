import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

interface NotificationPayload {
  type: "withdrawal_request" | "kyc_pending" | "error" | "large_deposit" | "trade_completed";
  data: Record<string, unknown>;
  message: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    if (req.method === "POST") {
      const body: NotificationPayload = await req.json();

      // Get owner settings
      const { data: ownerSettings } = await supabase
        .from("owner_settings")
        .select("*")
        .maybeSingle();

      if (!ownerSettings) {
        return new Response(
          JSON.stringify({ error: "Owner settings not configured" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Log the notification
      await supabase.from("admin_audit_log").insert({
        admin_id: null,
        action: `notification_${body.type}`,
        target_table: "notifications",
        new_values: { type: body.type, message: body.message, data: body.data }
      });

      // In production, this would send actual notifications via:
      // - WhatsApp API (using ownerSettings.whatsapp_number)
      // - Telegram Bot API (using ownerSettings.telegram_id)
      // - Email (using the owner's email)
      // - Push notification services

      // For demo purposes, we just log it
      console.log(`[OWNER NOTIFICATION - ${body.type}]`, body.message);
      console.log("Owner WhatsApp:", ownerSettings.whatsapp_number);
      console.log("Owner Telegram:", ownerSettings.telegram_id);
      console.log("Data:", JSON.stringify(body.data, null, 2));

      return new Response(
        JSON.stringify({
          success: true,
          sent_via: {
            whatsapp: !!ownerSettings.whatsapp_number,
            telegram: !!ownerSettings.telegram_id
          }
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // GET - Check pending items that need attention
    if (req.method === "GET") {
      const pendingWithdrawals = await supabase
        .from("withdrawal_requests")
        .select("id, amount, user_id, created_at")
        .eq("status", "pending");

      const pendingKyc = await supabase
        .from("kyc_documents")
        .select("id, user_id, created_at")
        .eq("status", "pending");

      const unresolvedErrors = await supabase
        .from("error_logs")
        .select("id, error_type, created_at")
        .eq("resolved", false);

      return new Response(
        JSON.stringify({
          pending_withdrawals: pendingWithdrawals.data?.length || 0,
          pending_kyc: pendingKyc.data?.length || 0,
          unresolved_errors: unresolvedErrors.data?.length || 0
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

    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
