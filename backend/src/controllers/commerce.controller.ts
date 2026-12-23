import { z } from 'zod';
import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/async-handler.js';
import { HttpError } from '../utils/http-error.js';
import { commerceService } from '../services/commerce.service.js';
import { paymentService } from '../services/payment.service.js';
import { createCloudinaryUploadSignature, deleteCloudinaryImage } from '../services/cloudinary.service.js';

const uuid = z.uuid();
const pageQuery = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) });
const productSchema = z.object({ categoryId: uuid, brandId: uuid, name: z.string().trim().min(2).max(255), slug: z.string().trim().min(2).max(255), description: z.string().max(10000).optional().nullable(), specifications: z.record(z.string(), z.unknown()).optional(), warrantyMonths: z.number().int().min(0).max(120).default(0) });
const categorySchema = z.object({ parentId: uuid.nullable().optional(), name: z.string().trim().min(2).max(100), slug: z.string().trim().min(2).max(120), description: z.string().max(5000).optional().nullable(), status: z.enum(['ACTIVE', 'INACTIVE']).optional() });
const brandSchema = z.object({ name: z.string().trim().min(2).max(100), slug: z.string().trim().min(2).max(120), logoUrl: z.url().optional().nullable(), logoPublicId: z.string().max(255).optional().nullable(), description: z.string().max(5000).optional().nullable(), status: z.enum(['ACTIVE', 'INACTIVE']).optional() });
const variantSchema = z.object({ sku: z.string().trim().min(2).max(100), attributes: z.record(z.string(), z.unknown()).default({}), price: z.coerce.number().positive().max(100000000000), stockQuantity: z.coerce.number().int().min(0).max(10000000).default(0), status: z.enum(['ACTIVE', 'INACTIVE']).optional() });

export const adminProductDetail = asyncHandler(async (req, res) => {
  const product = await prisma.product.findUnique({ where: { id: uuid.parse(req.params.productId) }, include: { category: true, brand: true, variants: { orderBy: { createdAt: 'asc' } }, images: { orderBy: { sortOrder: 'asc' } } } });
  if (!product) throw new HttpError(404, 'Không tìm thấy sản phẩm');
  res.json({ success: true, data: product });
});
export const adminListProducts = asyncHandler(async (req, res) => {
  const query = pageQuery.extend({ q: z.string().optional(), status: z.enum(['ACTIVE', 'INACTIVE']).optional() }).parse(req.query);
  res.json({ success: true, ...(await commerceService.listAdminProducts(query)) });
});
export const adminCreateProduct = asyncHandler(async (req, res) => {
  const input = productSchema.extend({ variants: z.array(variantSchema).max(30).optional() }).parse(req.body);
  const data = await commerceService.createProduct(input, req.auth!.userId); res.status(201).json({ success: true, data });
});
export const adminUpdateProduct = asyncHandler(async (req, res) => {
  const input = productSchema.partial().parse(req.body); const data = await commerceService.updateProduct(uuid.parse(req.params.productId), input, req.auth!.userId); res.json({ success: true, data });
});
export const adminProductStatus = asyncHandler(async (req, res) => {
  const input = z.object({ status: z.enum(['ACTIVE', 'INACTIVE']) }).parse(req.body); const data = await commerceService.setProductStatus(uuid.parse(req.params.productId), input.status, req.auth!.userId); res.json({ success: true, data });
});
export const adminListCategories = asyncHandler(async (_req, res) => res.json({ success: true, data: await commerceService.listCategories() }));
export const adminCreateCategory = asyncHandler(async (req, res) => res.status(201).json({ success: true, data: await commerceService.createCategory(categorySchema.parse(req.body), req.auth!.userId) }));
export const adminUpdateCategory = asyncHandler(async (req, res) => res.json({ success: true, data: await commerceService.updateCategory(uuid.parse(req.params.categoryId), categorySchema.partial().parse(req.body), req.auth!.userId) }));
export const adminListBrands = asyncHandler(async (_req, res) => res.json({ success: true, data: await commerceService.listBrands() }));
export const adminCreateBrand = asyncHandler(async (req, res) => res.status(201).json({ success: true, data: await commerceService.createBrand(brandSchema.parse(req.body), req.auth!.userId) }));
export const adminUpdateBrand = asyncHandler(async (req, res) => res.json({ success: true, data: await commerceService.updateBrand(uuid.parse(req.params.brandId), brandSchema.partial().parse(req.body), req.auth!.userId) }));
export const adminListVariants = asyncHandler(async (req, res) => res.json({ success: true, data: await commerceService.listVariants(uuid.parse(req.params.productId)) }));
export const adminCreateVariant = asyncHandler(async (req, res) => res.status(201).json({ success: true, data: await commerceService.createVariant(uuid.parse(req.params.productId), variantSchema.parse(req.body), req.auth!.userId) }));
export const adminUpdateVariant = asyncHandler(async (req, res) => res.json({ success: true, data: await commerceService.updateVariant(uuid.parse(req.params.variantId), variantSchema.partial().parse(req.body), req.auth!.userId) }));
export const adminAddProductImage = asyncHandler(async (req, res) => {
  const input = z.object({ imageUrl: z.url(), publicId: z.string().min(1).max(255), isPrimary: z.boolean().optional(), sortOrder: z.number().int().min(0).optional() }).parse(req.body);
  const data = await commerceService.addProductImage(uuid.parse(req.params.productId), input, req.auth!.userId); res.status(201).json({ success: true, data });
});
export const adminDeleteProductImage = asyncHandler(async (req, res) => {
  const productId = uuid.parse(req.params.productId); const imageId = uuid.parse(req.params.imageId);
  const image = await prisma.productImage.findFirst({ where: { id: imageId, productId } }); if (!image) throw new HttpError(404, 'Không tìm thấy hình ảnh');
  await deleteCloudinaryImage(image.publicId);
  const data = await commerceService.deleteProductImage(productId, imageId, req.auth!.userId); res.json({ success: true, data: { id: data.id, deleted: true } });
});
export const adminCloudinarySignature = asyncHandler(async (_req, res) => res.json({ success: true, data: createCloudinaryUploadSignature() }));

