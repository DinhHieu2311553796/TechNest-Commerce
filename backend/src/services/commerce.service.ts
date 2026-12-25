import crypto from 'node:crypto';
import { prisma } from '../config/database.js';
import { HttpError } from '../utils/http-error.js';
import { fromMinor, minorToNumber, toMinor } from '../utils/money.js';
export { fromMinor, toMinor } from '../utils/money.js';

const asNumber = minorToNumber;
const createIdempotencyKey = (prefix: string) => `${prefix}:${crypto.randomUUID()}`;

async function audit(tx: any, userId: string | null, action: string, entityType: string, entityId: string | null, details?: object) {
  await tx.auditLog.create({ data: { userId, action, entityType, entityId, details: details ?? undefined } });
}

async function releaseOrderInventory(tx: any, order: any, reason: string) {
  for (const item of order.items) {
    const variant = await tx.productVariant.findUnique({ where: { id: item.productVariantId } });
    if (!variant) continue;
    const changed = await tx.$executeRaw`UPDATE product_variants SET reserved_quantity = reserved_quantity - ${item.quantity}, updated_at = NOW() WHERE id = ${variant.id}::uuid AND reserved_quantity >= ${item.quantity}`;
    if (changed !== 1) throw new HttpError(409, `Không thể giải phóng tồn kho SKU ${variant.sku}; cần đối soát`, 'INVENTORY_RELEASE_CONFLICT');
    await tx.inventoryTransaction.create({ data: {
      productVariantId: variant.id, orderId: order.id, transactionType: 'RELEASE',
      quantityChange: 0, quantityBefore: variant.stockQuantity, quantityAfter: variant.stockQuantity,
      reservedChange: -item.quantity, reservedBefore: variant.reservedQuantity, reservedAfter: variant.reservedQuantity - item.quantity,
      idempotencyKey: createIdempotencyKey(`release-${order.id}-${variant.id}`), note: reason,
    } });
  }
}

async function releasePromotion(tx: any, orderId: string) {
  await tx.promotionUsage.updateMany({ where: { orderId, status: 'RESERVED' }, data: { status: 'RELEASED' } });
}

export async function validatePromotion(tx: any, code: string, userId: string, subtotalMinor: bigint) {
  const normalizedCode = code.trim().toUpperCase();
  const promotion = await tx.promotion.findUnique({ where: { code: normalizedCode } });
  const now = new Date();
  if (!promotion || promotion.status !== 'ACTIVE' || promotion.startsAt > now || promotion.endsAt <= now) {
    throw new HttpError(422, 'Mã giảm giá không tồn tại, chưa có hiệu lực hoặc đã hết hạn', 'PROMOTION_INVALID');
  }
  if (subtotalMinor < toMinor(promotion.minOrderAmount)) throw new HttpError(422, 'Đơn hàng chưa đạt giá trị tối thiểu để áp dụng mã', 'PROMOTION_MINIMUM_NOT_MET');
  const [totalUsed, userUsed] = await Promise.all([
    tx.promotionUsage.count({ where: { promotionId: promotion.id, status: { in: ['RESERVED', 'APPLIED'] } } }),
    tx.promotionUsage.count({ where: { promotionId: promotion.id, userId, status: { in: ['RESERVED', 'APPLIED'] } } }),
  ]);
  if (totalUsed >= promotion.usageLimit || userUsed >= promotion.usagePerUser) throw new HttpError(422, 'Mã giảm giá đã hết lượt sử dụng', 'PROMOTION_LIMIT_REACHED');
  let discountMinor = promotion.discountType === 'PERCENTAGE'
    ? (subtotalMinor * toMinor(promotion.discountValue)) / 10000n
    : toMinor(promotion.discountValue);
  if (promotion.maxDiscountAmount !== null) discountMinor = discountMinor > toMinor(promotion.maxDiscountAmount) ? toMinor(promotion.maxDiscountAmount) : discountMinor;
  if (discountMinor > subtotalMinor) discountMinor = subtotalMinor;
  return { promotion, discountMinor };
}

