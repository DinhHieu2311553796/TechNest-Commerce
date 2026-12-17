import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { UserRole } from '../generated/prisma/client.js';
import { env } from '../config/env.js';
export const hashToken=(token:string)=>crypto.createHash('sha256').update(token).digest('hex');
export const createAccessToken=(user:{id:string;role:UserRole})=>jwt.sign({sub:user.id,role:user.role,type:'access'},env.JWT_ACCESS_SECRET,{expiresIn:env.JWT_ACCESS_TTL as jwt.SignOptions['expiresIn']});
export const createRefreshToken=(user:{id:string})=>jwt.sign({sub:user.id,type:'refresh',nonce:crypto.randomUUID()},env.JWT_REFRESH_SECRET,{expiresIn:`${env.JWT_REFRESH_TTL_DAYS}d`});
export const verifyRefreshToken=(token:string)=>jwt.verify(token,env.JWT_REFRESH_SECRET) as {sub:string;type:'refresh'};
