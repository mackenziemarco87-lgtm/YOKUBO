// This exact price was used by the prior Stripe sandbox, never by live billing.
export function isLegacySandboxSubscription(subscription) {
  return subscription?.stripe_price_id === 'price_1UgAJMBuFp984TxnNQJI9Jn7';
}
