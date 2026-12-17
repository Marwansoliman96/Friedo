'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Header } from './Header';
import { HeroBanner } from './HeroBanner';
import { CategoryBar } from './CategoryBar';
import { ProductCard } from './ProductCard';
import { SpecialOffersSection } from './SpecialOffersSection';
import { OptionSelectorModal } from './OptionSelectorModal';
import { DeliveryAreasModal } from './DeliveryAreasModal';
import { FloatingCartBar } from '@/features/cart/components/FloatingCartBar';
import { CartDrawer } from '@/features/cart/components/CartDrawer';
import { CheckoutModal } from '@/features/checkout/components/CheckoutModal';
import { useCartStore } from '@/features/cart/store/useCartStore';
import { evaluateWebsiteOrderingStatus } from '@/features/menu/services/menuService';
import type { MenuSection, DeliveryArea, RestaurantInfo, WebsiteOrderingSettings } from '@/shared/types';

interface MenuClientShellProps {
  restaurantInfo: RestaurantInfo;
  sections: MenuSection[];
  deliveryAreas: DeliveryArea[];
  websiteOrdering?: WebsiteOrderingSettings;
}

export const MenuClientShell: React.FC<MenuClientShellProps> = ({
  restaurantInfo,
  sections,
  deliveryAreas,
  websiteOrdering,
}) => {
  const orderingStatus = useMemo(
    () => evaluateWebsiteOrderingStatus(websiteOrdering),
    [websiteOrdering]
  );
  const [activeSection, setActiveSection] = useState<string>(
    sections.length > 0 ? sections[0].id : ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [isAreasModalOpen, setAreasModalOpen] = useState(false);

  const isCartOpen = useCartStore((s) => s.isOpen);
  const isCheckoutOpen = useCartStore((s) => s.isCheckoutOpen);
  const selectedProductForOptions = useCartStore((s) => s.selectedProductForOptions);
  const setCartOpen = useCartStore((s) => s.setCartOpen);
  const setCheckoutOpen = useCartStore((s) => s.setCheckoutOpen);
  const closeOptionsModal = useCartStore((s) => s.closeOptionsModal);

  const anyModalOpen =
    isCartOpen || isCheckoutOpen || Boolean(selectedProductForOptions) || isAreasModalOpen;

  const modalHistoryPushedRef = useRef(false);
  const closingFromPopStateRef = useRef(false);

  // قفل تمرير الصفحة الخلفية عند فتح أي نافذة (السلة / التخصيص / إتمام الطلب / المناطق)
  useEffect(() => {
    if (!anyModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [anyModalOpen]);

  // إرسال وسم الحالة النشطة إلى Microsoft Clarity لتسهيل فلترة خرائط الحرارة (Heatmaps)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const clarityFn = (window as any).clarity;
    if (typeof clarityFn !== 'function') return;

    const activeView = isCheckoutOpen
      ? 'checkout'
      : isCartOpen
        ? 'cart'
        : selectedProductForOptions
          ? 'options'
          : isAreasModalOpen
            ? 'delivery_areas'
            : 'menu';

    try {
      clarityFn('set', 'view', activeView);
    } catch {
      // ignore clarity errors
    }
  }, [isCartOpen, isCheckoutOpen, selectedProductForOptions, isAreasModalOpen]);

  // ربط زر الرجوع في الموبايل (Back) بإغلاق النافذة المفتوحة بدلاً من الخروج من الموقع
  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (anyModalOpen && !modalHistoryPushedRef.current) {
      window.history.pushState({ friedoModal: true }, '');
      modalHistoryPushedRef.current = true;
    } else if (!anyModalOpen && modalHistoryPushedRef.current) {
      modalHistoryPushedRef.current = false;
      if (!closingFromPopStateRef.current && window.history.state?.friedoModal) {
        window.history.back();
      }
      closingFromPopStateRef.current = false;
    }
  }, [anyModalOpen]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handlePopState = () => {
      const store = useCartStore.getState();
      const hasOpenOverlay =
        store.isCheckoutOpen ||
        store.isOpen ||
        Boolean(store.selectedProductForOptions) ||
        isAreasModalOpen;

      if (hasOpenOverlay) {
        closingFromPopStateRef.current = true;
        modalHistoryPushedRef.current = false;
        if (store.isCheckoutOpen) store.setCheckoutOpen(false);
        if (store.isOpen) store.setCartOpen(false);
        if (store.selectedProductForOptions) store.closeOptionsModal();
        if (isAreasModalOpen) setAreasModalOpen(false);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isAreasModalOpen]);

  // إغلاق النافذة المفتوحة عند الضغط على زر Escape
  useEffect(() => {
    if (!anyModalOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (isCheckoutOpen) {
        setCheckoutOpen(false);
      } else if (isCartOpen) {
        setCartOpen(false);
      } else if (selectedProductForOptions) {
        closeOptionsModal();
      } else if (isAreasModalOpen) {
        setAreasModalOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    anyModalOpen,
    isCheckoutOpen,
    isCartOpen,
    selectedProductForOptions,
    isAreasModalOpen,
    setCheckoutOpen,
    setCartOpen,
    closeOptionsModal,
  ]);

  const isManualScrollingRef = useRef(false);
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const activeSectionRef = useRef(activeSection);
  activeSectionRef.current = activeSection;

  const filteredSections = useMemo(() => {
    if (!searchQuery.trim()) return sections;
    const q = searchQuery.trim().toLowerCase();

    return sections
      .map((sec) => ({
        ...sec,
        items: sec.items.filter(
          (it) =>
            it.name.toLowerCase().includes(q) ||
            (it.description && it.description.toLowerCase().includes(q))
        ),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [sections, searchQuery]);

  // فحص السلة تلقائياً واستبعاد أي أصناف تم إيقافها أو لم تعد متوفرة في المطعم
  useEffect(() => {
    if (!sections || sections.length === 0) return;
    const availableProductIds = new Set(
      sections
        .flatMap((s) => s.items)
        .filter((p) => p.available === 'YES' || p.available === true || !p.available)
        .map((p) => p.id)
    );

    const cartItems = useCartStore.getState().items;
    const invalidItems = cartItems.filter((it) => !availableProductIds.has(it.product.id));

    if (invalidItems.length > 0) {
      invalidItems.forEach((it) => {
        useCartStore.getState().removeItem(it.id);
      });
    }
  }, [sections]);

  // متابعة التمرير الرأسي (ScrollSpy) لتحديث القسم النشط تلقائياً أثناء سكرول المنيو
  useEffect(() => {
    if (filteredSections.length === 0) return;

    const checkActiveSection = () => {
      // إذا كان التمرير ناتجاً عن ضغط المستخدم على زر تصنيف، ننتظر انتهاء الحركة السلسة
      if (isManualScrollingRef.current) return;

      // فحص نهاية الصفحة: إذا وصل العميل لآخر المنيو نفعّل القسم الأخير تلقائياً
      const isAtBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 60;

      if (isAtBottom) {
        const lastSec = filteredSections[filteredSections.length - 1];
        if (lastSec && activeSectionRef.current !== lastSec.id) {
          activeSectionRef.current = lastSec.id;
          setActiveSection(lastSec.id);
        }
        return;
      }

      // فحص الأقسام التي وصلت لمنطقة أسفل شريط التنقل المثبت (~170px)
      const offsetThreshold = 175;
      let currentVisibleId = filteredSections[0]?.id || '';

      for (let i = 0; i < filteredSections.length; i++) {
        const sec = filteredSections[i];
        const el = document.getElementById(sec.id);
        if (el) {
          const rect = el.getBoundingClientRect();
          if (rect.top <= offsetThreshold) {
            currentVisibleId = sec.id;
          }
        }
      }

      if (currentVisibleId && currentVisibleId !== activeSectionRef.current) {
        activeSectionRef.current = currentVisibleId;
        setActiveSection(currentVisibleId);
      }
    };

    let isThrottled = false;
    const onScroll = () => {
      if (!isThrottled) {
        window.requestAnimationFrame(() => {
          checkActiveSection();
          isThrottled = false;
        });
        isThrottled = true;
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    // فحص أولي عند التحميل
    checkActiveSection();

    return () => {
      window.removeEventListener('scroll', onScroll);
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    };
  }, [filteredSections]);

  const handleSelectSection = (sectionId: string) => {
    setActiveSection(sectionId);
    activeSectionRef.current = sectionId;
    isManualScrollingRef.current = true;

    if (scrollTimeoutRef.current) {
      clearTimeout(scrollTimeoutRef.current);
    }

    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    // إتاحة الـ Scrollspy مجدداً بعد انتهاء السكرول السلس (Smooth Scroll)
    scrollTimeoutRef.current = setTimeout(() => {
      isManualScrollingRef.current = false;
    }, 750);
  };

  return (
    <div className="min-h-screen bg-[#fffdf7] text-stone-900 flex flex-col font-sans pb-36">
      <Header restaurantInfo={restaurantInfo} />

      {!orderingStatus.isOpen && (
        <div className="bg-rose-600 text-white px-4 py-2.5 text-center text-xs sm:text-sm font-bold shadow-sm">
          <span>🔒 {orderingStatus.badgeText}: {orderingStatus.detailText}</span>
        </div>
      )}

      {!searchQuery && <HeroBanner onOpenDeliveryAreas={() => setAreasModalOpen(true)} />}

      <CategoryBar
        sections={sections}
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
      />

      <main className="max-w-4xl mx-auto px-4 py-6 w-full space-y-10">
        {filteredSections.length === 0 ? (
          <div className="py-20 text-center space-y-2 text-stone-500">
            <p className="text-sm font-bold text-stone-700">لا توجد نتائج تطابق بحثك</p>
            <p className="text-xs">جرب البحث باسم صنف آخر أو تصفح الأقسام</p>
          </div>
        ) : (
          filteredSections.map((sec) => {
            const isOffersSection =
              sec.name.includes('عروض') ||
              sec.name.includes('عرض') ||
              sec.name.toLowerCase().includes('offer');

            if (isOffersSection && !searchQuery) {
              return <SpecialOffersSection key={sec.id} section={sec} />;
            }

            return (
              <section key={sec.id} id={sec.id} className="space-y-2.5 scroll-mt-36">
                <div className="flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#ff2b2b] shrink-0"></span>
                    <h2 className="text-base sm:text-lg font-black text-stone-900">{sec.name}</h2>
                  </div>
                  <span className="text-xs text-stone-500 font-bold">{sec.items.length} وجبة</span>
                </div>

                {/* Unified Inset List (قائمة موحدة لكل قسم) */}
                <div className="bg-white rounded-3xl border border-stone-200 shadow-xs divide-y divide-stone-200 overflow-hidden">
                  {sec.items.map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>
              </section>
            );
          })
        )}
      </main>

      <OptionSelectorModal />
      <DeliveryAreasModal
        isOpen={isAreasModalOpen}
        onClose={() => setAreasModalOpen(false)}
        deliveryAreas={deliveryAreas}
      />
      {!isAreasModalOpen && <FloatingCartBar />}
      <CartDrawer />
      <CheckoutModal
        deliveryAreas={deliveryAreas}
        restaurantInfo={restaurantInfo}
        websiteOrdering={websiteOrdering}
      />
    </div>
  );
};
