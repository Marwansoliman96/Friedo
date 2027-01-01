import { supabase } from '@/shared/lib/supabase/client';
import type { Product, ProductOption, MenuSection, DeliveryArea, RestaurantInfo, WebsiteOrderingSettings, WebsiteOrderingMode } from '@/shared/types';
import fallbackData from '@/data/friedo_data.json';
import fallbackMenu from '@/data/menu_fallback.json';

export const DEFAULT_WEBSITE_ORDERING_SETTINGS: WebsiteOrderingSettings = {
  orderingMode: 'force_open',
  openTime: '12:00',
  closeTime: '04:00',
  enableDelivery: true,
  enablePickup: true,
};

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function normalizeWebsiteOrderingSettings(
  raw?: Partial<WebsiteOrderingSettings> | null
): WebsiteOrderingSettings {
  const mode = raw?.orderingMode;
  const orderingMode: WebsiteOrderingMode =
    mode === 'force_open' || mode === 'force_closed' || mode === 'schedule'
      ? mode
      : DEFAULT_WEBSITE_ORDERING_SETTINGS.orderingMode;

  const openTime =
    typeof raw?.openTime === 'string' && TIME_PATTERN.test(raw.openTime.trim())
      ? raw.openTime.trim()
      : DEFAULT_WEBSITE_ORDERING_SETTINGS.openTime;

  const closeTime =
    typeof raw?.closeTime === 'string' && TIME_PATTERN.test(raw.closeTime.trim())
      ? raw.closeTime.trim()
      : DEFAULT_WEBSITE_ORDERING_SETTINGS.closeTime;

  return {
    orderingMode,
    openTime,
    closeTime,
    enableDelivery: typeof raw?.enableDelivery === 'boolean' ? raw.enableDelivery : true,
    enablePickup: typeof raw?.enablePickup === 'boolean' ? raw.enablePickup : true,
  };
}

