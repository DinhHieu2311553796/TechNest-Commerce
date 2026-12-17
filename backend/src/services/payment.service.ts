import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { prisma } from '../config/database.js';
import { HttpError } from '../utils/http-error.js';
import { fromMinor, toMinor } from '../utils/money.js';

function sign(raw: string, secret: string) { return crypto.createHmac('sha256', secret).update(raw, 'utf8').digest('hex'); }
function safeEqual(a: string, b: string) {
  const left = Buffer.from(a, 'utf8'); const right = Buffer.from(b, 'utf8');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}
export class PaymentService {
  async createMomoAttempt(orderId: string, userId: string, idempotencyKey: string, ipAddress: string) {
    if (env.MOMO_MODE !== 'sandbox' && env.NODE_ENV === 'production') throw new HttpError(503, 'Mock Payment không được bật trong môi trường production', 'MOCK_PAYMENT_DISABLED');
    if (env.MOMO_MODE === 'sandbox' && (!env.MOMO_PARTNER_CODE || !env.MOMO_ACCESS_KEY || !env.MOMO_SECRET_KEY || !env.MOMO_ENDPOINT || !env.MOMO_REDIRECT_URL || !env.MOMO_IPN_URL)) {
      throw new HttpError(503, 'Thiếu cấu hình MoMo Sandbox. Hãy điền các biến MOMO_* trong backend/.env', 'MOMO_NOT_CONFIGURED');
    }
    const requestId = await prisma.$transaction(async tx => {
      const order = await tx.order.findFirst({ where: { id: orderId, userId }, include: { payments: true } });
      if (!order) throw new HttpError(404, 'Không tìm thấy đơn hàng');
      if (order.paymentMethod !== 'MOMO' || order.status !== 'PENDING') throw new HttpError(409, 'Đơn hàng không ở trạng thái chờ thanh toán MoMo');
      if (!order.paymentDeadlineAt || order.paymentDeadlineAt <= new Date()) throw new HttpError(409, 'Đơn hàng đã hết hạn thanh toán');
      if (order.payments.some(p => p.status === 'SUCCESS')) throw new HttpError(409, 'Đơn hàng đã được thanh toán');
      // MoMo requestId is limited to 50 characters. The UUID-derived suffix remains unique after truncation.
      const externalRequestId = `${order.orderNumber}-${idempotencyKey.trim()}`.slice(0, 50);
      const duplicate = await tx.payment.findUnique({ where: { requestId: externalRequestId } });
      if (duplicate) {
        if (duplicate.status !== 'PENDING') throw new HttpError(409, 'Khóa idempotency này đã được dùng cho một lần thanh toán không còn chờ; hãy tạo khóa mới để thử lại');
        return { payment: duplicate, order };
      }
      const attemptNumber = (await tx.payment.count({ where: { orderId } })) + 1;
      const payment = await tx.payment.create({ data: { orderId, attemptNumber, method: 'MOMO', provider: env.MOMO_MODE === 'sandbox' ? 'MOMO' : 'MOCK', amount: order.totalAmount, status: 'PENDING', requestId: externalRequestId, expiresAt: order.paymentDeadlineAt } });
      return { payment, order };
    }, { isolationLevel: 'Serializable' });

    if (requestId.payment.paymentUrl) return requestId.payment;
    if (env.MOMO_MODE !== 'sandbox') {
      return prisma.payment.update({ where: { id: requestId.payment.id }, data: { paymentUrl: `${env.FRONTEND_ORIGIN}/thanh-toan/mock?paymentId=${requestId.payment.id}` } });
    }
    const amount = (toMinor(requestId.order.totalAmount) / 100n).toString();
    const extraData = '';
    const orderInfo = `Thanh toan don hang ${requestId.order.orderNumber}`;
    const requestType = 'captureWallet';
    const raw = `accessKey=${env.MOMO_ACCESS_KEY}&amount=${amount}&extraData=${extraData}&ipnUrl=${env.MOMO_IPN_URL}&orderId=${requestId.order.orderNumber}&orderInfo=${orderInfo}&partnerCode=${env.MOMO_PARTNER_CODE}&redirectUrl=${env.MOMO_REDIRECT_URL}&requestId=${requestId.payment.requestId}&requestType=${requestType}`;
    const signature = sign(raw, env.MOMO_SECRET_KEY);
    try {
      const response = await fetch(env.MOMO_ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ partnerCode: env.MOMO_PARTNER_CODE, accessKey: env.MOMO_ACCESS_KEY, requestId: requestId.payment.requestId, amount: Number(amount), orderId: requestId.order.orderNumber, orderInfo, redirectUrl: env.MOMO_REDIRECT_URL, ipnUrl: env.MOMO_IPN_URL, requestType, extraData, lang: 'vi', ipAddress: ipAddress || '127.0.0.1', signature }) });
      const payload: any = await response.json().catch(() => ({}));
      if (!response.ok || payload.resultCode !== 0 || !payload.payUrl) throw new Error(payload.message || 'MoMo Sandbox không tạo được liên kết thanh toán');
      return prisma.payment.update({ where: { id: requestId.payment.id }, data: { paymentUrl: payload.payUrl } });
    } catch (error) {
      await prisma.payment.updateMany({ where: { id: requestId.payment.id, status: 'PENDING' }, data: { status: 'FAILED' } });
      throw new HttpError(502, error instanceof Error ? error.message : 'Không thể kết nối MoMo Sandbox', 'MOMO_CREATE_FAILED');
    }
  }

  async handleMomoIpn(body: Record<string, unknown>) {
    if (env.MOMO_MODE !== 'sandbox' || !env.MOMO_ACCESS_KEY || !env.MOMO_SECRET_KEY) throw new HttpError(503, 'MoMo IPN chỉ được bật khi cấu hình MOMO_MODE=sandbox', 'MOMO_NOT_CONFIGURED');
    const fields = ['accessKey', 'amount', 'extraData', 'message', 'orderId', 'orderInfo', 'orderType', 'partnerCode', 'payType', 'requestId', 'responseTime', 'resultCode', 'transId'];
    const values = Object.fromEntries(fields.map(key => [key, String(body[key] ?? '')]));
    if (values.accessKey !== env.MOMO_ACCESS_KEY || values.partnerCode !== env.MOMO_PARTNER_CODE) throw new HttpError(401, 'Thông tin MoMo IPN không hợp lệ', 'MOMO_IPN_INVALID');
    const raw = `accessKey=${values.accessKey}&amount=${values.amount}&extraData=${values.extraData}&message=${values.message}&orderId=${values.orderId}&orderInfo=${values.orderInfo}&orderType=${values.orderType}&partnerCode=${values.partnerCode}&payType=${values.payType}&requestId=${values.requestId}&responseTime=${values.responseTime}&resultCode=${values.resultCode}&transId=${values.transId}`;
    const expected = sign(raw, env.MOMO_SECRET_KEY);
    if (!safeEqual(expected, String(body.signature ?? ''))) throw new HttpError(401, 'Chữ ký MoMo IPN không hợp lệ', 'MOMO_SIGNATURE_INVALID');
    const payment = await prisma.payment.findUnique({ where: { requestId: values.requestId }, include: { order: { include: { items: true } } } });
    if (!payment || payment.provider !== 'MOMO') throw new HttpError(404, 'Không tìm thấy lần thanh toán MoMo');
    if (values.orderId !== payment.order.orderNumber) throw new HttpError(422, 'Mã đơn hàng IPN không khớp lần thanh toán', 'MOMO_ORDER_MISMATCH');
    if (toMinor(payment.amount) !== toMinor(values.amount)) throw new HttpError(422, 'Số tiền IPN không khớp đơn hàng', 'MOMO_AMOUNT_MISMATCH');
    return prisma.$transaction(async tx => {
      const current = await tx.payment.findUnique({ where: { id: payment.id } });
      if (!current) throw new HttpError(404, 'Không tìm thấy khoản thanh toán');
      if (current.status === 'SUCCESS' || (values.transId && current.providerTransactionId === values.transId)) {
        return { acknowledged: true, duplicate: true };
      }
      if (values.resultCode !== '0') {
        await tx.payment.update({ where: { id: current.id }, data: { status: 'FAILED', providerTransactionId: values.transId || undefined } });
        return { acknowledged: true, success: false };
      }
      const existingSuccessfulAttempt = await tx.payment.findFirst({
        where: { orderId: payment.orderId, status: 'SUCCESS', id: { not: current.id } },
        select: { id: true },
      });
      if (existingSuccessfulAttempt) {
        // The database invariant permits only one successful Payment per Order.
        // A second provider success is acknowledged but flagged for manual reconciliation;
        // do not create an automatic partial refund because shipping/refund policy is separate.
        await tx.payment.update({ where: { id: current.id }, data: { status: 'FAILED', providerTransactionId: values.transId || undefined } });
        await tx.auditLog.create({ data: {
          action: 'MOMO_DUPLICATE_CHARGE_REQUIRES_RECONCILIATION',
          entityType: 'Payment', entityId: current.id,
          details: { orderId: payment.orderId, existingSuccessfulPaymentId: existingSuccessfulAttempt.id, providerTransactionId: values.transId, amount: values.amount },
        } });
        return { acknowledged: true, success: false, duplicateCharge: true, reconciliationRequired: true };
      }
      await tx.payment.update({ where: { id: current.id }, data: { status: 'SUCCESS', providerTransactionId: values.transId || undefined, paidAt: new Date() } });
      const order = await tx.order.findUnique({ where: { id: payment.orderId }, include: { items: true } });
      if (!order) throw new HttpError(404, 'Không tìm thấy đơn hàng');
      const isLate = order.status === 'CANCELLED' || !order.paymentDeadlineAt || order.paymentDeadlineAt < new Date();
      if (order.status === 'PENDING' && isLate) {
        // A late callback must never reopen an expired/cancelled order.
        for (const item of order.items) {
          const variant = await tx.productVariant.findUnique({ where: { id: item.productVariantId } }); if (!variant) continue;
          const changed = await tx.$executeRaw`UPDATE product_variants SET reserved_quantity = reserved_quantity - ${item.quantity}, updated_at = NOW() WHERE id = ${variant.id}::uuid AND reserved_quantity >= ${item.quantity}`;
          if (changed === 1) await tx.inventoryTransaction.create({ data: { productVariantId: variant.id, orderId: order.id, transactionType: 'RELEASE', quantityChange: 0, quantityBefore: variant.stockQuantity, quantityAfter: variant.stockQuantity, reservedChange: -item.quantity, reservedBefore: variant.reservedQuantity, reservedAfter: variant.reservedQuantity - item.quantity, idempotencyKey: `late-momo-release:${order.id}:${variant.id}`, note: 'Giải phóng tồn kho do IPN thanh toán đến muộn sau hạn 15 phút' } });
        }
        await tx.promotionUsage.updateMany({ where: { orderId: order.id, status: 'RESERVED' }, data: { status: 'RELEASED' } });
        await tx.order.update({ where: { id: order.id }, data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: 'MoMo xác nhận thanh toán sau hạn thanh toán' } });
        await tx.orderStatusHistory.create({ data: { orderId: order.id, oldStatus: 'PENDING', newStatus: 'CANCELLED', note: 'IPN thanh toán đến muộn; đơn không được mở lại, tạo hoàn tiền' } });
      }
      if (order.status === 'CANCELLED' || isLate) {
        const existingRefund = await tx.refund.findFirst({ where: { paymentId: current.id, status: { in: ['PENDING', 'SUCCESS'] } } });
        const refundableMinor = toMinor(order.subtotal) - toMinor(order.discountAmount);
        if (!existingRefund && refundableMinor > 0n) {
          const attemptNumber = (await tx.refund.count({ where: { paymentId: current.id } })) + 1;
          await tx.refund.create({ data: { paymentId: current.id, attemptNumber, requestId: `late-ipn-${payment.orderId}-${attemptNumber}`, amount: fromMinor(refundableMinor), status: 'PENDING', reason: 'MoMo IPN hợp lệ đến sau khi đơn đã hết hạn/hủy; cần hoàn tiền sản phẩm' } });
        }
        if (!existingRefund && refundableMinor === 0n) await tx.auditLog.create({ data: { action: 'LATE_MOMO_PAYMENT_ZERO_PRODUCT_NET', entityType: 'Payment', entityId: current.id, details: { orderId: payment.orderId } } });
      }
      return { acknowledged: true, success: true, late: isLate };
    }, { isolationLevel: 'Serializable' });
  }

  async completeMockPayment(paymentId: string, userId: string) {
    if (env.NODE_ENV === 'production') throw new HttpError(404, 'Không tìm thấy tài nguyên');
    return prisma.$transaction(async tx => {
      const payment = await tx.payment.findFirst({ where: { id: paymentId, provider: 'MOCK', order: { userId } }, include: { order: true } });
      if (!payment) throw new HttpError(404, 'Không tìm thấy giao dịch thử nghiệm');
      if (payment.status === 'SUCCESS') return payment;
      if (payment.status !== 'PENDING') throw new HttpError(409, 'Giao dịch không còn ở trạng thái chờ thanh toán');
      if (!payment.expiresAt || payment.expiresAt <= new Date() || payment.order.status !== 'PENDING') throw new HttpError(409, 'Đơn hàng đã hết hạn thanh toán');
      const count = await tx.payment.count({ where: { orderId: payment.orderId, status: 'SUCCESS' } }); if (count > 0) throw new HttpError(409, 'Đơn hàng đã có khoản thanh toán thành công');
      const updated = await tx.payment.update({ where: { id: payment.id }, data: { status: 'SUCCESS', paidAt: new Date(), providerTransactionId: `MOCK-${crypto.randomUUID()}` } });
      // Promotion usage remains RESERVED until both delivery and successful payment are confirmed.
      return updated;
    }, { isolationLevel: 'Serializable' });
  }
}
export const paymentService = new PaymentService();
