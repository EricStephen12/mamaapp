'use client';

import { useEffect, useState } from 'react';

const MEALS = ['Breakfast', 'Lunch', 'Dinner'];

export function LandingRotator() {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    const t = setInterval(() => {
      setIdx((prev) => (prev + 1) % MEALS.length);
    }, 2200);
    return () => clearInterval(t);
  }, []);

  return <span className="meal-slot-word">{MEALS[idx]}</span>;
}
