import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios';

const baseURL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000/api/v1';
export const api = axios.create({
  baseURL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' }
});

let accessToken: string | null = null;
let refreshRequest: Promise<string | null> | null = null;
export const setAccessToken = (token: string | null) => { accessToken = token; };

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  response => response,
  async (error: AxiosError) => {
    const original = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    if (error.response?.status !== 401 || !original || original._retry ||
        original.url?.includes('/auth/login') || original.url?.includes('/auth/admin/login') || original.url?.includes('/auth/register') ||
        original.url?.includes('/auth/refresh')) return Promise.reject(error);
    original._retry = true;
    try {
      refreshRequest ??= api.post('/auth/refresh').then(({ data }) => {
        const token = data.data.accessToken as string;
        setAccessToken(token);
        return token;
      }).catch(() => { setAccessToken(null); return null; }).finally(() => { refreshRequest = null; });
      const token = await refreshRequest;
      if (!token) return Promise.reject(error);
      original.headers.Authorization = `Bearer ${token}`;
      return api(original);
    } catch { return Promise.reject(error); }
  }
);

export type ApiProduct = {
  id: string; name: string; description?: string | null;
  brand: { name: string }; category: { name: string };
  images: { imageUrl: string; isPrimary: boolean; sortOrder: number }[];
  variants: { id: string; sku: string; price: string | number; stockQuantity: number; reservedQuantity: number; availableQuantity?: number; attributes: unknown }[];
};
export type StoreProduct = {
  id: string; variantId: string; name: string; brand: string; category: string;
  price: number; image: string; description: string; stock: number;
  variants: ApiProduct['variants'];
};
export const fallbackProductImage = (category: string) => {
  const key = category.toLowerCase();
  if (key.includes('laptop') || key.includes('máy tính')) return 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=900&q=85';
  if (key.includes('điện thoại')) return 'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=900&q=85';
  if (key.includes('tablet') || key.includes('máy tính bảng')) return 'https://images.unsplash.com/photo-1544244015-0df4b3ffc6b0?w=900&q=85';
  if (key.includes('âm thanh')) return 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=900&q=85';
  if (key.includes('màn hình')) return 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=900&q=85';
  return 'https://images.unsplash.com/photo-1498049794561-7780e7231661?w=900&q=85';
};
export const normalizeProduct = (p: ApiProduct): StoreProduct => {
  const variants = [...(p.variants ?? [])].sort((a,b) => Number(a.price)-Number(b.price));
  const selected = variants[0];
  return {
    id: p.id, variantId: selected?.id ?? '', name: p.name, brand: p.brand?.name ?? '',
    category: p.category?.name ?? '', price: Number(selected?.price ?? 0),
    image: p.images?.find(x => x.isPrimary)?.imageUrl ?? p.images?.[0]?.imageUrl ?? fallbackProductImage(p.category?.name ?? ''),
    description: p.description ?? '', stock: selected ? (selected.availableQuantity ?? selected.stockQuantity-selected.reservedQuantity) : 0,
    variants
  };
};
export const getProducts = async (params: Record<string, string | number> = {}) => {
  const { data } = await api.get('/catalog/products', { params: { limit: 48, ...params } });
  return (data.data as ApiProduct[]).map(normalizeProduct);
};
export const getProductPage = async (params: Record<string, string | number | undefined> = {}) => {
  const { data } = await api.get('/catalog/products', { params: { page: 1, pageSize: 12, ...params } });
  return { items: (data.data as ApiProduct[]).map(normalizeProduct), pagination: data.pagination as { page: number; pageSize: number; total: number; totalPages: number } };
};
export const getCatalogCategories = async () => (await api.get('/catalog/categories')).data.data;
export const getCatalogBrands = async () => (await api.get('/catalog/brands')).data.data;
export const getProduct = async (id: string) => {
  const { data } = await api.get(`/catalog/products/${id}`);
  return normalizeProduct(data.data as ApiProduct);
};
export const getCart = async () => {
  const { data } = await api.get('/cart');
  return data.data;
};
export const addCartItem = async (variantId: string, quantity = 1) =>
  (await api.post('/cart/items', { productVariantId: variantId, quantity })).data;
