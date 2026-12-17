import {Router} from 'express';
import {cancelMyOrder,checkout,getMyOrder,getMyOrderRefunds,listMyOrders} from '../controllers/order.controller.js';
import {createMomoPayment} from '../controllers/commerce.controller.js';
import {requireAuth} from '../middlewares/auth.js';
const router=Router();router.use(requireAuth);router.post('/',checkout);router.post('/:orderId/payments/momo',createMomoPayment);router.get('/',listMyOrders);router.get('/:orderId',getMyOrder);router.get('/:orderId/refunds',getMyOrderRefunds);router.post('/:orderId/cancel',cancelMyOrder);export default router;
