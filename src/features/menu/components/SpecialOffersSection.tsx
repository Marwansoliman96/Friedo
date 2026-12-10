'use client';

import React, { useRef, useState, useCallback } from 'react';
import { Flame, ChevronRight, ChevronLeft } from 'lucide-react';
import { SpecialOfferCard } from './SpecialOfferCard';
import type { MenuSection } from '@/shared/types';

interface SpecialOffersSectionProps {
  section: MenuSection;
}

export const SpecialOffersSection: React.FC<SpecialOffersSectionProps> = ({ section }) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;

  const items = section.items || [];

  // تمرير أفقي سلس داخل حاوية العروض فقط دون تحريك نافذة الصفحة
  const scrollToSlide = useCallback((index: number) => {
    const container = scrollRef.current;
    if (!container) return;

    const cards = container.querySelectorAll<HTMLElement>('article');
    const targetCard = cards[index];
    if (!targetCard) return;

    const containerRect = container.getBoundingClientRect();
    const cardRect = targetCard.getBoundingClientRect();

    const cardCenter = cardRect.left + cardRect.width / 2;
    const containerCenter = containerRect.left + containerRect.width / 2;
    const deltaX = cardCenter - containerCenter;

    container.scrollBy({
      left: deltaX,
      behavior: 'smooth',
    });

    setActiveIndex(index);
  }, []);

  const handleNext = () => {
    const nextIndex = (activeIndexRef.current + 1) % items.length;
    scrollToSlide(nextIndex);
  };

  const handlePrev = () => {
    const prevIndex = (activeIndexRef.current - 1 + items.length) % items.length;
    scrollToSlide(prevIndex);
  };

  // تحديث مؤشر الشريحة النشطة عند السحب اليدوي
  const handleScroll = () => {
    const container = scrollRef.current;
    if (!container) return;

    const cards = container.querySelectorAll<HTMLElement>('article');
    const containerRect = container.getBoundingClientRect();
    const containerCenter = containerRect.left + containerRect.width / 2;

    let closestIdx = 0;
    let minDistance = Infinity;

    cards.forEach((card, idx) => {
      const rect = card.getBoundingClientRect();
      const cardCenter = rect.left + rect.width / 2;
      const distance = Math.abs(containerCenter - cardCenter);
      if (distance < minDistance) {
        minDistance = distance;
        closestIdx = idx;
      }
    });

    if (closestIdx !== activeIndex) {
      setActiveIndex(closestIdx);
    }
  };

  if (items.length === 0) return null;

  return (
    <section id={section.id} className="scroll-mt-36">
      <div className="rounded-3xl bg-gradient-to-b from-red-50/85 via-amber-50/40 to-white border border-red-100/90 p-3.5 sm:p-4 space-y-3 shadow-2xs">
        {/* رأس قسم العروض الدافئ */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-full bg-[#ff2b2b] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Flame className="w-3.5 h-3.5 fill-white" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black text-stone-900 tracking-tight truncate">
                {section.name}
              </h2>
              <p className="text-[11px] text-stone-500 font-medium truncate">
                اسحب لتصفح أقوى عروض التوفير
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="px-2.5 py-0.5 rounded-full bg-amber-100/90 text-amber-900 border border-amber-200/80 text-[11px] font-black shrink-0">
              {items.length} عروض
            </span>

            {items.length > 1 && (
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handlePrev}
                  className="w-7 h-7 rounded-full bg-white border border-stone-200 shadow-2xs flex items-center justify-center text-stone-700 hover:bg-stone-50 hover:text-stone-900 active:scale-95 transition-all cursor-pointer"
                  aria-label="العرض السابق"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleNext}
                  className="w-7 h-7 rounded-full bg-white border border-stone-200 shadow-2xs flex items-center justify-center text-stone-700 hover:bg-stone-50 hover:text-stone-900 active:scale-95 transition-all cursor-pointer"
                  aria-label="العرض التالي"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* شريط البوسترات المربعة التفاعلي (Peek Carousel) */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex items-stretch gap-3 overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory pb-1 px-0.5"
        >
          {items.map((product, idx) => (
            <SpecialOfferCard key={product.id} product={product} index={idx} />
          ))}
        </div>

        {/* مؤشرات الشرائح */}
        {items.length > 1 && (
          <div className="flex items-center justify-center gap-1.5">
            {items.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => scrollToSlide(idx)}
                aria-label={`الانتقال للعرض ${idx + 1}`}
                className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                  activeIndex === idx
                    ? 'w-6 bg-[#ff2b2b]'
                    : 'w-2 bg-red-200 hover:bg-red-300'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
