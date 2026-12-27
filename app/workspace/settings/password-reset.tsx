"use client";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function PasswordReset({ email }: { email: string }) {
  const [status, setStatus] = useState<"idle" | "pending" | "sent" | "error">("idle");
  async function sendReset() {
    setStatus("pending");
    try {
      const { error } = await createClient().auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/recovery` });
      setStatus(error ? "error" : "sent");
    } catch { setStatus("error"); }
  }
  return <div><button className="settings-secondary" type="button" onClick={sendReset} disabled={status === "pending" || !email}>{status === "pending" ? "Sending…" : "Send password reset link"}</button>
    {status === "sent" && <p role="status">If this account supports password sign-in, a reset link will be sent to your email. Check your inbox and spam folder.</p>}
    {status === "error" && <p className="settings-error-text" role="alert">Couldn’t send the reset link. Please try again later.</p>}
  </div>;
}
