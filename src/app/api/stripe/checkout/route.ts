import { NextResponse } from "next/server";
import { getAppUrl } from "@/lib/app-url";
import { checkoutReturnPath, stripeCancelUrl, stripeSuccessUrl } from "@/lib/checkout-return";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getStripePriceId, isStripeConfigured } from "@/lib/stripe/config";
import { stripeCustomerId } from "@/lib/stripe/customer";
import {
  createBillingPortalSession,
  findActivePlusSubscription,
  getStripe,
} from "@/lib/stripe/server";

const MAX_CHECKOUT_BODY_CHARS = 8_000;

class CheckoutRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CheckoutRequestError";
  }
}

async function readCheckoutReturnTo(request: Request | undefined): Promise<string | null> {
  if (!request) return null;
  let text = "";
  try {
    text = await request.text();
  } catch {
    throw new CheckoutRequestError("Checkout request must be JSON.");
  }
  if (!text.trim()) return null;
  if (text.length > MAX_CHECKOUT_BODY_CHARS) {
    throw new CheckoutRequestError("Checkout request is too large.");
  }
  let payload: unknown;
  try {
    payload = JSON.parse(text) as unknown;
  } catch {
    throw new CheckoutRequestError("Checkout request must be JSON.");
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new CheckoutRequestError("Checkout request must be JSON.");
  }
  if (!("returnTo" in payload)) return null;
  const value = (payload as { returnTo?: unknown }).returnTo;
  if (value == null || value === "") return null;
  const returnTo = checkoutReturnPath(value);
  if (!returnTo) {
    throw new CheckoutRequestError("returnTo must be a relative path.");
  }
  return returnTo;
}

export async function POST(request?: Request) {
  if (!isStripeConfigured()) {
    return NextResponse.json({ error: "Billing is not configured yet." }, { status: 503 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ error: "Sign-in is required before upgrading." }, { status: 503 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user?.email) {
    return NextResponse.json({ error: "Sign in with Google to upgrade." }, { status: 401 });
  }

  let returnTo: string | null;
  try {
    returnTo = await readCheckoutReturnTo(request);
  } catch (error) {
    if (error instanceof CheckoutRequestError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    throw error;
  }

  const stripe = getStripe();
  const appUrl = getAppUrl();

  const existing = await findActivePlusSubscription(stripe, user.email);
  const existingCustomerId = existing ? stripeCustomerId(existing.customer) : null;
  if (existingCustomerId) {
    const portal = await createBillingPortalSession(stripe, existingCustomerId);
    if (!portal.url) {
      return NextResponse.json({ error: "Could not open the billing portal." }, { status: 500 });
    }
    return NextResponse.json({ url: portal.url });
  }

  const customers = await stripe.customers.list({ email: user.email, limit: 1 });
  const customerId = customers.data[0]?.id;

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer: customerId,
    customer_email: customerId ? undefined : user.email,
    client_reference_id: user.id,
    line_items: [{ price: getStripePriceId(), quantity: 1 }],
    success_url: stripeSuccessUrl(appUrl, returnTo),
    cancel_url: stripeCancelUrl(appUrl, returnTo),
    allow_promotion_codes: true,
    subscription_data: {
      metadata: {
        supabase_user_id: user.id,
      },
    },
    metadata: {
      supabase_user_id: user.id,
    },
  });

  if (!session.url) {
    return NextResponse.json({ error: "Could not start checkout." }, { status: 500 });
  }

  return NextResponse.json({ url: session.url });
}
