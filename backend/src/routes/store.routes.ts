import { Router } from 'express';
import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/async-handler.js';
const router = Router();
router.get('/shipping-fee', asyncHandler(async (_req, res) => {
  const setting = await prisma.systemSetting.findUnique({ where: { settingKey: 'shipping_fee' } });
  res.json({ success: true, data: { amount: Number(setting?.settingValue ?? 30000), currency: 'VND' } });
}));
export default router;
