'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowRight,
  RefreshCw,
  ClipboardCheck,
  ChefHat,
  Bike,
  Store,
  PackageCheck,
  XCircle,
  Check,
  AlertCircle,
  Clock,
  Receipt,
  Share2,
  Phone,
  Search,
} from 'lucide-react';
import Image from '@/shared/components/Image';
import { getPublicOrderByToken } from '../services/orderService';
import type { PublicTrackedOrder, RestaurantInfo } from '@/shared/types';

interface OrderTrackingViewProps {
  initialToken: string;
  restaurantInfo: RestaurantInfo;
  onBackToMenu: () => void;
  onTokenChange?: (token: string) => void;
}

function resolveStepIndex(status: string): number {
  const s = (status || 'pending').toLowerCase();
  if (s === 'cancelled' || s === 'rejected') return -1;
  if (s === 'delivered' || s === 'completed') return 3;
  if (s === 'ready' || s === 'out_for_delivery' || s === 'on_the_way' || s === 'delivering') {
    return 2;
  }
  if (s === 'preparing' || s === 'cooking') return 1;
  return 0;
}

function getStatusBadge(status: string, orderType: string): { label: string; cls: string } {
  const s = (status || 'pending').toLowerCase();
  if (s === 'cancelled' || s === 'rejected') {
    return { label: 'ملغي', cls: 'bg-red-50 text-red-700 border-red-200' };
  }
  if (s === 'delivered' || s === 'completed') {
    return { label: 'تم التسليم', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  if (s === 'out_for_delivery' || s === 'on_the_way' || s === 'delivering') {
    return { label: 'في الطريق إليك', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
  if (s === 'ready') {
    return {
      label: orderType === 'pickup' || orderType === 'takeaway' ? 'جاهز للاستلام' : 'جاهز للتوصيل',
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  if (s === 'preparing' || s === 'cooking') {
    return { label: 'جاري التحضير', cls: 'bg-orange-50 text-orange-700 border-orange-200' };
  }
  return { label: 'تم استلام الطلب', cls: 'bg-stone-100 text-stone-700 border-stone-200' };
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const OrderTrackingView: React.FC<OrderTrackingViewProps> = ({
  initialToken,
  restaurantInfo,
  onBackToMenu,
  onTokenChange,
}) => {
  const [tokenInput, setTokenInput] = useState(initialToken);
  const [order, setOrder] = useState<PublicTrackedOrder | null>(null);
  const [isLoading, setIsLoading] = useState(Boolean(initialToken));
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const loadOrder = useCallback(
    async (token: string, silent = false) => {
      const clean = token.trim();
      if (!clean) return;
      if (!silent) {
        setIsLoading(true);
        setErrorMsg('');
      }

      const { order: fetched, error } = await getPublicOrderByToken(clean);
      if (!silent) setIsLoading(false);

      if (error || !fetched) {
        if (!silent) {
          setOrder(null);
          setErrorMsg(error || 'لم يتم العثور على الطلب');
        }
        return;
      }

      setErrorMsg('');
      setOrder(fetched);
      if (onTokenChange && fetched.tracking_token) {
        onTokenChange(fetched.tracking_token);
      }
    },
    [onTokenChange]
  );

  useEffect(() => {
    setTokenInput(initialToken);
    if (initialToken.trim()) {
      loadOrder(initialToken);
    }
  }, [initialToken, loadOrder]);

  // تحديث تلقائي كل 15 ثانية للطلبات الجارية عبر get_public_order_by_token
  useEffect(() => {
    if (!order?.tracking_token) return;
    const terminal = ['delivered', 'completed', 'cancelled', 'rejected'];
    if (terminal.includes((order.status || '').toLowerCase())) return;

    const timer = setInterval(() => {
      loadOrder(order.tracking_token, true);
    }, 15000);
    return () => clearInterval(timer);
  }, [order?.tracking_token, order?.status, loadOrder]);

  const handleShare = async () => {
    if (!order?.tracking_token) return;
    const url = `${window.location.origin}/?track=${encodeURIComponent(order.tracking_token)}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // ignore
    }
  };

  const displayNumber =
    order?.daily_order_number !== null && order?.daily_order_number !== undefined
      ? String(order.daily_order_number)
      : order?.order_number
        ? String(order.order_number)
        : order?.tracking_token || '';

  const isPickup = order?.order_type === 'pickup' || order?.order_type === 'takeaway';
  const stepIndex = order ? resolveStepIndex(order.status) : 0;
  const badge = order ? getStatusBadge(order.status, order.order_type) : null;

  const steps = [
    { key: 'received', label: 'تم استلام الطلب', icon: ClipboardCheck },
    { key: 'preparing', label: 'جاري التحضير', icon: ChefHat },
    {
      key: 'transit',
      label: isPickup ? 'جاهز للاستلام من الفرع' : 'جاهز وفي الطريق إليك',
      icon: isPickup ? Store : Bike,
    },
    { key: 'delivered', label: 'تم التسليم', icon: PackageCheck },
  ];

  return (
    <div className="min-h-screen bg-[#fffdf7] text-stone-900 flex flex-col font-sans pb-16">
      <header className="sticky top-0 z-40 bg-[#fffdf7]/95 border-b border-stone-200/80 shadow-xs">
        <div className="max-w-2xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onBackToMenu}
              className="h-10 px-3 rounded-xl bg-white border border-stone-200 text-stone-700 hover:text-stone-900 font-bold text-xs flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>المنيو</span>
            </button>
            <div className="flex items-center gap-2">
              <div className="relative w-9 h-9 rounded-full overflow-hidden ring-2 ring-red-500/20 bg-white shrink-0">
                <Image
                  src={restaurantInfo.logo || '/logo.webp'}
                  alt={restaurantInfo.name}
                  fill
                  className="object-cover p-0.5"
                  priority
                />
              </div>
              <div>
                <h1 className="text-sm sm:text-base font-black text-stone-900">متابعة حالة الطلب</h1>
                <p className="text-[11px] text-stone-500 font-medium">{restaurantInfo.name}</p>
              </div>
            </div>
          </div>

          {restaurantInfo.phone && (
            <a
              href={`tel:${restaurantInfo.phone}`}
              className="h-10 px-3 rounded-xl bg-white border border-stone-200 text-stone-700 hover:text-stone-900 flex items-center gap-1.5 text-xs font-bold active:scale-95 transition"
            >
              <Phone className="w-4 h-4 text-[#ff2b2b]" />
              <span className="hidden sm:inline">اتصل بنا</span>
            </a>
          )}
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-5 w-full space-y-4">
        {/* شريط البحث عن رمز التتبع */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadOrder(tokenInput);
          }}
          className="bg-white border border-stone-200 rounded-2xl p-3 flex gap-2 shadow-2xs"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="أدخل رمز التتبع (مثال: ORD_...)"
              className="w-full min-h-[42px] bg-stone-50 border border-stone-200 rounded-xl pr-9 pl-3 text-xs text-stone-900 placeholder-stone-400 focus:outline-none focus:border-red-500 focus:bg-white"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="min-h-[42px] px-4 rounded-xl bg-[#ff2b2b] hover:bg-[#e02424] text-white font-black text-xs active:scale-95 transition disabled:opacity-50 cursor-pointer shrink-0"
          >
            {isLoading ? 'جارٍ البحث...' : 'متابعة'}
          </button>
        </form>

        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
        )}

        {isLoading && !order && (
          <div className="bg-white border border-stone-200 rounded-3xl p-6 space-y-3 animate-pulse">
            <div className="h-5 w-36 bg-stone-200 rounded" />
            <div className="h-24 bg-stone-100 rounded-2xl" />
            <div className="h-32 bg-stone-100 rounded-2xl" />
          </div>
        )}

        {order && (
          <>
            <section className="bg-white border border-stone-200 rounded-3xl p-5 space-y-5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-stone-100">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-stone-500 font-bold">رقم الطلب:</span>
                    <span className="text-lg font-black font-mono text-[#ff2b2b]" dir="ltr">
                      #{displayNumber}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-stone-500">
                    <Clock className="w-3.5 h-3.5" />
                    <span>{formatDateTime(order.created_at)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {badge && (
                    <span className={`px-3 py-1 rounded-full text-xs font-black border ${badge.cls}`}>
                      {badge.label}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => loadOrder(order.tracking_token)}
                    aria-label="تحديث الحالة"
                    className="w-9 h-9 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center active:scale-95 transition cursor-pointer"
                  >
                    <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    type="button"
                    onClick={handleShare}
                    aria-label="نسخ رابط المتابعة"
                    className="w-9 h-9 rounded-xl bg-stone-100 hover:bg-stone-200 text-stone-700 flex items-center justify-center active:scale-95 transition cursor-pointer"
                  >
                    {copiedLink ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Share2 className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {stepIndex === -1 ? (
                <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center gap-3">
                  <XCircle className="w-6 h-6 text-red-600 shrink-0" />
                  <div>
                    <h4 className="text-sm font-black text-red-800">تم إلغاء الطلب</h4>
                    <p className="text-xs text-red-600">للاستفسار يرجى التواصل مع المطعم.</p>
                  </div>
                </div>
              ) : (
                <div className="space-y-0">
                  {steps.map((step, idx) => {
                    const Icon = step.icon;
                    const isDone = idx < stepIndex || (stepIndex === 3 && idx === 3);
                    const isActive = idx === stepIndex && stepIndex < 3;
                    const isLast = idx === steps.length - 1;
                    return (
                      <div key={step.key} className="relative flex items-center gap-3.5">
                        {!isLast && (
                          <div
                            className={`absolute right-[17px] top-9 bottom-0 w-0.5 ${
                              idx < stepIndex ? 'bg-emerald-500' : 'bg-stone-200'
                            }`}
                          />
                        )}
                        <div
                          className={`relative z-10 w-9 h-9 rounded-full flex items-center justify-center shrink-0 border-2 ${
                            isDone
                              ? 'bg-emerald-500 border-emerald-500 text-white'
                              : isActive
                                ? 'bg-[#ff2b2b] border-[#ff2b2b] text-white ring-4 ring-red-100'
                                : 'bg-stone-50 border-stone-200 text-stone-400'
                          }`}
                        >
                          {isDone && idx < stepIndex ? (
                            <Check className="w-4 h-4 stroke-[2.5]" />
                          ) : (
                            <Icon className="w-4 h-4" />
                          )}
                        </div>
                        <div className={`flex-1 ${isLast ? 'py-1.5' : 'pb-5 pt-1.5'} flex items-center gap-2`}>
                          <span
                            className={`text-xs sm:text-sm font-black ${
                              isDone || isActive ? 'text-stone-900' : 'text-stone-400'
                            }`}
                          >
                            {step.label}
                          </span>
                          {isActive && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-[#ff2b2b] border border-red-200">
                              الآن
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {copiedLink && (
                <p className="text-[11px] font-bold text-emerald-600 text-center">
                  تم نسخ رابط متابعة الطلب!
                </p>
              )}
            </section>

            <section className="bg-white border border-stone-200 rounded-3xl p-5 space-y-3.5 shadow-xs">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-stone-900 flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#ff2b2b]" />
                  <span>تفاصيل الأصناف</span>
                </h3>
                <span className="text-[11px] font-bold text-stone-600 bg-stone-100 px-2.5 py-1 rounded-full">
                  {isPickup ? 'استلام من الفرع' : 'توصيل منزلي'}
                </span>
              </div>

              {order.items.length > 0 && (
                <div className="divide-y divide-stone-100 border border-stone-200/80 rounded-2xl overflow-hidden">
                  {order.items.map((item, idx) => (
                    <div key={`${item.product_name}_${idx}`} className="p-3 flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="min-w-[24px] h-6 px-1.5 rounded-lg bg-red-50 text-[#ff2b2b] text-xs font-black inline-flex items-center justify-center">
                            {item.quantity}×
                          </span>
                          <span className="text-xs sm:text-sm font-bold text-stone-900">
                            {item.product_name}
                          </span>
                        </div>
                        {item.notes && (
                          <p className="text-[11px] text-stone-500 pr-8">{item.notes}</p>
                        )}
                      </div>
                      <span className="text-xs sm:text-sm font-black text-stone-900 shrink-0">
                        {item.total_price} {restaurantInfo.currency}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="bg-stone-50 p-3.5 rounded-2xl border border-stone-200 space-y-1.5 text-xs">
                {!isPickup && (
                  <div className="flex justify-between text-stone-600 font-medium">
                    <span>رسوم التوصيل</span>
                    <span className="font-bold text-red-600">
                      +{order.delivery_fee} {restaurantInfo.currency}
                    </span>
                  </div>
                )}
                <div className="flex justify-between font-black text-sm text-stone-900 pt-1">
                  <span>الإجمالي النهائي</span>
                  <span className="text-red-600 text-base">
                    {order.total_price} {restaurantInfo.currency}
                  </span>
                </div>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
};