export const adminInventory = asyncHandler(async (req, res) => {
  const query = pageQuery.extend({ q: z.string().optional() }).parse(req.query); res.json({ success: true, ...(await commerceService.listInventory(query)) });
});
export const adminInventoryTransactions = asyncHandler(async (req, res) => {
  const query = pageQuery.extend({ productVariantId: uuid.optional() }).parse(req.query);
  res.json({ success: true, ...(await commerceService.listInventoryTransactions(query)) });
});
export const adminInventoryAdjustment = asyncHandler(async (req, res) => {
  const input = z.object({ productVariantId: uuid, quantityChange: z.coerce.number().int().min(-100000).max(100000).refine(v => v !== 0), note: z.string().max(1000).optional(), idempotencyKey: z.string().trim().min(8).max(120) }).parse(req.body);
  res.status(201).json({ success: true, data: await commerceService.adjustInventory(input, req.auth!.userId) });
});
export const adminListCustomers = asyncHandler(async (req, res) => {
  const query = pageQuery.extend({ q: z.string().optional(), status: z.enum(['ACTIVE', 'LOCKED']).optional() }).parse(req.query); res.json({ success: true, ...(await commerceService.listCustomers(query)) });
});
export const adminCustomerDetail = asyncHandler(async (req, res) => res.json({ success: true, data: await commerceService.customerDetail(uuid.parse(req.params.userId)) }));
export const adminCustomerStatus = asyncHandler(async (req, res) => { const input = z.object({ status: z.enum(['ACTIVE', 'LOCKED']) }).parse(req.body); res.json({ success: true, data: await commerceService.setCustomerStatus(uuid.parse(req.params.userId), input.status, req.auth!.userId) }); });
export const adminListPromotions = asyncHandler(async (_req, res) => res.json({ success: true, data: await commerceService.listPromotions() }));
const promotionSchema = z.object({ code: z.string().trim().min(3).max(50), discountType: z.enum(['PERCENTAGE', 'FIXED_AMOUNT']), discountValue: z.coerce.number().positive(), minOrderAmount: z.coerce.number().min(0).default(0), maxDiscountAmount: z.coerce.number().positive().nullable().optional(), usageLimit: z.coerce.number().int().min(1), usagePerUser: z.coerce.number().int().min(1), startsAt: z.iso.datetime(), endsAt: z.iso.datetime(), status: z.enum(['ACTIVE', 'INACTIVE']).optional() });
export const adminCreatePromotion = asyncHandler(async (req, res) => res.status(201).json({ success: true, data: await commerceService.createPromotion(promotionSchema.parse(req.body), req.auth!.userId) }));
export const adminUpdatePromotion = asyncHandler(async (req, res) => res.json({ success: true, data: await commerceService.updatePromotion(uuid.parse(req.params.promotionId), promotionSchema.partial().omit({ code: true, discountType: true, startsAt: true }).parse(req.body), req.auth!.userId) }));
export const previewCartPromotion = asyncHandler(async (req, res) => { const input = z.object({ code: z.string().trim().min(1).max(50) }).parse(req.body); res.json({ success: true, data: await commerceService.previewPromotion(input.code, req.auth!.userId) }); });
export const removeCartPromotion = asyncHandler(async (req, res) => res.json({ success: true, message: 'Mã giảm giá được tính tại bước checkout; không có coupon nào được lưu trong giỏ.' }));

