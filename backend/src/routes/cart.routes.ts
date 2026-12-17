import {Router} from 'express';
import {addCartItem,getCart,removeCartItem,updateCartItem} from '../controllers/cart.controller.js';
import {previewCartPromotion,removeCartPromotion} from '../controllers/commerce.controller.js';
import {requireAuth} from '../middlewares/auth.js';
const router=Router();router.use(requireAuth);router.get('/',getCart);router.post('/promotion',previewCartPromotion);router.delete('/promotion',removeCartPromotion);router.post('/items',addCartItem);router.patch('/items/:itemId',updateCartItem);router.delete('/items/:itemId',removeCartItem);export default router;