function formatTime24ToArabic12h(timeStr: string): string {
  const match = TIME_PATTERN.exec(timeStr.trim());
  if (!match) return timeStr;
  const hour24 = Number(match[1]);
  const minute = match[2];
  const period = hour24 >= 12 ? 'م' : 'ص';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${period}`;
}

export function evaluateWebsiteOrderingStatus(
  settings?: WebsiteOrderingSettings | null,
  referenceDate: Date = new Date()
): { isOpen: boolean; badgeText: string; detailText: string } {
  const s = normalizeWebsiteOrderingSettings(settings);
  const hasAnyChannel = s.enableDelivery || s.enablePickup;

  if (!hasAnyChannel) {
    return {
      isOpen: false,
      badgeText: 'مغلق حالياً',
      detailText: 'تم إيقاف التوصيل والاستلام مؤقتاً — المنيو للتصفح فقط',
    };
  }

  if (s.orderingMode === 'force_closed') {
    return {
      isOpen: false,
      badgeText: 'مغلق مؤقتاً',
      detailText: 'استقبال الطلبات الأونلاين موقوف مؤقتاً من إدارة المطعم',
    };
  }

  if (s.orderingMode === 'force_open') {
    return {
      isOpen: true,
      badgeText: 'مفتوح للطلب',
      detailText: 'متاح لاستقبال الطلبات الآن',
    };
  }

  // Schedule mode using Africa/Cairo timezone
  let hour = referenceDate.getHours();
  let minute = referenceDate.getMinutes();
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Africa/Cairo',
      hourCycle: 'h23',
      hour: '2-digit',
      minute: '2-digit',
    }).formatToParts(referenceDate);
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? NaN);
    const m = Number(parts.find((p) => p.type === 'minute')?.value ?? NaN);
    if (Number.isFinite(h) && Number.isFinite(m)) {
      hour = h === 24 ? 0 : h;
      minute = m;
    }
  } catch {
    // fallback to device clock
  }

  const nowMinutes = hour * 60 + minute;
  const [oh, om] = s.openTime.split(':').map(Number);
  const [ch, cm] = s.closeTime.split(':').map(Number);
  const openMinutes = oh * 60 + om;
  const closeMinutes = ch * 60 + cm;

  const isWithinSchedule =
    openMinutes === closeMinutes
      ? true
      : openMinutes < closeMinutes
        ? nowMinutes >= openMinutes && nowMinutes < closeMinutes
        : nowMinutes >= openMinutes || nowMinutes < closeMinutes;

  const openLabel = formatTime24ToArabic12h(s.openTime);
  const closeLabel = formatTime24ToArabic12h(s.closeTime);

  if (isWithinSchedule) {
    return {
      isOpen: true,
      badgeText: 'مفتوح للطلب',
      detailText: `مفتوح الآن (${openLabel} - ${closeLabel})`,
    };
  }

  return {
    isOpen: false,
    badgeText: 'مغلق حالياً',
    detailText: `خارج مواعيد الطلب (يفتح الساعة ${openLabel} حتى ${closeLabel})`,
  };
}

const env = (import.meta.env || {}) as Record<string, string | undefined>;

export const TENANT_ID =
  env.VITE_TENANT_ID ||
  env.NEXT_PUBLIC_TENANT_ID ||
  'b22f93a5-a92a-440c-ad9b-4d24eb33ce43';

const CACHE_KEY = 'friedo_menu_cache_v4';

export const defaultRestaurantInfo: RestaurantInfo = {
  name: env.VITE_RESTAURANT_NAME || 'Friedo',
  description: 'طعم مايتنسيش!',
  logo: '/logo.webp',
  themeColor: '#ff2b2b',
  phone: env.VITE_RESTAURANT_PHONE || '201284843300',
  currency: 'ج.م',
};

export interface MenuDataResult {
  restaurantInfo: RestaurantInfo;
  sections: MenuSection[];
  allProducts: Product[];
  deliveryAreas: DeliveryArea[];
  websiteOrdering?: WebsiteOrderingSettings;
}

/**
 * دالة مركزية لمعالجة وتجميع بيانات المنيو والخيارات ومناطق التوصيل بسرعة فائقة
 */
export function processMenuData(
  rawProducts: any[],
  rawOptions: any[],
  rawAreas: any[],
  restaurantInfo: RestaurantInfo = defaultRestaurantInfo
): MenuDataResult {
  const optionsList: ProductOption[] = rawOptions || [];

  // دمج الخيارات ومطابقتها حصرياً ومستقلاً برقم الوجبة الفعلي
  const enrichedProducts: Product[] = (rawProducts || []).map((p) => {
    const matched = optionsList
      .filter((opt) => opt.product_id === p.id)
      .sort((a, b) => {
        const orderA = Number(a.display_order) || 0;
        const orderB = Number(b.display_order) || 0;
        if (orderA !== orderB && (orderA > 0 || orderB > 0)) {
          if (orderA === 0) return 1;
          if (orderB === 0) return -1;
          return orderA - orderB;
        }
        if (a.created_at && b.created_at) {
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        }
        return 0;
      });

    let cleanImage = (p.image_url || '').trim();
    if (cleanImage.includes('assets/images/')) {
      cleanImage = cleanImage.replace('assets/images/', '/images/');
    } else if (cleanImage && !cleanImage.startsWith('http')) {
      if (cleanImage.startsWith('/')) {
        if (!cleanImage.startsWith('/images/') && !cleanImage.startsWith('/logo')) {
          cleanImage = `/images${cleanImage}`;
        }
      } else {
        cleanImage = `/images/${cleanImage}`;
      }
    }

    // استخدام صيغة WebP فائقة السرعة وتوحيد حروف المسار المحلي لتوافق سيرفرات Linux/Vercel
    if (cleanImage && !cleanImage.startsWith('http')) {
      cleanImage = cleanImage.replace(/\.(png|jpe?g)$/i, '.webp').toLowerCase();
    }

    return {
      ...p,
      image_url: cleanImage,
      options: matched,
    };
  });

  // تجميع المنتجات وترتيبها ديناميكياً داخل أقسام المنيو
  const sectionMap = new Map<string, { order: number; items: Product[] }>();

  enrichedProducts.forEach((prod) => {
    const cat = prod.category || 'أصناف متنوعة';
    if (!sectionMap.has(cat)) {
      sectionMap.set(cat, {
        order: prod.category_order || 999,
        items: [],
      });
    }
    sectionMap.get(cat)!.items.push(prod);
  });

  const sortedSections = Array.from(sectionMap.entries()).sort(
    (a, b) => a[1].order - b[1].order
  );

  let sIndex = 1;
  const sections: MenuSection[] = sortedSections.map(([name, { order, items }]) => ({
    id: `sec_${sIndex++}`,
    name,
    order,
    items,
  }));

  const deliveryAreas: DeliveryArea[] = (rawAreas || []).map((a: any, idx: number) => ({
    id: a.id || `area_${idx + 1}`,
    name: a.name,
    fee: Number(a.fee) || 0,
    tenant_id: a.tenant_id || TENANT_ID,
  }));

  return {
    restaurantInfo,
    sections,
    allProducts: enrichedProducts,
    deliveryAreas,
  };
}

/**
 * ⚡ جلب البيانات الحقيقية فوراً لتهيئة الصفحة (0 ملّي ثانية زمن انتظار وبدون أي شاشة تحميل أو بيانات وهمية)
 */
export function getInitialMenuData(): MenuDataResult {
  // 1. تنظيف أي نسخ كاش قديمة من v1 و v2 لضمان ظهور أحدث البيانات ومنع اهتزاز التخطيط (CLS)
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem('friedo_menu_cache_v1');
      localStorage.removeItem('friedo_menu_cache_v2');
      localStorage.removeItem('friedo_menu_cache_v3');
    } catch {}
  }

  // 2. استرجاع الكاش المحلي للمستخدم إن وجد لسرعة قصوى
  if (typeof window !== 'undefined') {
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.sections && parsed.sections.length > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
  }

  // 2. استخدام قائمة طعام فرايدو الحقيقية والمرفقة مسبقاً في المشروع فوراً
  const defaultProducts = ((fallbackMenu as any).products || []).filter(
    (p: any) => p.available === 'YES' || p.available === true
  );
  const defaultOptions = (fallbackMenu as any).options || [];
  const defaultAreas = ((fallbackData as any).deliveryAreas || []).map((a: any, idx: number) => ({
    id: `area_fallback_${idx + 1}`,
    name: a.name,
    fee: Number(a.fee) || 0,
    tenant_id: TENANT_ID,
  }));

  return processMenuData(defaultProducts, defaultOptions, defaultAreas, defaultRestaurantInfo);
}

/**
 * جلب وتحديث بيانات المنيو في الخلفية بالتوازي (Parallel Fetching) عبر Promise.all
 */
export async function getMenuData(): Promise<MenuDataResult> {
  const fallbackProducts = ((fallbackMenu as any).products || []).filter(
    (p: any) => p.available === 'YES' || p.available === true
  );
  const fallbackOptions = (fallbackMenu as any).options || [];
  const fallbackAreas = ((fallbackData as any).deliveryAreas || []).map((a: any, idx: number) => ({
    id: `area_fallback_${idx + 1}`,
    name: a.name,
    fee: Number(a.fee) || 0,
    tenant_id: TENANT_ID,
  }));

  try {
    // استدعاء جداول Supabase بالتوازي التام لتوفير 60-70% من وقت الشبكة
    const [prodRes, optRes, areaRes, settingsRes] = await Promise.all([
      supabase
        .from('products')
        .select('*')
        .eq('tenant_id', TENANT_ID)
        .eq('available', 'YES')
        .order('category_order', { ascending: true })
        .order('display_order', { ascending: true }),
      supabase
        .from('options')
        .select('*')
        .eq('tenant_id', TENANT_ID)
        .order('display_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('delivery_areas')
        .select('*')
        .eq('tenant_id', TENANT_ID),
      supabase
        .from('store_settings')
        .select('setting_key, setting_value')
        .eq('tenant_id', TENANT_ID)
        .in('setting_key', ['general_store_settings', 'website_ordering_settings']),
    ]);

    const dbProducts =
      prodRes.data && prodRes.data.length > 0
        ? prodRes.data.filter((p: any) => p.available === 'YES' || p.available === true)
        : fallbackProducts;

    const dbOptions =
      optRes.data && optRes.data.length > 0 ? optRes.data : fallbackOptions;

    const dbAreas =
      areaRes.data && areaRes.data.length > 0 ? areaRes.data : fallbackAreas;

    const settingsRows = (settingsRes?.data || []) as Array<{
      setting_key: string;
      setting_value: any;
    }>;
    const generalRow = settingsRows.find((r) => r.setting_key === 'general_store_settings');
    const websiteRow = settingsRows.find((r) => r.setting_key === 'website_ordering_settings');

    const rawStore = (generalRow?.setting_value || {}) as {
      storeName?: string;
      phone?: string;
      logoBase64?: string;
    };

    const resolvedRestaurantInfo: RestaurantInfo = {
      ...defaultRestaurantInfo,
      ...(rawStore.storeName?.trim() ? { name: rawStore.storeName.trim() } : {}),
      ...(rawStore.phone?.trim() ? { phone: rawStore.phone.trim() } : {}),
      ...(rawStore.logoBase64?.trim() ? { logo: rawStore.logoBase64.trim() } : {}),
    };

    const websiteOrdering = websiteRow?.setting_value
      ? normalizeWebsiteOrderingSettings(websiteRow.setting_value)
      : DEFAULT_WEBSITE_ORDERING_SETTINGS;

    const result: MenuDataResult = {
      ...processMenuData(dbProducts, dbOptions, dbAreas, resolvedRestaurantInfo),
      websiteOrdering,
    };

    // حفظ النتيجة الحديثة في الكاش المحلي للمتصفح
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(result));
      } catch {
        // ignore
      }
    }

    return result;
  } catch (err) {
    console.warn('Notice during Supabase parallel fetch, applying offline real data:', err);
    return processMenuData(fallbackProducts, fallbackOptions, fallbackAreas, defaultRestaurantInfo);
  }
}
