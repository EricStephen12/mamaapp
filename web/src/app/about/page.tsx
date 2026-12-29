import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalLayout, type LegalSection } from '@/components/LegalLayout';
import {
  BRAND_NAME,
  BRAND_TAGLINE,
  getEnAlternates,
  TEAM_NAME,
} from '@/lib/server/siteConfig';

export const metadata: Metadata = {
  title: 'About Mama Dish',
  description:
    'Learn who is behind Mama Dish and how our kitchen companion helps households worldwide decide what to cook using what they already have.',
  alternates: getEnAlternates('/about'),
};

const SECTIONS: LegalSection[] = [
  { id: 'mission', title: '1. What we do' },
  { id: 'global', title: '2. Built for every kitchen' },
  { id: 'pricing', title: '3. Free and Pro plans' },
  { id: 'transparency', title: '4. Transparency' },
];

export default function AboutPage() {
  return (
    <LegalLayout
      active="about"
      title={`About ${BRAND_NAME}`}
      lastUpdated="December 29, 2026"
      intro={`${BRAND_TAGLINE} ${BRAND_NAME} is built by the ${TEAM_NAME} to remove daily food decision fatigue using what is already in your kitchen.`}
      sections={SECTIONS}
    >
      <h2 id="mission">1. What we do</h2>
      <p>
        Open the camera, scan what you have in your fridge, pantry, or basket, and {BRAND_NAME} matches real cooking videos and simple meal ideas to your ingredients, time, and budget in seconds.
      </p>

      <h2 id="global">2. Built for every kitchen</h2>
      <p>
        {BRAND_NAME} supports local currencies, editable market prices, and everyday dishes from African, Caribbean, Asian, European, Middle Eastern, and Americas kitchens worldwide.
      </p>

      <h2 id="pricing">3. Free and Pro plans</h2>
      <p>
        The meal video feed, Daily Energy goal, smart shopping list, and starter kitchen scans are free. Optional <strong>{BRAND_NAME} Pro</strong> unlocks unlimited scans, all specialized wellness goals, full Ask Mama coaching, and 90-day calendar history. Web orders are processed by <strong>Paddle.com</strong>, our Merchant of Record.
      </p>

      <h2 id="transparency">4. Transparency</h2>
      <p>
        Public cooking guides marked as drafts are still under kitchen review by the {TEAM_NAME}. We do not publish fake ratings or invented reviews, and {BRAND_NAME} provides general cooking ideas — not medical or clinical advice. For billing, refunds, or support, see our <Link href="/refund">Refund Policy</Link> or <Link href="/contact">Contact page</Link>.
      </p>
    </LegalLayout>
  );
}
