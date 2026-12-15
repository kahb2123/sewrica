import { loadStripe } from '@stripe/stripe-js';

export const stripePublishableKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY?.trim() || '';
export const stripeConfigured = Boolean(stripePublishableKey);
export const stripePromise = stripeConfigured
  ? loadStripe(stripePublishableKey)
  : Promise.resolve(null);
