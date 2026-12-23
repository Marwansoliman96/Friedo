'use client';

import React from 'react';
import Image from '@/shared/components/Image';
import { Plus, Check, Flame, Sparkles, Users } from 'lucide-react';
import { useSafeCart } from '@/features/cart/store/useCartStore';
import type { Product } from '@/shared/types';

interface SpecialOfferCardProps {
  product: Product;
  index?: number;
}

export const SpecialOfferCard: React.FC<SpecialOfferCardProps> = ({ product, index = 0 }) => {
  const { openOptionsModal, items } = useSafeCart();

  const isAvailable = product.available === 'YES' || product.available === true || !product.available;

  const cartQty = items
    .filter((it) => it.product.id === product.id)
    .reduce((sum, it) => sum + it.quantity, 0);

  const handleAction = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isAvailable) return;
    openOptionsModal(product);
  };

  // شارة مميزة لكل عرض توضع أسفل الصورة حتى لا تحجب عنوان البوستر
  const getOfferBadge = () => {
    const name = product.name || '';
    if (name.includes('الفرايد')) {
      return {
        text: 'الأكثر طلباً',
        icon: Flame,
        badgeClass: 'bg-red-50 text-[#ff2b2b] border-red-200',
      };
    }
    if (name.includes('التوفير')) {
      return {
        text: 'أفضل توفير',
        icon: Sparkles,
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
      };
    }
    if (name.includes('العيلة')) {
      return {
        text: 'لمّة العيلة',
        icon: Users,
        badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      };
    }
    return {
      text: index === 0 ? 'الأكثر طلباً' : 'عرض حصري',
      icon: Flame,
      badgeClass: 'bg-red-50 text-[#ff2b2b] border-red-200',
    };
  };

  const badge = getOfferBadge();
  const BadgeIcon = badge.icon;

  return (
    <article
      onClick={isAvailable ? handleAction : undefined}
      className={`special-offer-card group w-[82vw] max-w-[310px] sm:w-[290px] md:w-[305px] snap-center shrink-0 flex flex-col justify-between select-none bg-white border rounded-2xl overflow-hidden transition-all duration-200 ${
        isAvailable
          ? 'cursor-pointer border-red-100 hover:border-red-300 shadow-sm hover:shadow-md'
          : 'cursor-not-allowed opacity-65 grayscale-[25%] border-stone-200 shadow-none'
      }`}
    >
      {/* 1. بوستر مربع كامل 1:1 بدون قص أو شارة علوية يمين تغطي عنوان العرض */}
      <div className="relative w-full aspect-square bg-stone-100 overflow-hidden">
        {product.image_url ? (
          <Image
            src={product.image_url}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 82vw, 310px"
            style={{ objectFit: 'cover' }}
            priority={index === 0}
            className={isAvailable ? 'group-hover:scale-104 transition-transform duration-500 ease-out' : ''}
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-stone-400 text-xs font-bold">
            صورة العرض
          </div>
        )}

        {/* شارة عدم التوفر عند إيقاف الصنف */}
        {!isAvailable && (
          <div className="absolute top-2.5 left-2.5 z-10 bg-black/75 backdrop-blur-md border border-white/20 text-red-300 text-[11px] font-bold px-2.5 py-0.5 rounded-full shadow-md">
            غير متوفر حالياً
          </div>
        )}

        {/* شارة الكمية في السلة إن وجدت */}
        {isAvailable && cartQty > 0 && (
          <div className="absolute top-2.5 left-2.5 z-10 bg-[#ff2b2b] text-white text-[11px] font-black px-2.5 py-0.5 rounded-full shadow-md flex items-center gap-1">
            <Check className="w-3 h-3 stroke-[3]" />
            <span>{cartQty} بالسلة</span>
          </div>
        )}
      </div>

      {/* 2. تفاصيل العرض والشارة وزر الطلب الأحمر أسفل البوستر */}
      <div className="p-3 sm:p-3.5 space-y-2.5 bg-white flex flex-col justify-between flex-1">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-black text-stone-900 group-hover:text-[#ff2b2b] transition-colors line-clamp-1 leading-snug">
              {product.name}
            </h3>
            {isAvailable && (
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold shrink-0 ${badge.badgeClass}`}
              >
                <BadgeIcon className="w-3 h-3 shrink-0" />
                <span>{badge.text}</span>
              </span>
            )}
          </div>
          {product.description && (
            <p className="text-[11px] sm:text-xs text-stone-600 line-clamp-2 leading-relaxed">
              {product.description}
            </p>
          )}
        </div>

        {/* السعر وزر الطلب الأحمر البارز */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-stone-100">
          <div className="flex items-baseline gap-1">
            <span className="text-lg font-black text-[#ff2b2b] tracking-tight">
              {product.base_price}
            </span>
            <span className="text-[11px] font-bold text-stone-500">ج.م</span>
          </div>

          {!isAvailable ? (
            <button
              type="button"
              disabled
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl text-xs font-bold bg-stone-100 text-stone-400 border border-stone-200 cursor-not-allowed select-none"
            >
              <span>غير متاح</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleAction}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black bg-[#ff2b2b] hover:bg-[#e02424] text-white shadow-sm shadow-red-500/25 active:scale-95 transition-all duration-150 cursor-pointer"
              aria-label={`اطلب ${product.name}`}
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>اطلب العرض</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
};
