import Stripe from 'stripe';
import { AppError } from '../../middleware/error-handler.js';

export const CONTACT_UNLOCK_PRICE_CENTS = 50_000;

export interface PaymentGateway {
  createPaymentIntent(
    amountCents: number,
    currency: 'usd',
  ): Promise<{ clientSecret: string }>;
}

/**
 * Stripe PaymentIntent adapter enforcing server-side response validation.
 */
export function createStripePaymentGateway(secretKey: string): PaymentGateway {
  const stripe = new Stripe(secretKey);

  return {
    async createPaymentIntent(
      amountCents: number,
      currency: 'usd',
    ): Promise<{ clientSecret: string }> {
      const paymentIntent = await stripe.paymentIntents.create({
        amount: amountCents,
        currency,
        payment_method_types: ['card'],
      });
      if (!paymentIntent.client_secret) {
        throw new AppError(
          'Payment provider did not return a client secret',
          502,
          'PAYMENT_PROVIDER_ERROR',
        );
      }
      return { clientSecret: paymentIntent.client_secret };
    },
  };
}
