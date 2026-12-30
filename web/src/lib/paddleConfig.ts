/**
 * Public Paddle Billing v2 client configuration & lazy CDN loader.
 * Client-side tokens and Price IDs are safe to expose in browser code.
 * Server-side secrets (PADDLE_WEBHOOK_SECRET, PADDLE_API_KEY) MUST stay server-only.
 */
export const PADDLE_CONFIG = {
  /**
   * Safety switch while Paddle account review is pending.
   * Keep unset / false until approved so visitors never hit a broken checkout error.
   * Set NEXT_PUBLIC_CHECKOUT_ENABLED=true in Cloudflare Workers build env (and redeploy) to go live.
   */
  get checkoutEnabled(): boolean {
    const raw = (process.env.NEXT_PUBLIC_CHECKOUT_ENABLED || '').trim().toLowerCase();
    return raw === 'true' || raw === '1';
  },
  get clientToken(): string {
    return (
      process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN || 'live_dcf2b9865edd8f2f8b621b6522c'
    ).trim();
  },
  get environment(): 'sandbox' | 'production' {
    const explicit = (process.env.NEXT_PUBLIC_PADDLE_ENV || '').trim().toLowerCase();
    if (explicit === 'sandbox') return 'sandbox';
    if (explicit === 'production' || explicit === 'live') return 'production';
    return this.clientToken.startsWith('test_') ? 'sandbox' : 'production';
  },
  get prices(): { monthly: string; yearly: string } {
    return {
      monthly: (
        process.env.NEXT_PUBLIC_PADDLE_PRICE_MONTHLY || 'pri_01mb0z5654z0mhhfscegb3kjgk'
      ).trim(),
      yearly: (
        process.env.NEXT_PUBLIC_PADDLE_PRICE_YEARLY || 'pri_01mb0zczh8fq16szm9fey04x27'
      ).trim(),
    };
  },
};

export interface PaddleEventPayload {
  name?: string;
  data?: {
    id?: string;
    transaction_id?: string;
    status?: string;
    [key: string]: unknown;
  };
}

interface PaddleGlobal {
  Environment?: { set: (env: 'sandbox' | 'production') => void };
  Initialize: (opts: {
    token: string;
    eventCallback?: (event: PaddleEventPayload) => void;
  }) => void;
  Checkout: {
    open: (opts: {
      items: Array<{ priceId: string; quantity: number }>;
      customer?: { email?: string };
      customData?: Record<string, string>;
      settings?: {
        displayMode?: 'overlay' | 'inline';
        theme?: 'light' | 'dark';
        locale?: string;
        successUrl?: string;
      };
    }) => void;
  };
}

declare global {
  interface Window {
    Paddle?: PaddleGlobal;
  }
}

let loadPromise: Promise<PaddleGlobal> | null = null;
let initializedToken: string | null = null;
let activeCallback: ((event: PaddleEventPayload) => void) | null = null;

export function setPaddleEventCallback(cb: ((event: PaddleEventPayload) => void) | null) {
  activeCallback = cb;
}

export function loadPaddle(): Promise<PaddleGlobal> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Paddle Checkout is only available in the browser.'));
  }

  const initPaddle = (paddle: PaddleGlobal) => {
    const token = PADDLE_CONFIG.clientToken;
    if (initializedToken !== token) {
      if (PADDLE_CONFIG.environment === 'sandbox' && paddle.Environment?.set) {
        paddle.Environment.set('sandbox');
      }
      paddle.Initialize({
        token,
        eventCallback: (ev) => {
          activeCallback?.(ev);
        },
      });
      initializedToken = token;
    }
    return paddle;
  };

  if (window.Paddle) {
    return Promise.resolve(initPaddle(window.Paddle));
  }

  if (loadPromise) return loadPromise;

  loadPromise = new Promise<PaddleGlobal>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-paddle-js="v2"]'
    );
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.Paddle) resolve(initPaddle(window.Paddle));
        else reject(new Error('Paddle.js failed to load.'));
      });
      existing.addEventListener('error', () => reject(new Error('Could not load Paddle.js.')));
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://cdn.paddle.com/paddle/v2/paddle.js';
    script.async = true;
    script.dataset.paddleJs = 'v2';
    script.onload = () => {
      if (window.Paddle) resolve(initPaddle(window.Paddle));
      else {
        loadPromise = null;
        reject(new Error('Paddle.js loaded without initializing.'));
      }
    };
    script.onerror = () => {
      loadPromise = null;
      reject(new Error('Unable to reach Paddle checkout. Check your connection.'));
    };
    document.head.appendChild(script);
  });

  return loadPromise;
}
