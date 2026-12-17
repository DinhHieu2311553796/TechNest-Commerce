import type { Request, Response } from 'express';
import { z } from 'zod';
import { UserService } from '../services/user.service.js';
import { asyncHandler } from '../utils/async-handler.js';

const service = new UserService();
const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(9).max(20),
});
const addressSchema = z.object({
  recipientName: z.string().trim().min(2).max(100),
  recipientPhone: z.string().trim().min(9).max(20),
  province: z.string().trim().min(2).max(100),
  ward: z.string().trim().min(2).max(100),
  addressDetail: z.string().trim().min(3).max(255),
  isDefault: z.boolean().optional(),
});
const uuidSchema = z.uuid();
const passwordSchema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: z.string().min(8).max(128), confirmPassword: z.string().min(8).max(128) }).refine(v => v.newPassword === v.confirmPassword, { path: ['confirmPassword'], message: 'Mật khẩu xác nhận không khớp' });

export const getMyProfile = asyncHandler(async (req: Request, res: Response) => {
  const data = await service.getProfile(req.auth!.userId);
  res.json({ success: true, data });
});

export const updateMyProfile = asyncHandler(async (req: Request, res: Response) => {
  const input = profileSchema.parse(req.body);
  const data = await service.updateProfile(req.auth!.userId, input);
  res.json({ success: true, data, message: 'Đã cập nhật thông tin tài khoản' });
});

export const listMyAddresses = asyncHandler(async (req: Request, res: Response) => {
  const data = await service.listAddresses(req.auth!.userId);
  res.json({ success: true, data });
});

export const createMyAddress = asyncHandler(async (req: Request, res: Response) => {
  const input = addressSchema.parse(req.body);
  const data = await service.createAddress(req.auth!.userId, input);
  res.status(201).json({ success: true, data, message: 'Đã thêm địa chỉ nhận hàng' });
});

export const updateMyAddress = asyncHandler(async (req: Request, res: Response) => {
  const addressId = uuidSchema.parse(req.params.addressId);
  const input = addressSchema.parse(req.body);
  const data = await service.updateAddress(req.auth!.userId, addressId, input);
  res.json({ success: true, data, message: 'Đã cập nhật địa chỉ nhận hàng' });
});

export const deleteMyAddress = asyncHandler(async (req: Request, res: Response) => {
  const addressId = uuidSchema.parse(req.params.addressId);
  const data = await service.deleteAddress(req.auth!.userId, addressId);
  res.json({ success: true, data, message: 'Đã xóa địa chỉ nhận hàng' });
});


export const updateMyPendingOrderShippingAddress = asyncHandler(async (req: Request, res: Response) => {
  const orderId = uuidSchema.parse(req.params.orderId);
  const input = addressSchema.omit({ isDefault: true }).parse(req.body);
  const data = await service.updatePendingOrderShippingAddress(req.auth!.userId, orderId, input);
  res.json({ success: true, data, message: 'Đã cập nhật địa chỉ giao hàng của đơn hàng' });
});

export const changeMyPassword = asyncHandler(async (req: Request, res: Response) => {
  const input = passwordSchema.parse(req.body);
  const data = await service.changePassword(req.auth!.userId, input.currentPassword, input.newPassword);
  res.json({ success: true, data, message: 'Đã đổi mật khẩu. Bạn cần đăng nhập lại trên các thiết bị khác.' });
});
