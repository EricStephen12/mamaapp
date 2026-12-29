'use client';

import { useEffect, useState } from 'react';
import styles from './LegalLayout.module.css';

export interface LegalTocItem {
  id: string;
  title: string;
}

export function LegalToc({ sections }: { sections: LegalTocItem[] }) {
  const [activeId, setActiveId] = useState<string>(sections[0]?.id || '');

  useEffect(() => {
    if (!sections.length) return;
    const elements = sections
      .map((s) => document.getElementById(s.id))
      .filter((el): el is HTMLElement => Boolean(el));

    if (!elements.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target?.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: '-88px 0px -65% 0px', threshold: [0, 1] }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [sections]);

  return (
    <ol className={styles.tocList}>
      {sections.map((section) => {
        const isActive = section.id === activeId;
        return (
          <li key={section.id} className={styles.tocItem}>
            <a
              href={`#${section.id}`}
              onClick={() => setActiveId(section.id)}
              className={`${styles.tocLink} ${isActive ? styles.tocLinkActive : ''}`}
              aria-current={isActive ? 'true' : undefined}
            >
              {section.title}
            </a>
          </li>
        );
      })}
    </ol>
  );
}
