import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/async-handler.js';
import { HttpError } from '../utils/http-error.js';

const querySchema = z.object({
  q: z.string().trim().optional(), category: z.string().optional(), brand: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1), limit: z.coerce.number().int().min(1).max(100).default(12), pageSize: z.coerce.number().int().min(1).max(100).optional(),
  categoryId: z.uuid().optional(), brandId: z.uuid().optional(),
  sort: z.enum(['newest', 'price_asc', 'price_desc', 'name_asc']).default('newest'),
  minPrice: z.coerce.number().min(0).optional(), maxPrice: z.coerce.number().min(0).optional(),
});
export const listCategories = asyncHandler(async (_req: Request, res: Response) => {
  const data = await prisma.category.findMany({ where: { status: 'ACTIVE' }, orderBy: { name: 'asc' }, select: { id: true, name: true, slug: true, description: true, parentId: true } });
  res.json({ success: true, data });
});
export const listBrands = asyncHandler(async (_req: Request, res: Response) => {
  const data = await prisma.brand.findMany({ where: { status: 'ACTIVE' }, orderBy: { name: 'asc' }, select: { id: true, name: true, slug: true, logoUrl: true } });
  res.json({ success: true, data });
});
export const listProducts = asyncHandler(async (req: Request, res: Response) => {
  const query = querySchema.parse(req.query);
  const where: any = {
    status: 'ACTIVE',
    ...(query.q ? { OR: [{ name: { contains: query.q, mode: 'insensitive' } }, { brand: { name: { contains: query.q, mode: 'insensitive' } } }] } : {}),
    ...(query.categoryId ? { categoryId: query.categoryId } : query.category ? { category: { slug: query.category } } : {}),
    ...(query.brandId ? { brandId: query.brandId } : query.brand ? { brand: { slug: query.brand } } : {}),
    ...(query.minPrice !== undefined || query.maxPrice !== undefined ? { variants: { some: { status: 'ACTIVE', price: { ...(query.minPrice !== undefined ? { gte: query.minPrice } : {}), ...(query.maxPrice !== undefined ? { lte: query.maxPrice } : {}) } } } } : {}),
  };
  const [all, total] = await Promise.all([
    prisma.product.findMany({ where, include: { brand: { select: { id: true, name: true, slug: true } }, category: { select: { id: true, name: true, slug: true } }, images: { orderBy: { sortOrder: 'asc' } }, variants: { where: { status: 'ACTIVE' }, select: { id: true, sku: true, attributes: true, price: true, stockQuantity: true, reservedQuantity: true } } }, orderBy: query.sort === 'name_asc' ? { name: 'asc' } : { createdAt: 'desc' } }),
    prisma.product.count({ where }),
  ]);
  const normalized = all.map(product => {
    const variants = product.variants.map(variant => ({ ...variant, availableQuantity: variant.stockQuantity - variant.reservedQuantity }));
    const prices = variants.map(variant => Number(variant.price));
    return { ...product, fromPrice: prices.length ? Math.min(...prices) : null, variants };
  });
  if (query.sort === 'price_asc') normalized.sort((a, b) => (a.fromPrice ?? Number.MAX_SAFE_INTEGER) - (b.fromPrice ?? Number.MAX_SAFE_INTEGER));
  if (query.sort === 'price_desc') normalized.sort((a, b) => (b.fromPrice ?? -1) - (a.fromPrice ?? -1));
  const pageSize = query.pageSize ?? query.limit;
  const data = normalized.slice((query.page - 1) * pageSize, query.page * pageSize);
  res.json({ success: true, data, pagination: { page: query.page, pageSize, total, totalPages: Math.ceil(total / pageSize) } });
});
export const getProduct = asyncHandler(async (req: Request, res: Response) => {
  const identifier = z.string().parse(req.params.id);
  const isUuid = z.uuid().safeParse(identifier).success;
  const product = await prisma.product.findFirst({ where: isUuid ? { OR: [{ id: identifier }, { slug: identifier }], status: 'ACTIVE' } : { slug: identifier, status: 'ACTIVE' }, include: { brand: true, category: true, images: { orderBy: { sortOrder: 'asc' } }, variants: { where: { status: 'ACTIVE' }, select: { id: true, sku: true, attributes: true, price: true, stockQuantity: true, reservedQuantity: true } } } });
  if (!product) throw new HttpError(404, 'Không tìm thấy sản phẩm');
  res.json({ success: true, data: { ...product, fromPrice: product.variants.length ? Math.min(...product.variants.map(v => Number(v.price))) : null, variants: product.variants.map(v => ({ ...v, availableQuantity: v.stockQuantity - v.reservedQuantity })) } });
});