export const updateCartItem = async (itemId: string, quantity: number) =>
  (await api.patch(`/cart/items/${itemId}`, { quantity })).data;
export const removeCartItem = async (itemId: string) => api.delete(`/cart/items/${itemId}`);
export const registerAccount = async (input: {fullName:string;email:string;phone:string;password:string}) =>
  (await api.post('/auth/register', input)).data.data;
export const loginAccount = async (input: {email:string;password:string}) =>
  (await api.post('/auth/login', input)).data.data;
export const loginAdminAccount = async (input: {email:string;password:string}) =>
  (await api.post('/auth/admin/login', input)).data.data;
export const refreshSession = async () => {
  const { data } = await api.post('/auth/refresh');
  return data.data;
};
export const getCurrentUser = async () => (await api.get('/auth/me')).data.data;
export const logoutAccount = async () => api.post('/auth/logout');
export const createOrder = async (input: {
  addressId?: string; recipientName?:string;recipientPhone?:string;province?:string;ward?:string;addressDetail?:string;paymentMethod:'COD'|'MOMO';promotionCode?:string;idempotencyKey:string
}) => (await api.post('/orders', input)).data.data;

// Customer account and order APIs
export const getMyProfile = async () => (await api.get('/users/me')).data.data;
export const updateMyProfile = async (input: { fullName: string; phone: string }) => (await api.patch('/users/me', input)).data.data;
export const getMyAddresses = async () => (await api.get('/users/me/addresses')).data.data;
export const createMyAddress = async (input: Record<string, unknown>) => (await api.post('/users/me/addresses', input)).data.data;
export const updateMyAddress = async (id: string, input: Record<string, unknown>) => (await api.patch(`/users/me/addresses/${id}`, input)).data.data;
export const deleteMyAddress = async (id: string) => api.delete(`/users/me/addresses/${id}`);
export const changeMyPassword = async (input: { currentPassword: string; newPassword: string; confirmPassword: string }) => (await api.patch('/users/me/password', input)).data.data;
export const getMyOrders = async () => (await api.get('/orders')).data.data;
export const getMyOrder = async (id: string) => (await api.get(`/orders/${id}`)).data.data;
export const cancelMyOrder = async (id: string, reason: string) => (await api.post(`/orders/${id}/cancel`, { reason })).data.data;
export const updatePendingOrderAddress = async (id: string, input: Record<string, unknown>) => (await api.patch(`/users/me/orders/${id}/shipping-address`, input)).data.data;
export const createMomoPayment = async (orderId: string, idempotencyKey: string) => (await api.post(`/orders/${orderId}/payments/momo`, { idempotencyKey })).data.data;
export const completeMockPayment = async (paymentId: string) => (await api.post(`/payments/mock/${paymentId}/complete`)).data.data;
export const getShippingFee = async () => (await api.get('/admin/settings/shipping-fee')).data.data;
export const getPublicShippingFee = async () => (await api.get('/store/shipping-fee')).data.data;
export const previewCartPromotion = async (code: string) => (await api.post('/cart/promotion', { code })).data.data;

