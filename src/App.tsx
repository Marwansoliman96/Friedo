import React, { useState, useEffect, useCallback } from 'react';
import { getInitialMenuData, getMenuData, type MenuDataResult } from '@/features/menu/services/menuService';
import { MenuClientShell } from '@/features/menu/components/MenuClientShell';
import { OrderTrackingView } from '@/features/checkout/components/OrderTrackingView';

function getTrackTokenFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  return params.get('track');
}

export function App() {
  const [trackToken, setTrackToken] = useState<string | null>(() => getTrackTokenFromUrl());

  // ⚡ تهيئة الصفحة فوراً بالبيانات الحقيقية للمطعم (زمن انتظار 0 ملّي ثانية - بدون بيانات وهمية أو سكيلتون)
  const [menuData, setMenuData] = useState<MenuDataResult>(() => getInitialMenuData());

  // مزامنة زر الرجوع في المتصفح عند فتح رابط ?track=...
  useEffect(() => {
    const onPopState = () => {
      setTrackToken(getTrackTokenFromUrl());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const openTrackingView = useCallback((token: string) => {
    const clean = token.trim();
    if (!clean) return;
    setTrackToken(clean);
    window.history.pushState({ track: clean }, '', `/?track=${encodeURIComponent(clean)}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const backToMenu = useCallback(() => {
    setTrackToken(null);
    window.history.pushState({}, '', '/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const syncTokenInUrl = useCallback((token: string) => {
    if (!token) return;
    window.history.replaceState({ track: token }, '', `/?track=${encodeURIComponent(token)}`);
  }, []);

  // مزامنة صامتة في الخلفية مع قاعدة البيانات (Stale-While-Revalidate) لتحديث أي أسعار أو أصناف جديدة
  const syncWithDatabase = useCallback(async () => {
    try {
      const freshData = await getMenuData();
      if (freshData && freshData.sections.length > 0) {
        setMenuData(freshData);
      }
    } catch (err: any) {
      console.warn('Background sync notice:', err?.message);
    }
  }, []);

  useEffect(() => {
    syncWithDatabase();
  }, [syncWithDatabase]);

  if (trackToken !== null) {
    return (
      <OrderTrackingView
        initialToken={trackToken}
        restaurantInfo={menuData.restaurantInfo}
        onBackToMenu={backToMenu}
        onTokenChange={syncTokenInUrl}
      />
    );
  }

  // عرض المنيو الحقيقي للعميل فوراً دون أي وميض أو تأخير
  return (
    <MenuClientShell
      restaurantInfo={menuData.restaurantInfo}
      sections={menuData.sections}
      deliveryAreas={menuData.deliveryAreas}
      websiteOrdering={menuData.websiteOrdering}
      onTrackOrder={openTrackingView}
    />
  );
}

export default App;