export class CommerceService {
  async listAdminProducts(query: { q?: string; status?: 'ACTIVE' | 'INACTIVE'; page: number; pageSize: number }) {
    const where: any = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.q ? { OR: [{ name: { contains: query.q, mode: 'insensitive' } }, { slug: { contains: query.q, mode: 'insensitive' } }, { brand: { name: { contains: query.q, mode: 'insensitive' } } }] } : {}),
    };
    const [data, total] = await Promise.all([
      prisma.product.findMany({ where, include: { brand: true, category: true, variants: true, images: { orderBy: { sortOrder: 'asc' } } }, orderBy: { createdAt: 'desc' }, skip: (query.page - 1) * query.pageSize, take: query.pageSize }),
      prisma.product.count({ where }),
    ]);
    return { data, pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
  }

  async createProduct(input: any, actorId: string) {
    return prisma.$transaction(async tx => {
      const product = await tx.product.create({ data: {
        categoryId: input.categoryId, brandId: input.brandId, name: input.name.trim(), slug: input.slug.trim().toLowerCase(),
        description: input.description ?? null, specifications: input.specifications ?? undefined, warrantyMonths: input.warrantyMonths ?? 0,
      } });
      const variants = [];
      for (const variantInput of input.variants ?? []) {
        const variant = await tx.productVariant.create({ data: {
          productId: product.id, sku: variantInput.sku.trim().toUpperCase(), attributes: variantInput.attributes ?? {},
          price: fromMinor(toMinor(variantInput.price)), stockQuantity: variantInput.stockQuantity ?? 0,
        } });
        variants.push(variant);
        if (variant.stockQuantity > 0) await tx.inventoryTransaction.create({ data: {
          productVariantId: variant.id, changedByUserId: actorId, transactionType: 'RESTOCK',
          quantityChange: variant.stockQuantity, quantityBefore: 0, quantityAfter: variant.stockQuantity,
          reservedChange: 0, reservedBefore: 0, reservedAfter: 0,
          idempotencyKey: `product-initial-stock:${variant.id}`, note: 'Tồn kho khởi tạo khi tạo sản phẩm/SKU',
        } });
      }
      await audit(tx, actorId, 'PRODUCT_CREATED', 'Product', product.id, { variantCount: variants.length });
      return tx.product.findUniqueOrThrow({ where: { id: product.id }, include: { variants: true, images: true, category: true, brand: true } });
    }, { isolationLevel: 'Serializable' });
  }

  async updateProduct(productId: string, input: any, actorId: string) {
    const existing = await prisma.product.findUnique({ where: { id: productId } });
    if (!existing) throw new HttpError(404, 'Không tìm thấy sản phẩm', 'PRODUCT_NOT_FOUND');
    const updated = await prisma.product.update({ where: { id: productId }, data: {
      ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
      ...(input.brandId !== undefined ? { brandId: input.brandId } : {}),
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.slug !== undefined ? { slug: input.slug.trim().toLowerCase() } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.specifications !== undefined ? { specifications: input.specifications } : {}),
      ...(input.warrantyMonths !== undefined ? { warrantyMonths: input.warrantyMonths } : {}),
    }, include: { variants: true, images: true, category: true, brand: true } });
    await prisma.auditLog.create({ data: { userId: actorId, action: 'PRODUCT_UPDATED', entityType: 'Product', entityId: productId, details: { fields: Object.keys(input) } } });
    return updated;
  }

  async setProductStatus(productId: string, status: 'ACTIVE' | 'INACTIVE', actorId: string) {
    const updated = await prisma.product.update({ where: { id: productId }, data: { status } });
    await prisma.auditLog.create({ data: { userId: actorId, action: 'PRODUCT_STATUS_CHANGED', entityType: 'Product', entityId: productId, details: { status } } });
    return updated;
  }

  async listCategories() { return prisma.category.findMany({ orderBy: [{ parentId: 'asc' }, { name: 'asc' }], include: { _count: { select: { products: true, children: true } } } }); }
  async createCategory(input: any, actorId: string) {
    if (input.parentId === undefined && input.parentId !== null) input.parentId = null;
    if (input.parentId) { const parent = await prisma.category.findUnique({ where: { id: input.parentId } }); if (!parent) throw new HttpError(404, 'Không tìm thấy danh mục cha'); }
    const item = await prisma.category.create({ data: { ...input, name: input.name.trim(), slug: input.slug.trim().toLowerCase() } });
    await prisma.auditLog.create({ data: { userId: actorId, action: 'CATEGORY_CREATED', entityType: 'Category', entityId: item.id } });
    return item;
  }
  async updateCategory(id: string, input: any, actorId: string) {
    if (input.parentId === id) throw new HttpError(422, 'Danh mục không thể là danh mục cha của chính nó');
    if (input.parentId) {
      let cursor: string | null = input.parentId;
      while (cursor) { if (cursor === id) throw new HttpError(422, 'Không được tạo vòng lặp trong cây danh mục'); const parent: any = await prisma.category.findUnique({ where: { id: cursor }, select: { parentId: true } }); cursor = parent?.parentId ?? null; }
    }
    const updated = await prisma.category.update({ where: { id }, data: { ...input, ...(input.name ? { name: input.name.trim() } : {}), ...(input.slug ? { slug: input.slug.trim().toLowerCase() } : {}) } });
    await prisma.auditLog.create({ data: { userId: actorId, action: 'CATEGORY_UPDATED', entityType: 'Category', entityId: id } });
    return updated;
  }
  async listBrands() { return prisma.brand.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { products: true } } } }); }
  async createBrand(input: any, actorId: string) {
    const item = await prisma.brand.create({ data: { ...input, name: input.name.trim(), slug: input.slug.trim().toLowerCase() } });
    await prisma.auditLog.create({ data: { userId: actorId, action: 'BRAND_CREATED', entityType: 'Brand', entityId: item.id } }); return item;
  }
  async updateBrand(id: string, input: any, actorId: string) {
    const updated = await prisma.brand.update({ where: { id }, data: { ...input, ...(input.name ? { name: input.name.trim() } : {}), ...(input.slug ? { slug: input.slug.trim().toLowerCase() } : {}) } });
    await prisma.auditLog.create({ data: { userId: actorId, action: 'BRAND_UPDATED', entityType: 'Brand', entityId: id } }); return updated;
  }

  async listVariants(productId: string) {
    const exists = await prisma.product.findUnique({ where: { id: productId }, select: { id: true } });
    if (!exists) throw new HttpError(404, 'Không tìm thấy sản phẩm');
    return prisma.productVariant.findMany({ where: { productId }, orderBy: { createdAt: 'asc' } });
  }
  async createVariant(productId: string, input: any, actorId: string) {
    return prisma.$transaction(async tx => {
      const item = await tx.productVariant.create({ data: { productId, sku: input.sku.trim().toUpperCase(), attributes: input.attributes ?? {}, price: fromMinor(toMinor(input.price)), stockQuantity: input.stockQuantity ?? 0 } });
      if (item.stockQuantity > 0) await tx.inventoryTransaction.create({ data: { productVariantId: item.id, changedByUserId: actorId, transactionType: 'RESTOCK', quantityChange: item.stockQuantity, quantityBefore: 0, quantityAfter: item.stockQuantity, reservedChange: 0, reservedBefore: 0, reservedAfter: 0, idempotencyKey: `variant-initial-stock:${item.id}`, note: 'Tồn kho khởi tạo khi tạo SKU' } });
      await audit(tx, actorId, 'VARIANT_CREATED', 'ProductVariant', item.id);
      return item;
    }, { isolationLevel: 'Serializable' });
  }
  async updateVariant(id: string, input: any, actorId: string) {
    return prisma.$transaction(async tx => {
      const current = await tx.productVariant.findUnique({ where: { id } });
      if (!current) throw new HttpError(404, 'Không tìm thấy SKU');
      const data: any = {
        ...(input.sku !== undefined ? { sku: input.sku.trim().toUpperCase() } : {}),
        ...(input.attributes !== undefined ? { attributes: input.attributes } : {}),
        ...(input.price !== undefined ? { price: fromMinor(toMinor(input.price)) } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      };
      if (input.stockQuantity !== undefined) {
        if (input.stockQuantity < current.reservedQuantity) throw new HttpError(409, 'Tồn kho mới không được thấp hơn số lượng đang giữ');
        const changed = await tx.productVariant.updateMany({
          where: { id, stockQuantity: current.stockQuantity, reservedQuantity: { lte: input.stockQuantity } },
          data: { stockQuantity: input.stockQuantity },
        });
        if (changed.count !== 1) throw new HttpError(409, 'Tồn kho đã thay đổi hoặc đang có đơn giữ hàng; vui lòng tải lại.');
        const delta = input.stockQuantity - current.stockQuantity;
        if (delta !== 0) await tx.inventoryTransaction.create({ data: {
          productVariantId: id, changedByUserId: actorId, transactionType: delta > 0 ? 'RESTOCK' : 'ADJUSTMENT',
          quantityChange: delta, quantityBefore: current.stockQuantity, quantityAfter: input.stockQuantity,
          reservedChange: 0, reservedBefore: current.reservedQuantity, reservedAfter: current.reservedQuantity,
          idempotencyKey: createIdempotencyKey(`variant-stock-adjust-${id}`), note: 'Điều chỉnh tồn kho từ màn hình SKU',
        } });
      }
      const item = await tx.productVariant.update({ where: { id }, data });
      await audit(tx, actorId, 'VARIANT_UPDATED', 'ProductVariant', id, { fields: Object.keys(input) });
      return item;
    }, { isolationLevel: 'Serializable' });
  }

  async addProductImage(productId: string, input: any, actorId: string) {
    return prisma.$transaction(async tx => {
      const count = await tx.productImage.count({ where: { productId } });
      if (count >= 5) throw new HttpError(422, 'Mỗi sản phẩm tối đa 5 hình ảnh');
      if (input.isPrimary) await tx.productImage.updateMany({ where: { productId, isPrimary: true }, data: { isPrimary: false } });
      const image = await tx.productImage.create({ data: { productId, imageUrl: input.imageUrl, publicId: input.publicId, isPrimary: input.isPrimary === true || count === 0, sortOrder: input.sortOrder ?? count } });
      await audit(tx, actorId, 'PRODUCT_IMAGE_ADDED', 'ProductImage', image.id); return image;
    });
  }
  async deleteProductImage(productId: string, imageId: string, actorId: string) {
    return prisma.$transaction(async tx => {
      const image = await tx.productImage.findFirst({ where: { id: imageId, productId } }); if (!image) throw new HttpError(404, 'Không tìm thấy hình ảnh');
      await tx.productImage.delete({ where: { id: imageId } });
      if (image.isPrimary) { const next = await tx.productImage.findFirst({ where: { productId }, orderBy: { sortOrder: 'asc' } }); if (next) await tx.productImage.update({ where: { id: next.id }, data: { isPrimary: true } }); }
      await audit(tx, actorId, 'PRODUCT_IMAGE_REMOVED', 'ProductImage', imageId); return { id: imageId, publicId: image.publicId };
    });
  }

  async listInventory(query: { q?: string; page: number; pageSize: number }) {
    const where: any = query.q ? { OR: [{ sku: { contains: query.q, mode: 'insensitive' } }, { product: { name: { contains: query.q, mode: 'insensitive' } } }] } : {};
    const [data, total] = await Promise.all([prisma.productVariant.findMany({ where, include: { product: { select: { id: true, name: true, status: true } } }, orderBy: { updatedAt: 'desc' }, skip: (query.page - 1) * query.pageSize, take: query.pageSize }), prisma.productVariant.count({ where })]);
    return { data: data.map(v => ({ ...v, availableQuantity: v.stockQuantity - v.reservedQuantity })), pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
  }
  async listInventoryTransactions(query: { productVariantId?: string; page: number; pageSize: number }) {
    const where: any = query.productVariantId ? { productVariantId: query.productVariantId } : {};
    const [data, total] = await Promise.all([
      prisma.inventoryTransaction.findMany({
        where,
        include: {
          productVariant: { include: { product: { select: { id: true, name: true } } } },
          order: { select: { id: true, orderNumber: true } },
          changedBy: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      prisma.inventoryTransaction.count({ where }),
    ]);
    return { data, pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
  }

  async adjustInventory(input: any, actorId: string) {
    return prisma.$transaction(async tx => {
      const variant = await tx.productVariant.findUnique({ where: { id: input.productVariantId } }); if (!variant) throw new HttpError(404, 'Không tìm thấy SKU');
      const idempotencyKey = input.idempotencyKey.trim();
      const existing = await tx.inventoryTransaction.findUnique({ where: { idempotencyKey } });
      if (existing) {
        if (existing.productVariantId !== input.productVariantId || existing.quantityChange !== input.quantityChange) throw new HttpError(409, 'Idempotency key đã được sử dụng cho một thao tác khác', 'IDEMPOTENCY_KEY_REUSED');
        return existing;
      }
      const next = variant.stockQuantity + input.quantityChange;
      if (next < variant.reservedQuantity || next < 0) throw new HttpError(409, 'Tồn kho sau điều chỉnh không được thấp hơn số lượng đang giữ');
      const changed = await tx.$executeRaw`UPDATE product_variants SET stock_quantity = ${next}, updated_at = NOW() WHERE id = ${variant.id}::uuid AND stock_quantity = ${variant.stockQuantity} AND reserved_quantity <= ${next}`;
      if (changed !== 1) throw new HttpError(409, 'Tồn kho vừa thay đổi; vui lòng tải lại và thử lại');
      const transaction = await tx.inventoryTransaction.create({ data: { productVariantId: variant.id, changedByUserId: actorId, transactionType: input.quantityChange > 0 ? 'RESTOCK' : 'ADJUSTMENT', quantityChange: input.quantityChange, quantityBefore: variant.stockQuantity, quantityAfter: next, reservedChange: 0, reservedBefore: variant.reservedQuantity, reservedAfter: variant.reservedQuantity, idempotencyKey, note: input.note ?? 'Điều chỉnh tồn kho' } });
      await audit(tx, actorId, 'INVENTORY_ADJUSTED', 'ProductVariant', variant.id, { quantityChange: input.quantityChange, idempotencyKey }); return transaction;
    }, { isolationLevel: 'Serializable' });
  }

  async listCustomers(query: { q?: string; status?: 'ACTIVE' | 'LOCKED'; page: number; pageSize: number }) {
    const where: any = { role: 'CUSTOMER', ...(query.status ? { status: query.status } : {}), ...(query.q ? { OR: [{ fullName: { contains: query.q, mode: 'insensitive' } }, { email: { contains: query.q, mode: 'insensitive' } }, { phone: { contains: query.q } }] } : {}) };
    const [data, total] = await Promise.all([prisma.user.findMany({ where, select: { id: true, fullName: true, email: true, phone: true, status: true, createdAt: true, _count: { select: { orders: true } } }, orderBy: { createdAt: 'desc' }, skip: (query.page - 1) * query.pageSize, take: query.pageSize }), prisma.user.count({ where })]);
    return { data, pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
  }
  async customerDetail(userId: string) {
    const user = await prisma.user.findFirst({ where: { id: userId, role: 'CUSTOMER' }, select: { id: true, fullName: true, email: true, phone: true, status: true, createdAt: true, addresses: true, orders: { select: { id: true, orderNumber: true, paymentMethod: true, status: true, totalAmount: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 20 } } });
    if (!user) throw new HttpError(404, 'Không tìm thấy khách hàng'); return user;
  }
  async setCustomerStatus(userId: string, status: 'ACTIVE' | 'LOCKED', actorId: string) {
    const user = await prisma.user.findFirst({ where: { id: userId, role: 'CUSTOMER' } }); if (!user) throw new HttpError(404, 'Không tìm thấy khách hàng');
    const result = await prisma.$transaction(async tx => { const updated = await tx.user.update({ where: { id: userId }, data: { status } }); if (status === 'LOCKED') await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }); await audit(tx, actorId, 'CUSTOMER_STATUS_CHANGED', 'User', userId, { status }); return updated; });
    return { id: result.id, fullName: result.fullName, status: result.status };
  }

  async listPromotions() { return prisma.promotion.findMany({ include: { _count: { select: { usages: true } } }, orderBy: { createdAt: 'desc' } }); }
  async createPromotion(input: any, actorId: string) {
    const promotion = await prisma.promotion.create({ data: { code: input.code.trim().toUpperCase(), discountType: input.discountType, discountValue: fromMinor(toMinor(input.discountValue)), minOrderAmount: fromMinor(toMinor(input.minOrderAmount ?? 0)), maxDiscountAmount: input.maxDiscountAmount === undefined || input.maxDiscountAmount === null ? null : fromMinor(toMinor(input.maxDiscountAmount)), usageLimit: input.usageLimit, usagePerUser: input.usagePerUser, startsAt: new Date(input.startsAt), endsAt: new Date(input.endsAt), status: input.status ?? 'ACTIVE' } });
    await prisma.auditLog.create({ data: { userId: actorId, action: 'PROMOTION_CREATED', entityType: 'Promotion', entityId: promotion.id } }); return promotion;
  }
  async updatePromotion(id: string, input: any, actorId: string) {
    const updated = await prisma.promotion.update({ where: { id }, data: { ...(input.discountValue !== undefined ? { discountValue: fromMinor(toMinor(input.discountValue)) } : {}), ...(input.minOrderAmount !== undefined ? { minOrderAmount: fromMinor(toMinor(input.minOrderAmount)) } : {}), ...(input.maxDiscountAmount !== undefined ? { maxDiscountAmount: input.maxDiscountAmount === null ? null : fromMinor(toMinor(input.maxDiscountAmount)) } : {}), ...(input.usageLimit !== undefined ? { usageLimit: input.usageLimit } : {}), ...(input.usagePerUser !== undefined ? { usagePerUser: input.usagePerUser } : {}), ...(input.endsAt !== undefined ? { endsAt: new Date(input.endsAt) } : {}), ...(input.status !== undefined ? { status: input.status } : {}) } });
    await prisma.auditLog.create({ data: { userId: actorId, action: 'PROMOTION_UPDATED', entityType: 'Promotion', entityId: id } }); return updated;
  }
  async previewPromotion(code: string, userId: string) {
    const cart = await prisma.cart.findUnique({ where: { userId }, include: { items: { include: { productVariant: true } } } });
    if (!cart || cart.items.length === 0) throw new HttpError(400, 'Giỏ hàng đang trống');
    const subtotal = cart.items.reduce((sum, item) => sum + toMinor(item.productVariant.price) * BigInt(item.quantity), 0n);
    return prisma.$transaction(async tx => { const { promotion, discountMinor } = await validatePromotion(tx, code, userId, subtotal); return { code: promotion.code, discountType: promotion.discountType, discountValue: promotion.discountValue, discountAmount: fromMinor(discountMinor), subtotal: fromMinor(subtotal), totalAfterDiscount: fromMinor(subtotal - discountMinor) }; });
  }

  async adminCancelOrder(orderId: string, reason: string, actorId: string) {
    return prisma.$transaction(async tx => {
      const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true, payments: true, shipments: { orderBy: { attemptNumber: 'desc' } } } });
      if (!order) throw new HttpError(404, 'Không tìm thấy đơn hàng');
      if (order.status === 'CANCELLED' || order.status === 'DELIVERED') throw new HttpError(409, 'Không thể hủy đơn ở trạng thái hiện tại');
      const handedOff = order.shipments.some((shipment: any) => ['PICKED_UP', 'IN_TRANSIT', 'DELIVERY_FAILED', 'RETURNING'].includes(shipment.status));
      if (handedOff && !order.shipments.every((shipment: any) => shipment.status === 'RETURNED')) throw new HttpError(409, 'Đơn đã bàn giao vận chuyển; chỉ được hủy sau khi hàng đã RETURNED');
      const latestShipment = order.shipments[0];
      const reservationAlreadyReleased = latestShipment?.status === 'RETURNED';
      if (!reservationAlreadyReleased && (order.status === 'CONFIRMED' || order.status === 'PROCESSING' || order.status === 'PENDING')) await releaseOrderInventory(tx, order, 'Giải phóng tồn kho do Admin hủy đơn');
      await releasePromotion(tx, orderId);
      const paid = order.payments.find((payment: any) => payment.status === 'SUCCESS');
      if (paid) {
        const existing = await tx.refund.findFirst({ where: { paymentId: paid.id, status: { in: ['PENDING', 'SUCCESS'] } } });
        const refundableMinor = toMinor(order.subtotal) - toMinor(order.discountAmount);
        if (!existing && refundableMinor > 0n) { const attempt = await tx.refund.count({ where: { paymentId: paid.id } }); await tx.refund.create({ data: { paymentId: paid.id, attemptNumber: attempt + 1, requestId: `refund-${order.orderNumber}-${attempt + 1}`, amount: fromMinor(refundableMinor), status: 'PENDING', reason: reason || 'Hoàn tiền khi Admin hủy đơn' } }); }
        if (!existing && refundableMinor === 0n) await audit(tx, actorId, 'REFUND_NOT_REQUIRED_ZERO_PRODUCT_NET', 'Payment', paid.id, { orderId });
      }
      const changed = await tx.order.updateMany({ where: { id: orderId, status: order.status }, data: { status: 'CANCELLED', cancelReason: reason, cancelledAt: new Date() } });
      if (changed.count !== 1) throw new HttpError(409, 'Đơn hàng vừa được cập nhật');
      await tx.orderStatusHistory.create({ data: { orderId, changedByUserId: actorId, oldStatus: order.status, newStatus: 'CANCELLED', note: reason } });
      await audit(tx, actorId, 'ORDER_CANCELLED', 'Order', orderId, { reason });
      return tx.order.findUnique({ where: { id: orderId }, include: { payments: true, shipments: true } });
    }, { isolationLevel: 'Serializable' });
  }

  async createShipment(orderId: string, actorId: string) {
    return prisma.$transaction(async tx => {
      const order = await tx.order.findUnique({ where: { id: orderId }, include: { shipments: { orderBy: { attemptNumber: 'desc' } } } });
      if (!order) throw new HttpError(404, 'Không tìm thấy đơn hàng');
      if (!['CONFIRMED', 'PROCESSING'].includes(order.status)) throw new HttpError(409, 'Chỉ tạo vận chuyển cho đơn đã xác nhận');
      const previous = order.shipments[0];
      if (previous && previous.status !== 'RETURNED') throw new HttpError(409, 'Lần giao trước phải ở trạng thái RETURNED mới được giao lại');
      const attemptNumber = (previous?.attemptNumber ?? 0) + 1;
      if (attemptNumber > 3) throw new HttpError(409, 'Đơn hàng đã vượt quá 3 lần giao');
      if (previous) {
        for (const item of await tx.orderItem.findMany({ where: { orderId } })) {
          const variant = await tx.productVariant.findUnique({ where: { id: item.productVariantId } }); if (!variant) throw new HttpError(409, 'Không tìm thấy SKU để giữ tồn kho giao lại');
          const changed = await tx.$executeRaw`UPDATE product_variants SET reserved_quantity = reserved_quantity + ${item.quantity} WHERE id = ${variant.id}::uuid AND stock_quantity - reserved_quantity >= ${item.quantity}`;
          if (changed !== 1) throw new HttpError(409, `Không đủ tồn khả dụng cho SKU ${variant.sku} để giao lại`);
          await tx.inventoryTransaction.create({ data: { productVariantId: variant.id, orderId, transactionType: 'RESERVE', quantityChange: 0, quantityBefore: variant.stockQuantity, quantityAfter: variant.stockQuantity, reservedChange: item.quantity, reservedBefore: variant.reservedQuantity, reservedAfter: variant.reservedQuantity + item.quantity, idempotencyKey: createIdempotencyKey('shipment-retry-reserve'), note: 'Giữ lại tồn kho cho lần giao tiếp theo' } });
        }
      }
      const shipment = await tx.shipment.create({ data: { orderId, attemptNumber, trackingCode: `TN-${order.orderNumber}-${attemptNumber}`, carrierName: 'MOCK', status: 'PREPARING' } });
      if (order.status === 'CONFIRMED') {
        await tx.order.update({ where: { id: orderId }, data: { status: 'PROCESSING' } });
        await tx.orderStatusHistory.create({ data: { orderId, oldStatus: 'CONFIRMED', newStatus: 'PROCESSING', note: 'Bắt đầu xử lý vận chuyển', changedByUserId: actorId } });
      }
      await audit(tx, actorId, 'SHIPMENT_CREATED', 'Shipment', shipment.id, { attemptNumber }); return shipment;
    }, { isolationLevel: 'Serializable' });
  }

  async updateShipmentStatus(shipmentId: string, status: string, note: string | undefined, actorId: string) {
    const transitions: Record<string, string[]> = { PREPARING: ['PICKED_UP'], PICKED_UP: ['IN_TRANSIT'], IN_TRANSIT: ['DELIVERED', 'DELIVERY_FAILED'], DELIVERY_FAILED: ['RETURNING'], RETURNING: ['RETURNED'], RETURNED: [], DELIVERED: [] };
    return prisma.$transaction(async tx => {
      const shipment = await tx.shipment.findUnique({ where: { id: shipmentId }, include: { order: { include: { items: true } } } });
      if (!shipment) throw new HttpError(404, 'Không tìm thấy lần vận chuyển');
      if (!transitions[shipment.status]?.includes(status)) throw new HttpError(409, `Không thể chuyển vận chuyển từ ${shipment.status} sang ${status}`);
      const now = new Date();
      const updated = await tx.shipment.update({ where: { id: shipmentId }, data: { status: status as any, ...(status === 'PICKED_UP' ? { shippedAt: now } : {}), ...(status === 'DELIVERED' ? { deliveredAt: now } : {}), ...(status === 'RETURNED' ? { returnedAt: now } : {}) } });
      if (status === 'DELIVERED') {
        const order = shipment.order;
        if (order.status === 'CANCELLED') throw new HttpError(409, 'Không thể giao đơn đã hủy');
        for (const item of order.items) {
          const variant = await tx.productVariant.findUnique({ where: { id: item.productVariantId } }); if (!variant) throw new HttpError(409, 'Không tìm thấy SKU');
          const changed = await tx.$executeRaw`UPDATE product_variants SET stock_quantity = stock_quantity - ${item.quantity}, reserved_quantity = reserved_quantity - ${item.quantity}, updated_at = NOW() WHERE id = ${variant.id}::uuid AND stock_quantity >= ${item.quantity} AND reserved_quantity >= ${item.quantity}`;
          if (changed !== 1) throw new HttpError(409, `Không thể xuất kho SKU ${variant.sku}; cần đối soát`);
          await tx.inventoryTransaction.create({ data: { productVariantId: variant.id, orderId: order.id, transactionType: 'SALE', quantityChange: -item.quantity, quantityBefore: variant.stockQuantity, quantityAfter: variant.stockQuantity - item.quantity, reservedChange: -item.quantity, reservedBefore: variant.reservedQuantity, reservedAfter: variant.reservedQuantity - item.quantity, idempotencyKey: `sale:${order.id}:${variant.id}`, note: 'Xuất kho khi giao hàng thành công' } });
        }
        await tx.order.update({ where: { id: order.id }, data: { status: 'DELIVERED', deliveredAt: now } });
        await tx.orderStatusHistory.create({ data: { orderId: order.id, oldStatus: order.status, newStatus: 'DELIVERED', note: 'Mock Shipping xác nhận giao hàng thành công', changedByUserId: actorId } });
        const successPayment = await tx.payment.findFirst({ where: { orderId: order.id, status: 'SUCCESS' } });
        if (successPayment) await tx.promotionUsage.updateMany({ where: { orderId: order.id, status: 'RESERVED' }, data: { status: 'APPLIED', usedAt: now } });
      }
      if (status === 'RETURNED') {
        await releaseOrderInventory(tx, shipment.order, 'Giải phóng reservation sau khi hàng hoàn về cửa hàng');
      }
      await audit(tx, actorId, 'SHIPMENT_STATUS_CHANGED', 'Shipment', shipmentId, { oldStatus: shipment.status, newStatus: status, note });
      return updated;
    }, { isolationLevel: 'Serializable' });
  }

  async listAdminPayments(query: { orderId?: string; status?: string; page: number; pageSize: number }) {
    const where: any = { ...(query.orderId ? { orderId: query.orderId } : {}), ...(query.status ? { status: query.status } : {}) };
    const [data, total] = await Promise.all([prisma.payment.findMany({ where, include: { order: { select: { orderNumber: true, user: { select: { fullName: true, email: true } } } }, refunds: true }, orderBy: { createdAt: 'desc' }, skip: (query.page - 1) * query.pageSize, take: query.pageSize }), prisma.payment.count({ where })]);
    return { data, pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
  }
  async listRefunds(query: { paymentId?: string; status?: string; page: number; pageSize: number }) {
    const where: any = { ...(query.paymentId ? { paymentId: query.paymentId } : {}), ...(query.status ? { status: query.status } : {}) };
    const [data, total] = await Promise.all([prisma.refund.findMany({ where, include: { payment: { include: { order: { select: { id: true, orderNumber: true, user: { select: { fullName: true, email: true } } } } } } }, orderBy: { createdAt: 'desc' }, skip: (query.page - 1) * query.pageSize, take: query.pageSize }), prisma.refund.count({ where })]);
    return { data, pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } };
  }
  async retryRefund(refundId: string, actorId: string) {
    return prisma.$transaction(async tx => {
      const old = await tx.refund.findUnique({ where: { id: refundId }, include: { payment: { include: { order: true } } } });
      if (!old) throw new HttpError(404, 'Không tìm thấy yêu cầu hoàn tiền');
      if (old.status !== 'FAILED') throw new HttpError(409, 'Chỉ được thử lại khi lần hoàn trước đã được xác minh FAILED');
      const unresolved = await tx.refund.findFirst({ where: { paymentId: old.paymentId, status: { in: ['PENDING', 'SUCCESS'] } } });
      if (unresolved) throw new HttpError(409, unresolved.status === 'SUCCESS' ? 'Giao dịch đã được hoàn tiền thành công' : 'Đang có một lần hoàn tiền cần đối soát; không tạo thêm lần thử');
      const totalSuccessful = await tx.refund.aggregate({ where: { paymentId: old.paymentId, status: 'SUCCESS' }, _sum: { amount: true } });
      const eligible = toMinor(old.payment.order.subtotal) - toMinor(old.payment.order.discountAmount);
      if (toMinor(totalSuccessful._sum.amount ?? 0) + toMinor(old.amount) > eligible) throw new HttpError(422, 'Tổng số tiền hoàn vượt số tiền sản phẩm được phép hoàn');
      const attemptNumber = (await tx.refund.count({ where: { paymentId: old.paymentId } })) + 1;
      const next = await tx.refund.create({ data: { paymentId: old.paymentId, attemptNumber, requestId: `refund-retry-${old.payment.order.orderNumber}-${attemptNumber}-${crypto.randomUUID()}`, amount: old.amount, status: 'PENDING', reason: old.reason ?? 'Thử lại hoàn tiền sau khi xác minh FAILED' } });
      await audit(tx, actorId, 'REFUND_RETRY_CREATED', 'Refund', next.id, { previousRefundId: refundId, attemptNumber }); return next;
    }, { isolationLevel: 'Serializable' });
  }

  async resolveMockRefund(refundId: string, outcome: 'SUCCESS' | 'FAILED', actorId: string) {
    return prisma.$transaction(async tx => {
      const refund = await tx.refund.findUnique({ where: { id: refundId }, include: { payment: { include: { order: true } } } });
      if (!refund) throw new HttpError(404, 'Không tìm thấy yêu cầu hoàn tiền');
      if (refund.payment.provider !== 'MOCK') throw new HttpError(409, 'Chỉ có thể mô phỏng kết quả với khoản thanh toán Mock; giao dịch MoMo cần đối soát qua nhà cung cấp');
      if (refund.status !== 'PENDING') throw new HttpError(409, 'Chỉ có thể xử lý yêu cầu hoàn tiền đang chờ');
      if (outcome === 'SUCCESS') {
        const aggregate = await tx.refund.aggregate({ where: { paymentId: refund.paymentId, status: 'SUCCESS' }, _sum: { amount: true } });
        const eligible = toMinor(refund.payment.order.subtotal) - toMinor(refund.payment.order.discountAmount);
        if (toMinor(aggregate._sum.amount ?? 0) + toMinor(refund.amount) > eligible) throw new HttpError(422, 'Tổng tiền hoàn vượt số tiền sản phẩm được phép hoàn');
        const anotherSuccess = await tx.refund.findFirst({ where: { paymentId: refund.paymentId, status: 'SUCCESS' } });
        if (anotherSuccess) throw new HttpError(409, 'Khoản thanh toán đã có hoàn tiền thành công');
      }
      const updated = await tx.refund.update({ where: { id: refundId }, data: {
        status: outcome, completedAt: outcome === 'SUCCESS' ? new Date() : null,
        providerRefundId: outcome === 'SUCCESS' ? `MOCK-REFUND-${crypto.randomUUID()}` : undefined,
      } });
      await audit(tx, actorId, 'MOCK_REFUND_RESOLVED', 'Refund', refundId, { outcome });
      return updated;
    }, { isolationLevel: 'Serializable' });
  }

  async revenueReport(month: number, year: number) {
    const start = new Date(Date.UTC(year, month - 1, 1)); const end = new Date(Date.UTC(year, month, 1));
    const orders = await prisma.order.findMany({ where: { status: 'DELIVERED', deliveredAt: { gte: start, lt: end }, payments: { some: { status: 'SUCCESS' } } }, select: { id: true, orderNumber: true, subtotal: true, discountAmount: true, deliveredAt: true } });
    const revenueMinor = orders.reduce((sum, order) => sum + toMinor(order.subtotal) - toMinor(order.discountAmount), 0n);
    return { month, year, orderCount: orders.length, revenue: fromMinor(revenueMinor), revenueVnd: asNumber(revenueMinor), orders };
  }

  async confirmCodCollection(orderId: string, collectedAmount: unknown, idempotencyKey: string, actorId: string) {
    return prisma.$transaction(async tx => {
      const order = await tx.order.findUnique({ where: { id: orderId }, include: { payments: true } });
      if (!order) throw new HttpError(404, 'Không tìm thấy đơn hàng');
      if (order.paymentMethod !== 'COD' || order.status !== 'DELIVERED') throw new HttpError(409, 'Chỉ xác nhận COD sau khi giao hàng thành công');
      if (toMinor(collectedAmount) !== toMinor(order.totalAmount)) throw new HttpError(422, 'Số tiền thu phải bằng tổng thanh toán của đơn');
      const payment = order.payments.find(p => p.method === 'COD' && p.provider === 'INTERNAL');
      if (!payment) throw new HttpError(409, 'Không tìm thấy khoản COD cần đối soát');
      if (payment.status === 'SUCCESS') return payment;
      const updated = await tx.payment.updateMany({ where: { id: payment.id, status: 'PENDING' }, data: { status: 'SUCCESS', paidAt: new Date(), requestId: payment.requestId } });
      if (updated.count !== 1) throw new HttpError(409, 'Khoản COD vừa được cập nhật');
      await tx.promotionUsage.updateMany({ where: { orderId, status: 'RESERVED' }, data: { status: 'APPLIED', usedAt: new Date() } });
      await audit(tx, actorId, 'COD_COLLECTION_CONFIRMED', 'Payment', payment.id, { idempotencyKey });
      return tx.payment.findUnique({ where: { id: payment.id } });
    }, { isolationLevel: 'Serializable' });
  }
}

export const commerceService = new CommerceService();
