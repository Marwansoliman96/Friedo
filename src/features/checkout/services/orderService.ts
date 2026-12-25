import { supabase } from '@/shared/lib/supabase/client';
import { TENANT_ID } from '@/features/menu/services/menuService';
import type {
  CartItem,
  PublicOrderRpcResponse,
  PublicTrackedOrder,
} from '@/shared/types';

export interface SubmitPublicOrderParams {
  customerName: string;
  customerPhone: string;
  deliveryAddress: string | null;
  orderType: 'delivery' | 'pickup' | 'takeaway';
  paymentMethod?: 'cash' | 'card';
  deliveryArea: string | null;
  notes: string | null;
  items: CartItem[];
}

interface RpcSelectedOptionInput {
  id?: string;
  item_name?: string;
  name?: string;
  quantity?: number;
}

function buildRpcSelectedOptions(item: CartItem): RpcSelectedOptionInput[] {
  const selected = item.customizations?.selectedOptions;
  if (selected && selected.length > 0) {
    return selected.map((opt) => ({
      ...(opt.id ? { id: opt.id } : {}),
      item_name: opt.item_name,
      name: opt.item_name,
      quantity: Number(opt.quantity) || 1,
    }));
  }

  const legacyOptions: RpcSelectedOptionInput[] = [];
  if (item.customizations?.size?.name) {
    legacyOptions.push({
      item_name: item.customizations.size.name,
      name: item.customizations.size.name,
      quantity: 1,
    });
  }
  if (item.customizations?.sauce?.name) {
    legacyOptions.push({
      item_name: item.customizations.sauce.name,
      name: item.customizations.sauce.name,
      quantity: 1,
    });
  }
  if (item.customizations?.extras?.length) {
    item.customizations.extras.forEach((ext) => {
      legacyOptions.push({
        item_name: ext.name,
        name: ext.name,
        quantity: Number(ext.quantity) || 1,
      });
    });
  }
  return legacyOptions;
}

/**
 * إرسال الطلب عبر دالة RPC الآمنة submit_public_order في Supabase
 * يحسب السيرفر الأسعار ورسوم التوصيل ويولّد رقم الطلب ورمز التتبع تلقائياً
 */
export async function submitPublicOrder(
  params: SubmitPublicOrderParams
): Promise<{ data: PublicOrderRpcResponse | null; error: string | null }> {
  const pItems = params.items.map((it) => {
    const productId = it.customizations?.product_id || it.product.id;
    return {
      product_id: productId,
      quantity: it.quantity,
      selected_options: buildRpcSelectedOptions(it),
      customizations: {
        ...(it.customizations || {}),
        product_id: productId,
        ...(it.options_summary ? { options_summary: it.options_summary } : {}),
      },
    };
  });

  const rpcPromise = supabase.rpc('submit_public_order', {
    p_tenant_id: TENANT_ID,
    p_customer_name: params.customerName.trim(),
    p_customer_phone: params.customerPhone.trim(),
    p_delivery_address: params.deliveryAddress,
    p_order_type: params.orderType,
    p_payment_method: params.paymentMethod || 'cash',
    p_delivery_area: params.deliveryArea,
    p_notes: params.notes,
    p_order_source: 'website',
    p_items: pItems,
  });

  const timeoutPromise = new Promise<{ data: null; error: { message: string } }>((resolve) =>
    setTimeout(
      () => resolve({ data: null, error: { message: 'انتهت مهلة الاتصال بالخادم، يرجى المحاولة مرة أخرى.' } }),
      8000
    )
  );

  const { data: rawData, error: rpcError } = await Promise.race([rpcPromise, timeoutPromise]);

  if (rpcError) {
    return {
      data: null,
      error: rpcError.message || 'تعذر إرسال الطلب حالياً، يرجى المحاولة مرة أخرى.',
    };
  }

  const parsed: PublicOrderRpcResponse | null = Array.isArray(rawData)
    ? (rawData[0] ?? null)
    : (rawData as PublicOrderRpcResponse | null);

  if (!parsed || parsed.success === false || parsed.error) {
    return {
      data: null,
      error:
        parsed?.message ||
        parsed?.error ||
        'تعذر تأكيد الطلب، يرجى مراجعة البيانات والمحاولة مجدداً.',
    };
  }

  return { data: parsed, error: null };
}

/**
 * جلب بيانات متابعة الطلب عبر دالة RPC الآمنة get_public_order_by_token
 */
export async function getPublicOrderByToken(
  token: string
): Promise<{ order: PublicTrackedOrder | null; error: string | null }> {
  const cleanToken = token.trim().replace(/^#/, '');
  if (!cleanToken) {
    return { order: null, error: 'يرجى إدخال رمز التتبع الخاص بالطلب.' };
  }

  const { data: rawData, error } = await supabase.rpc('get_public_order_by_token', {
    p_tracking_token: cleanToken,
  });

  if (error) {
    return {
      order: null,
      error: error.message || 'تعذر جلب حالة الطلب حالياً، يرجى المحاولة مرة أخرى.',
    };
  }

  const record = Array.isArray(rawData) ? (rawData[0] ?? null) : rawData;
  if (!record || !record.id) {
    return {
      order: null,
      error: 'لم يتم العثور على طلب بهذا الرمز، تأكد من الرابط أو رمز التتبع.',
    };
  }

  const order: PublicTrackedOrder = {
    id: record.id,
    tenant_id: record.tenant_id,
    order_number: record.order_number,
    daily_order_number: record.daily_order_number,
    status: record.status || 'pending',
    order_type: record.order_type || 'delivery',
    total_price: Number(record.total_price) || 0,
    delivery_fee: Number(record.delivery_fee) || 0,
    created_at: record.created_at,
    tracking_token: record.tracking_token || cleanToken,
    items: Array.isArray(record.items) ? record.items : [],
  };

  return { order, error: null };
}
