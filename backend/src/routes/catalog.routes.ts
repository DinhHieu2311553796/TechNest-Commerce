import {Router} from 'express';
import {getProduct,listBrands,listCategories,listProducts} from '../controllers/catalog.controller.js';
const router=Router();router.get('/categories',listCategories);router.get('/brands',listBrands);router.get('/products',listProducts);router.get('/products/:id',getProduct);export default router;
