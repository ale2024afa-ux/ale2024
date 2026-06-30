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
      const { user_id, type, email } = body;

      if (!user_id || !type) {
        return new Response(
          JSON.stringify({ error: "Missing required fields" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Generate 6-digit OTP
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const expiresIn = 10 * 60 * 1000; // 10 minutes
      const expiresAt = new Date(Date.now() + expiresIn).toISOString();

      // Delete any existing unused OTPs of the same type for this user
      await supabase
        .from("otp_codes")
        .delete()
        .eq("user_id", user_id)
        .eq("type", type)
        .eq("used", false);

      // Create new OTP
      const { data: otpRecord, error: otpError } = await supabase
        .from("otp_codes")
        .insert({
          user_id,
          code: otp,
          type,
          expires_at: expiresAt
        })
        .select()
        .single();

      if (otpError) {
        throw otpError;
      }

      // In production, send actual email/SMS here
      // For demo, we return the OTP code directly
      console.log(`[OTP] ${type} code for user ${user_id}: ${otp}`);
      console.log(`[OTP] In production, this would be sent to: ${email}`);

      return new Response(
        JSON.stringify({
          success: true,
          otp_id: otpRecord.id,
          // In production, remove this line and actually send the OTP
          otp_code: otp, // For demo purposes only
          expires_at: expiresAt,
          message: `OTP sent to ${email || "user"}`
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // GET - Verify OTP
    if (req.method === "GET") {
      const url = new URL(req.url);
      const user_id = url.searchParams.get("user_id");
      const code = url.searchParams.get("code");
      const type = url.searchParams.get("type");

      if (!user_id || !code || !type) {
        return new Response(
          JSON.stringify({ error: "Missing required parameters" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { data: otpRecord, error } = await supabase
        .from("otp_codes")
        .select("*")
        .eq("user_id", user_id)
        .eq("code", code)
        .eq("type", type)
        .eq("used", false)
        .gt("expires_at", new Date().toISOString())
        .maybeSingle();

      if (!otpRecord || error) {
        return new Response(
          JSON.stringify({ valid: false, error: "Invalid or expired code" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Mark as used
      await supabase
        .from("otp_codes")
        .update({ used: true, used_at: new Date().toISOString() })
        .eq("id", otpRecord.id);

      return new Response(
        JSON.stringify({ valid: true }),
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