// Admin catalog, inventory, customers and order operations
export const adminGetDashboard = async () => (await api.get('/admin/dashboard')).data.data;
export const adminGetProducts = async (params: Record<string, unknown> = {}) => (await api.get('/admin/products', { params })).data;
export const adminCreateProduct = async (input: Record<string, unknown>) => (await api.post('/admin/products', input)).data.data;
export const adminUpdateProduct = async (id: string, input: Record<string, unknown>) => (await api.patch(`/admin/products/${id}`, input)).data.data;
export const adminSetProductStatus = async (id: string, status: 'ACTIVE' | 'INACTIVE') => (await api.patch(`/admin/products/${id}/status`, { status })).data.data;
export const adminGetCategories = async () => (await api.get('/admin/categories')).data.data;
export const adminCreateCategory = async (input: Record<string, unknown>) => (await api.post('/admin/categories', input)).data.data;
export const adminUpdateCategory = async (id: string, input: Record<string, unknown>) => (await api.patch(`/admin/categories/${id}`, input)).data.data;
export const adminGetBrands = async () => (await api.get('/admin/brands')).data.data;
export const adminCreateBrand = async (input: Record<string, unknown>) => (await api.post('/admin/brands', input)).data.data;
export const adminUpdateBrand = async (id: string, input: Record<string, unknown>) => (await api.patch(`/admin/brands/${id}`, input)).data.data;
export const adminGetVariants = async (productId: string) => (await api.get(`/admin/products/${productId}/variants`)).data.data;
export const adminCreateVariant = async (productId: string, input: Record<string, unknown>) => (await api.post(`/admin/products/${productId}/variants`, input)).data.data;
export const adminUpdateVariant = async (id: string, input: Record<string, unknown>) => (await api.patch(`/admin/variants/${id}`, input)).data.data;
export const adminGetInventory = async (params: Record<string, unknown> = {}) => (await api.get('/admin/inventory', { params })).data;
export const adminGetInventoryTransactions = async (params: Record<string, unknown> = {}) => (await api.get('/admin/inventory/transactions', { params })).data;
export const adminAdjustInventory = async (input: Record<string, unknown>) => (await api.post('/admin/inventory/adjustments', input)).data.data;
export const adminGetCustomers = async (params: Record<string, unknown> = {}) => (await api.get('/admin/customers', { params })).data;
export const adminGetCustomer = async (id: string) => (await api.get(`/admin/customers/${id}`)).data.data;
export const adminSetCustomerStatus = async (id: string, status: 'ACTIVE' | 'LOCKED') => (await api.patch(`/admin/customers/${id}/status`, { status })).data.data;
export const adminGetOrders = async (params: Record<string, unknown> = {}) => (await api.get('/admin/orders', { params })).data.data;
export const adminGetOrder = async (id: string) => (await api.get(`/admin/orders/${id}`)).data.data;
export const adminConfirmOrder = async (id: string) => (await api.post(`/admin/orders/${id}/confirm`)).data.data;
export const adminCancelOrder = async (id: string, reason: string) => (await api.post(`/admin/orders/${id}/cancel`, { reason })).data.data;
export const adminConfirmCod = async (id: string, amount: number) => (await api.post(`/admin/orders/${id}/cod-payment/confirm`, { collectedAmount: amount, idempotencyKey: `cod-${id}-${Date.now()}` })).data.data;
export const adminGetShipments = async (id: string) => (await api.get(`/admin/orders/${id}/shipments`)).data.data;
export const adminCreateShipment = async (id: string) => (await api.post(`/admin/orders/${id}/shipments`)).data.data;
export const adminUpdateShipment = async (id: string, status: string, note?: string) => (await api.patch(`/admin/shipments/${id}/status`, { status, note })).data.data;
export const adminGetPromotions = async () => (await api.get('/admin/promotions')).data.data;
export const adminCreatePromotion = async (input: Record<string, unknown>) => (await api.post('/admin/promotions', input)).data.data;
export const adminUpdatePromotion = async (id: string, input: Record<string, unknown>) => (await api.patch(`/admin/promotions/${id}`, input)).data.data;
export const adminGetPayments = async () => (await api.get('/admin/payments')).data.data;
export const adminGetRefunds = async () => (await api.get('/admin/refunds')).data.data;
export const adminRetryRefund = async (id: string) => (await api.post(`/admin/refunds/${id}/retry`)).data.data;
export const adminResolveMockRefund = async (id: string, outcome: 'SUCCESS' | 'FAILED') => (await api.post(`/admin/refunds/${id}/mock-resolve`, { outcome })).data.data;
export const adminGetRevenue = async (month: number, year: number) => (await api.get('/admin/reports/revenue', { params: { month, year } })).data.data;
export const adminUpdateShippingFee = async (amount: number) => (await api.put('/admin/settings/shipping-fee', { amount })).data.data;
export const adminGetCloudinarySignature = async () => (await api.post('/admin/uploads/cloudinary/signature')).data.data;
export const adminAddProductImage = async (productId: string, input: Record<string, unknown>) => (await api.post(`/admin/products/${productId}/images`, input)).data.data;
export const adminDeleteProductImage = async (productId: string, imageId: string) => api.delete(`/admin/products/${productId}/images/${imageId}`);
