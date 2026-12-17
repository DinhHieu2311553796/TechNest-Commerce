import { prisma } from '../config/database.js';
import argon2 from 'argon2';
import { HttpError } from '../utils/http-error.js';

export type ProfileInput = { fullName: string; phone: string };
export type AddressInput = {
  recipientName: string;
  recipientPhone: string;
  province: string;
  ward: string;
  addressDetail: string;
  isDefault?: boolean;
};

const publicProfileSelect = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  role: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} as const;

export class UserService {
  async getProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: publicProfileSelect,
    });
    if (!user) throw new HttpError(404, 'Không tìm thấy tài khoản', 'USER_NOT_FOUND');
    return user;
  }

  async updateProfile(userId: string, input: ProfileInput) {
    try {
      return await prisma.$transaction(async (tx) => {
        const user = await tx.user.update({
          where: { id: userId },
          data: {
            fullName: input.fullName.trim(),
            phone: input.phone.replace(/[\s-]/g, ''),
          },
          select: publicProfileSelect,
        });

        await tx.auditLog.create({
          data: {
            userId,
            action: 'PROFILE_UPDATED',
            entityType: 'User',
            entityId: userId,
            details: { changedFields: ['fullName', 'phone'] },
          },
        });
        return user;
      });
    } catch (error) {
      if (isPrismaError(error, 'P2002')) {
        throw new HttpError(409, 'Số điện thoại đã được sử dụng', 'PHONE_EXISTS');
      }
      if (isPrismaError(error, 'P2025')) {
        throw new HttpError(404, 'Không tìm thấy tài khoản', 'USER_NOT_FOUND');
      }
      throw error;
    }
  }

  async listAddresses(userId: string) {
    return prisma.userAddress.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
  }

  async createAddress(userId: string, input: AddressInput) {
    return prisma.$transaction(async (tx) => {
      const existingCount = await tx.userAddress.count({ where: { userId } });
      const shouldBeDefault = input.isDefault === true || existingCount === 0;

      if (shouldBeDefault) {
        await tx.userAddress.updateMany({
          where: { userId, isDefault: true },
          data: { isDefault: false },
        });
      }

      const address = await tx.userAddress.create({
        data: {
          userId,
          recipientName: input.recipientName.trim(),
          recipientPhone: input.recipientPhone.replace(/[\s-]/g, ''),
          province: input.province.trim(),
          ward: input.ward.trim(),
          addressDetail: input.addressDetail.trim(),
          isDefault: shouldBeDefault,
        },
      });

      await tx.auditLog.create({
        data: {
          userId,
          action: 'ADDRESS_CREATED',
          entityType: 'UserAddress',
          entityId: address.id,
        },
      });
      return address;
    });
  }

  async updateAddress(userId: string, addressId: string, input: AddressInput) {
    return prisma.$transaction(async (tx) => {
      const current = await tx.userAddress.findFirst({ where: { id: addressId, userId } });
      if (!current) throw new HttpError(404, 'Không tìm thấy địa chỉ', 'ADDRESS_NOT_FOUND');

      if (input.isDefault === true) {
        await tx.userAddress.updateMany({
          where: { userId, isDefault: true, id: { not: addressId } },
          data: { isDefault: false },
        });
      }

      let nextDefault = input.isDefault ?? current.isDefault;
      if (input.isDefault === false && current.isDefault) {
        const replacement = await tx.userAddress.findFirst({
          where: { userId, id: { not: addressId } },
          orderBy: { createdAt: 'asc' },
        });
        if (replacement) {
          // Clear the current default before setting another one because the
          // database has a partial unique index allowing only one default/user.
          await tx.userAddress.update({ where: { id: addressId }, data: { isDefault: false } });
          await tx.userAddress.update({ where: { id: replacement.id }, data: { isDefault: true } });
          nextDefault = false;
        } else {
          // Keep one default address when this is the user's only saved address.
          nextDefault = true;
        }
      }

      const address = await tx.userAddress.update({
        where: { id: addressId },
        data: {
          recipientName: input.recipientName.trim(),
          recipientPhone: input.recipientPhone.replace(/[\s-]/g, ''),
          province: input.province.trim(),
          ward: input.ward.trim(),
          addressDetail: input.addressDetail.trim(),
          isDefault: nextDefault,
        },
      });

      await tx.auditLog.create({
        data: {
          userId,
          action: 'ADDRESS_UPDATED',
          entityType: 'UserAddress',
          entityId: addressId,
        },
      });
      return address;
    });
  }

  async deleteAddress(userId: string, addressId: string) {
    return prisma.$transaction(async (tx) => {
      const current = await tx.userAddress.findFirst({ where: { id: addressId, userId } });
      if (!current) throw new HttpError(404, 'Không tìm thấy địa chỉ', 'ADDRESS_NOT_FOUND');

      await tx.userAddress.delete({ where: { id: addressId } });

      if (current.isDefault) {
        const replacement = await tx.userAddress.findFirst({
          where: { userId },
          orderBy: { createdAt: 'asc' },
        });
        if (replacement) {
          await tx.userAddress.update({ where: { id: replacement.id }, data: { isDefault: true } });
        }
      }

      await tx.auditLog.create({
        data: {
          userId,
          action: 'ADDRESS_DELETED',
          entityType: 'UserAddress',
          entityId: addressId,
        },
      });
      return { id: addressId, deleted: true };
    });
  }
  async updatePendingOrderShippingAddress(userId: string, orderId: string, input: AddressInput) {
    return prisma.$transaction(async tx => {
      const order = await tx.order.findFirst({ where: { id: orderId, userId } });
      if (!order) throw new HttpError(404, 'Không tìm thấy đơn hàng', 'ORDER_NOT_FOUND');
      if (order.status !== 'PENDING') throw new HttpError(409, 'Chỉ được sửa địa chỉ khi đơn hàng còn PENDING', 'ORDER_ADDRESS_LOCKED');
      const updated = await tx.order.update({ where: { id: orderId }, data: {
        recipientName: input.recipientName.trim(),
        recipientPhone: input.recipientPhone.replace(/[\s-]/g, ''),
        province: input.province.trim(), ward: input.ward.trim(), addressDetail: input.addressDetail.trim(),
      } });
      await tx.auditLog.create({ data: { userId, action: 'ORDER_SHIPPING_ADDRESS_UPDATED', entityType: 'Order', entityId: orderId, details: { previousProvince: order.province, previousWard: order.ward } } });
      return updated;
    }, { isolationLevel: 'Serializable' });
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user || !(await argon2.verify(user.passwordHash, currentPassword))) throw new HttpError(400, 'Mật khẩu hiện tại không chính xác', 'CURRENT_PASSWORD_INVALID');
    if (currentPassword === newPassword) throw new HttpError(422, 'Mật khẩu mới phải khác mật khẩu hiện tại');
    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await prisma.$transaction(async tx => {
      await tx.user.update({ where: { id: userId }, data: { passwordHash } });
      await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.auditLog.create({ data: { userId, action: 'PASSWORD_CHANGED', entityType: 'User', entityId: userId } });
    });
    return { changed: true, sessionsRevoked: true };
  }

}

function isPrismaError(error: unknown, code: string): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === code;
}
