import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { HttpError } from '../utils/http-error.js';
export const errorHandler:ErrorRequestHandler=(error,req,res,_next)=>{if(error instanceof ZodError){res.status(400).json({success:false,message:'Dữ liệu không hợp lệ',errors:error.flatten()});return;}if(error instanceof HttpError){res.status(error.statusCode).json({success:false,message:error.message,code:error.code});return;}console.error({message:error instanceof Error?error.message:'Unknown error',path:req.path});res.status(500).json({success:false,message:'Đã xảy ra lỗi máy chủ'});};
