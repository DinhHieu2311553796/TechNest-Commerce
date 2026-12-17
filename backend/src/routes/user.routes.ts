import { Router } from 'express';
import {
  createMyAddress,
  deleteMyAddress,
  getMyProfile,
  listMyAddresses,
  updateMyAddress,
  updateMyProfile,
  updateMyPendingOrderShippingAddress,
  changeMyPassword,
} from '../controllers/user.controller.js';
import { requireAuth } from '../middlewares/auth.js';

const router = Router();
router.use(requireAuth);

router.get('/me', getMyProfile);
router.patch('/me', updateMyProfile);
router.get('/me/profile', getMyProfile);
router.patch('/me/profile', updateMyProfile);
router.patch('/me/password', changeMyPassword);
router.patch('/me/orders/:orderId/shipping-address', updateMyPendingOrderShippingAddress);
router.get('/me/addresses', listMyAddresses);
router.post('/me/addresses', createMyAddress);
router.patch('/me/addresses/:addressId', updateMyAddress);
router.delete('/me/addresses/:addressId', deleteMyAddress);

export default router;
