import { Router } from 'express';
import { completeMockPayment, momoIpn } from '../controllers/commerce.controller.js';
import { requireAuth } from '../middlewares/auth.js';
const router = Router();
router.post('/momo/ipn', momoIpn);
router.post('/mock/:paymentId/complete', requireAuth, completeMockPayment);
export default router;
