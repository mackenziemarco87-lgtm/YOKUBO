import { createClient } from "@supabase/supabase-js";
import Stripe from "stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const validPrices = new Set([
  "price_1UgAJMBuFp984TxnNQJI9Jn7",
  "price_1UgAMGBuFp984TxniKRD3wxh",
  "price_1UjOQXBuFp984Txnyd7RKGKZ",
]);

export async function POST(request: Request) {
  const secret = process.env.STRIPE_SECRET_KEY;
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const signature = request.headers.get("stripe-signature");

  if (!secret || (!secret.startsWith("sk_test_") && !secret.startsWith("rk_test_")) ||
      !webhookSecret || supabaseUrl !== "https://czviflglxvhbmmjdphbm.supabase.co" || !serviceKey || !signature) {
    return new Response("Webhook not configured", { status: 400 });
  }

  const stripe = new Stripe(secret);
  let event: Stripe.Event;
  try {
    const body = await request.text();
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }

  if (event.livemode) return new Response("Sandbox only", { status: 400 });

  if (event.type === "checkout.session.completed") {
    try {
      const session = await stripe.checkout.sessions.retrieve((event.data.object as Stripe.Checkout.Session).id);
      if (session.mode !== "setup" || session.metadata?.purpose !== "separate_free_trial") return Response.json({ received: true });
      const userId = session.metadata?.supabase_user_id;
      const customer = typeof session.customer === "string" ? session.customer : session.customer?.id;
      const setupId = typeof session.setup_intent === "string" ? session.setup_intent : session.setup_intent?.id;
      if (session.livemode || session.status !== "complete" || session.payment_method_types?.length !== 1 || session.payment_method_types[0] !== "card" || !userId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId) || session.client_reference_id !== userId || !customer || !setupId) return new Response("Invalid trial setup", { status: 400 });
      const setup = await stripe.setupIntents.retrieve(setupId);
      const setupCustomer = typeof setup.customer === "string" ? setup.customer : setup.customer?.id;
      if (setup.livemode || setup.status !== "succeeded" || !setup.payment_method || setupCustomer !== customer) return new Response("Invalid trial setup", { status: 400 });
      const admin = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
      const { error } = await admin.rpc("start_sandbox_free_trial", { target_user: userId, stripe_customer: customer, checkout_session: session.id, started_at: new Date(event.created * 1000).toISOString() });
      if (error) throw new Error("Trial could not be recorded");
      return Response.json({ received: true });
    } catch { console.error("Sandbox trial webhook processing failed"); return new Response("Trial processing failed", { status: 500 }); }
  }

  if (!["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"].includes(event.type)) {
    return Response.json({ received: true });
  }

  let stage = "read_subscription";
  try {
    const eventSubscription = event.data.object as Stripe.Subscription;
    // Fetch current Stripe state so delayed events do not restore an older status.
    const subscription = await stripe.subscriptions.retrieve(eventSubscription.id);
    const userId = subscription.metadata.supabase_user_id;
    const item = subscription.items.data[0];
    const customer = typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id;

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId || "") ||
        !item || subscription.items.data.length !== 1 || !validPrices.has(item.price.id)) {
      console.error("Sandbox subscription could not be matched to an account or plan");
      return new Response("Invalid subscription", { status: 400 });
    }

    stage = "save_subscription";
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { error } = await admin.from("billing_subscriptions").upsert({
      stripe_subscription_id: subscription.id,
      user_id: userId,
      stripe_customer_id: customer,
      stripe_price_id: item.price.id,
      status: subscription.status,
      trial_end: subscription.trial_end ? new Date(subscription.trial_end * 1000).toISOString() : null,
      current_period_start: Number.isFinite(item.current_period_start) ? new Date(item.current_period_start * 1000).toISOString() : null,
      current_period_end: Number.isFinite(item.current_period_end) ? new Date(item.current_period_end * 1000).toISOString() : null,
      cancel_at_period_end: subscription.cancel_at_period_end,
      updated_at: new Date().toISOString(),
    }, { onConflict: "stripe_subscription_id" });

    if (error) {
      console.error("Sandbox subscription database error", error.code);
      throw new Error("Subscription status could not be saved");
    }
    return Response.json({ received: true });
  } catch (error) {
    const stripeCode = error instanceof Stripe.errors.StripeError ? error.code : undefined;
    console.error("Sandbox webhook processing failed", stage, stripeCode ?? "unknown");
    return new Response("Webhook processing failed", { status: 500 });
  }
}

