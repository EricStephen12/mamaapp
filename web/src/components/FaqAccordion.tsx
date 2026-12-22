'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';

const FAQS = [
  {
    q: 'Do I need an account?',
    a: 'No. The food video feed, goal filters, Pick dice, Saved meals, and your Food Calendar work right away without signing in. Sign in only if you want cloud sync across devices.',
  },
  {
    q: 'What if I want to scan my plate or fridge?',
    a: 'Tap Scan inside the mobile app to check how a meal fits your goal or snap ingredients you already have for instant matching dishes.',
  },
  {
    q: 'Which countries and currencies work?',
    a: '30+ countries across Africa, Europe, the Americas, the Middle East, and Asia-Pacific — pick your country and your currency sets automatically.',
  },
  {
    q: 'Does Mama work with dietary needs?',
    a: 'Yes. Set Halal, Vegan, Vegetarian, Gluten-Free, Dairy-Free, or any allergy once in your profile and every meal adjusts automatically.',
  },
];

export function FaqAccordion() {
  const [openIdx, setOpenIdx] = useState<number>(0);

  return (
    <div className="faq-list">
      {FAQS.map((item, i) => {
        const isOpen = openIdx === i;
        return (
          <div key={item.q} className={`faq-item ${isOpen ? 'faq-open' : ''}`}>
            <button
              type="button"
              className="faq-trigger"
              aria-expanded={isOpen}
              onClick={() => setOpenIdx(isOpen ? -1 : i)}
            >
              <span>{item.q}</span>
              <span className="faq-plus">
                <Plus size={18} />
              </span>
            </button>
            {isOpen && <p className="faq-answer">{item.a}</p>}
          </div>
        );
      })}
    </div>
  );
}