export const adminListPayments = asyncHandler(async (req, res) => { const query = pageQuery.extend({ orderId: uuid.optional(), status: z.enum(['PENDING', 'SUCCESS', 'FAILED', 'EXPIRED']).optional() }).parse(req.query); res.json({ success: true, ...(await commerceService.listAdminPayments(query)) }); });
export const adminListRefunds = asyncHandler(async (req, res) => { const query = pageQuery.extend({ paymentId: uuid.optional(), status: z.enum(['PENDING', 'SUCCESS', 'FAILED']).optional() }).parse(req.query); res.json({ success: true, ...(await commerceService.listRefunds(query)) }); });
export const adminRetryRefund = asyncHandler(async (req, res) => res.status(201).json({ success: true, data: await commerceService.retryRefund(uuid.parse(req.params.refundId), req.auth!.userId), message: 'Đã tạo lần thử hoàn tiền mới ở trạng thái chờ xử lý; cần đối soát với nhà cung cấp trước khi xác nhận.' }));
export const adminResolveMockRefund = asyncHandler(async (req, res) => { const input = z.object({ outcome: z.enum(['SUCCESS', 'FAILED']) }).parse(req.body); res.json({ success: true, data: await commerceService.resolveMockRefund(uuid.parse(req.params.refundId), input.outcome, req.auth!.userId), message: 'Đã cập nhật kết quả hoàn tiền mô phỏng.' }); });
export const adminRevenueReport = asyncHandler(async (req, res) => { const q = z.object({ month: z.coerce.number().int().min(1).max(12), year: z.coerce.number().int().min(2020).max(2100) }).parse(req.query); res.json({ success: true, data: await commerceService.revenueReport(q.month, q.year) }); });
export const adminConfirmCod = asyncHandler(async (req, res) => { const input = z.object({ collectedAmount: z.coerce.number().positive(), idempotencyKey: z.string().min(8).max(120) }).parse(req.body); res.json({ success: true, data: await commerceService.confirmCodCollection(uuid.parse(req.params.orderId), input.collectedAmount, input.idempotencyKey, req.auth!.userId) }); });
export const adminCreateShipment = asyncHandler(async (req, res) => res.status(201).json({ success: true, data: await commerceService.createShipment(uuid.parse(req.params.orderId), req.auth!.userId) }));
export const adminListShipments = asyncHandler(async (req, res) => { const orderId = uuid.parse(req.params.orderId); const data = await prisma.shipment.findMany({ where: { orderId }, orderBy: { attemptNumber: 'asc' } }); res.json({ success: true, data }); });
export const adminUpdateShipment = asyncHandler(async (req, res) => { const input = z.object({ status: z.enum(['PICKED_UP', 'IN_TRANSIT', 'DELIVERY_FAILED', 'RETURNING', 'RETURNED', 'DELIVERED']), note: z.string().max(1000).optional() }).parse(req.body); res.json({ success: true, data: await commerceService.updateShipmentStatus(uuid.parse(req.params.shipmentId), input.status, input.note, req.auth!.userId) }); });
export const adminCancelOrder = asyncHandler(async (req, res) => { const input = z.object({ reason: z.string().trim().min(3).max(1000) }).parse(req.body); res.json({ success: true, data: await commerceService.adminCancelOrder(uuid.parse(req.params.orderId), input.reason, req.auth!.userId) }); });
export const adminOrderDetail = asyncHandler(async (req, res) => { const order = await prisma.order.findUnique({ where: { id: uuid.parse(req.params.orderId) }, include: { user: { select: { id: true, fullName: true, email: true, phone: true } }, items: true, payments: { include: { refunds: true } }, shipments: { orderBy: { attemptNumber: 'asc' } }, statusHistory: { orderBy: { createdAt: 'asc' } } } }); if (!order) throw new HttpError(404, 'Không tìm thấy đơn hàng'); res.json({ success: true, data: order }); });

export const createMomoPayment = asyncHandler(async (req, res) => { const input = z.object({ idempotencyKey: z.string().trim().min(8).max(100) }).parse(req.body); const payment = await paymentService.createMomoAttempt(uuid.parse(req.params.orderId), req.auth!.userId, input.idempotencyKey, req.ip ?? '127.0.0.1'); res.status(201).json({ success: true, data: payment, message: payment.provider === 'MOCK' ? 'Đây là giao dịch mô phỏng để kiểm thử, không phải thanh toán MoMo thật.' : 'Đã tạo yêu cầu thanh toán MoMo Sandbox.' }); });
export const momoIpn = asyncHandler(async (req, res) => { const result = await paymentService.handleMomoIpn(req.body as Record<string, unknown>); res.json({ success: true, data: result }); });
export const completeMockPayment = asyncHandler(async (req, res) => { const payment = await paymentService.completeMockPayment(uuid.parse(req.params.paymentId), req.auth!.userId); res.json({ success: true, data: payment, message: 'Giao dịch mô phỏng đã được đánh dấu thành công; không có tiền thật được chuyển.' }); });

export const getShippingFee = asyncHandler(async (_req, res) => { const setting = await prisma.systemSetting.findUnique({ where: { settingKey: 'shipping_fee' } }); res.json({ success: true, data: { amount: Number(setting?.settingValue ?? 30000), currency: 'VND' } }); });
