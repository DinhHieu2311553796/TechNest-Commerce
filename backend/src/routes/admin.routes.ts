import { Router } from 'express';
import { adminDashboard, adminOrders, confirmOrder, restockVariant, updateShippingFee } from '../controllers/admin.controller.js';
import {
  adminAddProductImage, adminCancelOrder, adminCloudinarySignature, adminConfirmCod, adminCreateBrand, adminCreateCategory,
  adminCreateProduct, adminCreatePromotion, adminCreateShipment, adminCreateVariant, adminCustomerDetail,
  adminCustomerStatus, adminDeleteProductImage, adminInventory, adminInventoryAdjustment, adminInventoryTransactions, adminListBrands,
  adminListCategories, adminListCustomers, adminListPayments, adminListProducts, adminProductDetail, adminListPromotions,
  adminListRefunds, adminListShipments, adminListVariants, adminOrderDetail, adminProductStatus,
  adminRevenueReport, adminResolveMockRefund, adminRetryRefund, adminUpdateBrand, adminUpdateCategory, adminUpdateProduct,
  adminUpdatePromotion, adminUpdateShipment, adminUpdateVariant, getShippingFee,
} from '../controllers/commerce.controller.js';
import { requireAdmin, requireAuth } from '../middlewares/auth.js';

const router = Router();
router.use(requireAuth, requireAdmin);
router.get('/dashboard', adminDashboard);

// Catalog and media management
router.get('/products', adminListProducts);
router.get('/products/:productId', adminProductDetail);
router.post('/products', adminCreateProduct);
router.patch('/products/:productId', adminUpdateProduct);
router.patch('/products/:productId/status', adminProductStatus);
router.post('/products/:productId/images', adminAddProductImage);
router.delete('/products/:productId/images/:imageId', adminDeleteProductImage);
router.post('/uploads/cloudinary/signature', adminCloudinarySignature);
router.get('/categories', adminListCategories);
router.post('/categories', adminCreateCategory);
router.patch('/categories/:categoryId', adminUpdateCategory);
router.get('/brands', adminListBrands);
router.post('/brands', adminCreateBrand);
router.patch('/brands/:brandId', adminUpdateBrand);
router.get('/products/:productId/variants', adminListVariants);
router.post('/products/:productId/variants', adminCreateVariant);
router.patch('/variants/:variantId', adminUpdateVariant);

// Inventory and customers
router.get('/inventory', adminInventory);
router.get('/inventory/transactions', adminInventoryTransactions);
router.post('/inventory/adjustments', adminInventoryAdjustment);
router.post('/inventory/:variantId/restock', restockVariant);
router.get('/customers', adminListCustomers);
router.get('/customers/:userId', adminCustomerDetail);
router.patch('/customers/:userId/status', adminCustomerStatus);

// Orders, payments, shipment and refunds
router.get('/orders', adminOrders);
router.get('/orders/:orderId', adminOrderDetail);
router.post('/orders/:orderId/confirm', confirmOrder);
router.post('/orders/:orderId/cancel', adminCancelOrder);
router.post('/orders/:orderId/cod-payment/confirm', adminConfirmCod);
router.get('/orders/:orderId/shipments', adminListShipments);
router.post('/orders/:orderId/shipments', adminCreateShipment);
router.patch('/shipments/:shipmentId/status', adminUpdateShipment);
router.get('/payments', adminListPayments);
router.get('/refunds', adminListRefunds);
router.post('/refunds/:refundId/retry', adminRetryRefund);
router.post('/refunds/:refundId/mock-resolve', adminResolveMockRefund);

// Promotion, reporting and settings
router.get('/promotions', adminListPromotions);
router.post('/promotions', adminCreatePromotion);
router.patch('/promotions/:promotionId', adminUpdatePromotion);
router.get('/reports/revenue', adminRevenueReport);
router.get('/settings/shipping-fee', getShippingFee);
router.put('/settings/shipping-fee', updateShippingFee);
router.patch('/settings/shipping-fee', updateShippingFee);
export default router;
