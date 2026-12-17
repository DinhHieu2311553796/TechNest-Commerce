import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../config/database.js';
import { HttpError } from '../utils/http-error.js';
type AccessPayload={sub:string;role:'CUSTOMER'|'ADMIN';type:'access'};
export const requireAuth: RequestHandler = async (req, _res, next) => {
  const header = req.header('authorization');
  if (!header?.startsWith('Bearer ')) {
    next(new HttpError(401, 'Vui lòng đăng nhập', 'UNAUTHENTICATED'));
    return;
  }
  let payload: AccessPayload;
  try {
    payload = jwt.verify(header.slice(7), env.JWT_ACCESS_SECRET) as AccessPayload;
    if (payload.type !== 'access' || !payload.sub) throw new Error('Invalid token type');
  } catch {
    next(new HttpError(401, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn', 'INVALID_TOKEN'));
    return;
  }
  try {
    // Check current account state on each protected request. A locked account
    // must lose access immediately rather than waiting for the 15-minute JWT.
    const user = await prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, role: true, status: true } });
    if (!user) { next(new HttpError(401, 'Tài khoản không còn tồn tại', 'ACCOUNT_NOT_FOUND')); return; }
    if (user.status !== 'ACTIVE') { next(new HttpError(403, 'Tài khoản đã bị khóa', 'ACCOUNT_LOCKED')); return; }
    req.auth = { userId: user.id, role: user.role };
    next();
  } catch (error) {
    next(error);
  }
};
export const requireAdmin:RequestHandler=(req,_res,next)=>{if(req.auth?.role!=='ADMIN'){next(new HttpError(403,'Bạn không có quyền thực hiện thao tác này','FORBIDDEN'));return;}next();};
