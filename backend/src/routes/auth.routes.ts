import {Router} from 'express';
import rateLimit from 'express-rate-limit';
import {adminLogin,login,logout,me,refresh,register} from '../controllers/auth.controller.js';
import {requireAuth} from '../middlewares/auth.js';
const router=Router();const authLimiter=rateLimit({windowMs:15*60*1000,limit:20,standardHeaders:'draft-8',legacyHeaders:false,message:{success:false,message:'Bạn thao tác quá nhanh. Vui lòng thử lại sau.'}});
router.post('/register',authLimiter,register);router.post('/login',authLimiter,login);router.post('/admin/login',authLimiter,adminLogin);router.post('/refresh',authLimiter,refresh);router.post('/logout',logout);router.get('/me',requireAuth,me);export default router;
