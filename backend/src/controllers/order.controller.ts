import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/async-handler.js';
import { HttpError } from '../utils/http-error.js';
import { validatePromotion } from '../services/commerce.service.js';
import { fromMinor, toMinor } from '../utils/money.js';

const checkoutSchema = z.object({
  addressId: z.uuid().optional(),
  recipientName: z.string().trim().min(2).max(100).optional(),
  recipientPhone: z.string().trim().min(9).max(20).optional(),
  province: z.string().trim().min(2).max(100).optional(),
  ward: z.string().trim().min(2).max(100).optional(),
  addressDetail: z.string().trim().min(3).max(255).optional(),
  paymentMethod: z.enum(['COD', 'MOMO']),
  promotionCode: z.string().trim().min(1).max(50).optional(),
  idempotencyKey: z.string().trim().min(8).max(100),
});

export const checkout = asyncHandler(async (req: Request, res: Response) => {
  const input = checkoutSchema.parse(req.body); const userId = req.auth!.userId;
  if (input.idempotencyKey) {
    const prior = await prisma.order.findFirst({ where: { userId, checkoutIdempotencyKey: input.idempotencyKey } });
    if (prior) { res.status(200).json({ success: true, data: prior, message: 'Yêu cầu checkout đã được xử lý trước đó.' }); return; }
  }
  let order;
  try {
  order = await prisma.$transaction(async tx => {
    if (input.idempotencyKey) {
      const prior = await tx.order.findFirst({ where: { userId, checkoutIdempotencyKey: input.idempotencyKey } });
      if (prior) return prior;
    }
    const cart = await tx.cart.findUnique({ where: { userId }, include: { items: { include: { productVariant: { include: { product: true } } } } } });
    if (!cart || cart.items.length === 0) throw new HttpError(400, 'Giỏ hàng đang trống');
    let address = null;
    if (input.addressId) {
      address = await tx.userAddress.findFirst({ where: { id: input.addressId, userId } });
      if (!address) throw new HttpError(404, 'Địa chỉ nhận hàng không tồn tại hoặc không thuộc tài khoản');
    }
    const recipientName = address?.recipientName ?? input.recipientName;
    const recipientPhone = address?.recipientPhone ?? input.recipientPhone;
    const province = address?.province ?? input.province;
    const ward = address?.ward ?? input.ward;
    const addressDetail = address?.addressDetail ?? input.addressDetail;
    if (!recipientName || !recipientPhone || !province || !ward || !addressDetail) throw new HttpError(400, 'Vui lòng chọn địa chỉ đã lưu hoặc nhập đầy đủ địa chỉ nhận hàng');

    let subtotalMinor = 0n;
    const itemSnapshots: any[] = [];
    for (const item of cart.items) {
      const variant = item.productVariant;
      if (variant.status !== 'ACTIVE' || variant.product.status !== 'ACTIVE') throw new HttpError(409, 'Một sản phẩm trong giỏ không còn kinh doanh');
      const locked = await tx.productVariant.findUnique({ where: { id: variant.id } });
      if (!locked || locked.stockQuantity - locked.reservedQuantity < item.quantity) throw new HttpError(409, `Tồn kho không đủ cho ${variant.sku}`);
      const changed = await tx.$executeRaw`UPDATE product_variants SET reserved_quantity = reserved_quantity + ${item.quantity}, updated_at = NOW() WHERE id = ${variant.id}::uuid AND status = 'ACTIVE' AND stock_quantity - reserved_quantity >= ${item.quantity}`;
      if (changed !== 1) throw new HttpError(409, `Tồn kho vừa thay đổi cho ${variant.sku}`);
      // Ledger snapshots use the values captured before the conditional stock reservation.
      await tx.inventoryTransaction.create({ data: { productVariantId: variant.id, transactionType: 'RESERVE', quantityChange: 0, quantityBefore: locked.stockQuantity, quantityAfter: locked.stockQuantity, reservedChange: item.quantity, reservedBefore: locked.reservedQuantity, reservedAfter: locked.reservedQuantity + item.quantity, idempotencyKey: `reserve:${crypto.randomUUID()}`, note: 'Giữ tồn kho khi tạo đơn hàng' } });
      const lineMinor = toMinor(variant.price) * BigInt(item.quantity); subtotalMinor += lineMinor;
      itemSnapshots.push({ productVariantId: item.productVariantId, productNameSnapshot: variant.product.name, skuSnapshot: variant.sku, variantAttributesSnapshot: variant.attributes, unitPrice: fromMinor(toMinor(variant.price)), quantity: item.quantity, lineTotal: fromMinor(lineMinor) });
    }
    let discountMinor = 0n; let promotion: any = null;
    if (input.promotionCode) { const validated = await validatePromotion(tx, input.promotionCode, userId, subtotalMinor); promotion = validated.promotion; discountMinor = validated.discountMinor; }
    const setting = await tx.systemSetting.findUnique({ where: { settingKey: 'shipping_fee' } });
    const shippingMinor = toMinor(setting?.settingValue ?? 30000);
    const totalMinor = subtotalMinor - discountMinor + shippingMinor;
    const now = new Date();
    const created = await tx.order.create({ data: {
      orderNumber: `TN${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      userId, checkoutIdempotencyKey: input.idempotencyKey, paymentMethod: input.paymentMethod, recipientName, recipientPhone, province, ward, addressDetail,
      subtotal: fromMinor(subtotalMinor), discountAmount: fromMinor(discountMinor), shippingFee: fromMinor(shippingMinor), totalAmount: fromMinor(totalMinor), status: 'PENDING',
      paymentDeadlineAt: input.paymentMethod === 'MOMO' ? new Date(now.getTime() + 15 * 60 * 1000) : null,
      adminConfirmationDeadlineAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
      items: { create: itemSnapshots }, statusHistory: { create: { newStatus: 'PENDING', note: 'Đơn hàng được tạo' } },
    } });
    if (promotion) await tx.promotionUsage.create({ data: { promotionId: promotion.id, userId, orderId: created.id, discountAmount: fromMinor(discountMinor), status: 'RESERVED' } });
    if (input.paymentMethod === 'COD') await tx.payment.create({ data: { orderId: created.id, attemptNumber: 1, method: 'COD', provider: 'INTERNAL', amount: fromMinor(totalMinor), status: 'PENDING', requestId: `COD-${created.orderNumber}`, expiresAt: null } });
    await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
    await tx.auditLog.create({ data: { userId, action: 'ORDER_CREATED', entityType: 'Order', entityId: created.id, details: { paymentMethod: input.paymentMethod, promotionCode: promotion?.code ?? null } } });
    return created;
  }, { isolationLevel: 'Serializable', timeout: 15000 });
  } catch (error) {
    const code = typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : '';
    if (input.idempotencyKey && (code === 'P2002' || code === 'P2034')) {
      const prior = await prisma.order.findFirst({ where: { userId, checkoutIdempotencyKey: input.idempotencyKey } });
      if (prior) { res.status(200).json({ success: true, data: prior, message: 'Yêu cầu checkout đã được xử lý trước đó.' }); return; }
    }
    throw error;
  }
  res.status(201).json({ success: true, data: order, message: input.paymentMethod === 'MOMO' ? 'Đơn hàng đã được tạo. Hãy tạo lần thanh toán MoMo ở bước tiếp theo.' : 'Đơn hàng COD đã được tạo' });
});

export const listMyOrders = asyncHandler(async (req: Request, res: Response) => {
  const page = z.coerce.number().int().min(1).default(1).parse(req.query.page); const pageSize = z.coerce.number().int().min(1).max(100).default(20).parse(req.query.pageSize);
  const status = z.enum(['PENDING', 'CONFIRMED', 'PROCESSING', 'DELIVERED', 'CANCELLED']).optional().parse(req.query.status);
  const where = { userId: req.auth!.userId, ...(status ? { status } : {}) };
  const [data, total] = await Promise.all([prisma.order.findMany({ where, include: { items: true, payments: { orderBy: { attemptNumber: 'desc' } }, shipments: { orderBy: { attemptNumber: 'desc' } } }, orderBy: { createdAt: 'desc' }, skip: (page - 1) * pageSize, take: pageSize }), prisma.order.count({ where })]);
  res.json({ success: true, data, pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
});
export const getMyOrder = asyncHandler(async (req: Request, res: Response) => {
  const order = await prisma.order.findFirst({ where: { id: z.uuid().parse(req.params.orderId), userId: req.auth!.userId }, include: { items: true, statusHistory: { orderBy: { createdAt: 'asc' } }, payments: { include: { refunds: true } }, shipments: { orderBy: { attemptNumber: 'asc' } }, promotionUsage: true } });
  if (!order) throw new HttpError(404, 'Không tìm thấy đơn hàng'); res.json({ success: true, data: order });
});
export const cancelMyOrder = asyncHandler(async (req: Request, res: Response) => {
  const reason = z.string().trim().min(3).max(500).parse(req.body.reason);
  const result = await prisma.$transaction(async tx => {
    const order = await tx.order.findFirst({ where: { id: z.uuid().parse(req.params.orderId), userId: req.auth!.userId }, include: { items: true, payments: true } });
    if (!order) throw new HttpError(404, 'Không tìm thấy đơn hàng');
    if (order.status !== 'PENDING') throw new HttpError(409, 'Chỉ có thể hủy đơn hàng đang chờ xác nhận');
    if (order.payments.some(p => p.status === 'SUCCESS')) throw new HttpError(409, 'Đơn đã thanh toán thành công; cần Admin xử lý hoàn tiền');
    for (const item of order.items) {
      const variant = await tx.productVariant.findUniqueOrThrow({ where: { id: item.productVariantId } });
      const changed = await tx.$executeRaw`UPDATE product_variants SET reserved_quantity = reserved_quantity - ${item.quantity}, updated_at = NOW() WHERE id = ${variant.id}::uuid AND reserved_quantity >= ${item.quantity}`;
      if (changed !== 1) throw new HttpError(409, `Không thể giải phóng tồn kho SKU ${variant.sku}`);
      await tx.inventoryTransaction.create({ data: { productVariantId: variant.id, orderId: order.id, transactionType: 'RELEASE', quantityChange: 0, quantityBefore: variant.stockQuantity, quantityAfter: variant.stockQuantity, reservedChange: -item.quantity, reservedBefore: variant.reservedQuantity, reservedAfter: variant.reservedQuantity - item.quantity, idempotencyKey: `customer-release:${order.id}:${variant.id}`, note: 'Giải phóng tồn kho khi khách hàng hủy đơn' } });
    }
    await tx.promotionUsage.updateMany({ where: { orderId: order.id, status: 'RESERVED' }, data: { status: 'RELEASED' } });
    const changed = await tx.order.updateMany({ where: { id: order.id, status: 'PENDING' }, data: { status: 'CANCELLED', cancelReason: reason, cancelledAt: new Date() } });
    if (changed.count !== 1) throw new HttpError(409, 'Đơn hàng vừa được cập nhật');
    await tx.orderStatusHistory.create({ data: { orderId: order.id, oldStatus: 'PENDING', newStatus: 'CANCELLED', note: reason, changedByUserId: req.auth!.userId } });
    await tx.payment.updateMany({ where: { orderId: order.id, status: 'PENDING' }, data: { status: 'EXPIRED' } });
    await tx.auditLog.create({ data: { userId: req.auth!.userId, action: 'ORDER_CANCELLED_BY_CUSTOMER', entityType: 'Order', entityId: order.id, details: { reason } } });
    return tx.order.findUnique({ where: { id: order.id } });
  }, { isolationLevel: 'Serializable' });
  res.json({ success: true, data: result });
});

export const getMyOrderRefunds = asyncHandler(async (req: Request, res: Response) => {
  const order = await prisma.order.findFirst({
    where: { id: z.uuid().parse(req.params.orderId), userId: req.auth!.userId },
    select: { id: true, payments: { include: { refunds: { orderBy: { attemptNumber: 'asc' } } } } },
  });
  if (!order) throw new HttpError(404, 'Không tìm thấy đơn hàng');
  const refunds = order.payments.flatMap(payment => payment.refunds.map(refund => ({ ...refund, paymentId: payment.id })));
  res.json({ success: true, data: refunds });
});
