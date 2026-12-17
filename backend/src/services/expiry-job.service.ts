import { prisma } from '../config/database.js';
import { fromMinor, toMinor } from '../utils/money.js';

/**
 * Two independent deadlines are enforced:
 * - MOMO payment: 15 minutes. Only an unpaid MoMo order is cancelled here.
 * - Admin confirmation: 24 hours for every method. Paid MoMo orders are cancelled
 *   at this deadline and receive a pending refund attempt; the order is never reopened.
 */
export async function expirePendingOrders() {
  const now = new Date();
  const candidates = await prisma.order.findMany({
    where: {
      status: 'PENDING',
      OR: [
        { paymentMethod: 'MOMO', paymentDeadlineAt: { lte: now }, payments: { none: { status: 'SUCCESS' } } },
        { adminConfirmationDeadlineAt: { lte: now } },
      ],
    },
    include: { items: true, payments: true },
    take: 100,
    orderBy: { createdAt: 'asc' },
  });

  for (const candidate of candidates) {
    try {
      await prisma.$transaction(async tx => {
        const order = await tx.order.findUnique({ where: { id: candidate.id }, include: { items: true, payments: true } });
        if (!order || order.status !== 'PENDING') return;
        const successfulPayment = order.payments.find(payment => payment.status === 'SUCCESS');
        const momoPaymentExpired = order.paymentMethod === 'MOMO' && !!order.paymentDeadlineAt && order.paymentDeadlineAt <= now && !successfulPayment;
        const adminConfirmationExpired = order.adminConfirmationDeadlineAt <= now;

        // A successful MoMo IPN must not be cancelled at the 15-minute payment deadline.
        if (!momoPaymentExpired && !adminConfirmationExpired) return;
        const reason = adminConfirmationExpired
          ? 'Quá 24 giờ chưa được Admin xác nhận đơn hàng'
          : 'Quá 15 phút chưa hoàn tất thanh toán MoMo';

        const claimed = await tx.order.updateMany({
          where: { id: order.id, status: 'PENDING' },
          data: { status: 'CANCELLED', cancelledAt: now, cancelReason: reason },
        });
        if (claimed.count !== 1) return;

        if (successfulPayment && adminConfirmationExpired) {
          const activeRefund = await tx.refund.findFirst({ where: { paymentId: successfulPayment.id, status: { in: ['PENDING', 'SUCCESS'] } } });
          const refundableMinor = toMinor(order.subtotal) - toMinor(order.discountAmount);
          if (!activeRefund && refundableMinor > 0n) {
            const attemptNumber = (await tx.refund.count({ where: { paymentId: successfulPayment.id } })) + 1;
            await tx.refund.create({ data: {
              paymentId: successfulPayment.id,
              attemptNumber,
              requestId: `expiry-refund-${order.orderNumber}-${attemptNumber}`,
              amount: fromMinor(refundableMinor),
              status: 'PENDING',
              reason: 'Đơn MoMo đã thanh toán nhưng quá 24 giờ chưa được Admin xác nhận; cần đối soát hoàn tiền sản phẩm',
            } });
          }
        }

        for (const item of order.items) {
          const variant = await tx.productVariant.findUnique({ where: { id: item.productVariantId } });
          if (!variant) throw new Error(`Missing product variant ${item.productVariantId} while expiring ${order.orderNumber}`);
          const changed = await tx.$executeRaw`UPDATE product_variants SET reserved_quantity = reserved_quantity - ${item.quantity}, updated_at = NOW() WHERE id = ${variant.id}::uuid AND reserved_quantity >= ${item.quantity}`;
          if (changed !== 1) throw new Error(`Inventory reservation mismatch for ${variant.sku} while expiring ${order.orderNumber}`);
          await tx.inventoryTransaction.create({ data: {
            productVariantId: variant.id,
            orderId: order.id,
            transactionType: 'RELEASE',
            quantityChange: 0,
            quantityBefore: variant.stockQuantity,
            quantityAfter: variant.stockQuantity,
            reservedChange: -item.quantity,
            reservedBefore: variant.reservedQuantity,
            reservedAfter: variant.reservedQuantity - item.quantity,
            idempotencyKey: `expiry-release:${order.id}:${variant.id}`,
            note: reason,
          } });
        }
        await tx.promotionUsage.updateMany({ where: { orderId: order.id, status: 'RESERVED' }, data: { status: 'RELEASED' } });
        await tx.payment.updateMany({ where: { orderId: order.id, status: 'PENDING' }, data: { status: 'EXPIRED' } });
        await tx.orderStatusHistory.create({ data: { orderId: order.id, oldStatus: 'PENDING', newStatus: 'CANCELLED', note: reason } });
        await tx.auditLog.create({ data: { action: 'ORDER_EXPIRED', entityType: 'Order', entityId: order.id, details: { reason, hadSuccessfulPayment: Boolean(successfulPayment) } } });
      }, { isolationLevel: 'Serializable', timeout: 15000 });
    } catch (error) {
      console.error('Expire order failed', candidate.orderNumber, error);
    }
  }
}
