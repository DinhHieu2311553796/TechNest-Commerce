import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');
const adapter = new PrismaPg({ connectionString: databaseUrl });
const prisma = new PrismaClient({ adapter });

const catalog = [
  { name: 'MacBook Air 13 inch M4', slug: 'macbook-air-13-m4', category: 'laptop', brand: 'apple', description: 'Laptop mỏng nhẹ phục vụ học tập và công việc.', warrantyMonths: 12, sku: 'APL-MBA-M4-16-256', price: '27990000.00', stock: 12, attrs: { RAM: '16GB', SSD: '256GB', Color: 'Silver' }, specs: { CPU: 'Apple M4', Display: '13 inch', RAM: '16GB' } },
  { name: 'iPhone 16 128GB', slug: 'iphone-16-128gb', category: 'dien-thoai', brand: 'apple', description: 'Điện thoại thông minh phục vụ nhu cầu hằng ngày.', warrantyMonths: 12, sku: 'APL-IP16-128-BLK', price: '21990000.00', stock: 8, attrs: { Storage: '128GB', Color: 'Black' }, specs: { Storage: '128GB', Display: '6.1 inch' } },
  { name: 'Tai nghe Sony WH-1000XM5', slug: 'sony-wh-1000xm5', category: 'am-thanh', brand: 'sony', description: 'Tai nghe không dây chống ồn chủ động.', warrantyMonths: 12, sku: 'SNY-WH1000XM5-BLK', price: '6990000.00', stock: 20, attrs: { Color: 'Black', Connection: 'Bluetooth' }, specs: { NoiseCancellation: 'Active', Connection: 'Bluetooth' } },
  { name: 'Bàn phím cơ Keychron K2', slug: 'keychron-k2', category: 'phu-kien', brand: 'keychron', description: 'Bàn phím cơ nhỏ gọn cho góc làm việc.', warrantyMonths: 12, sku: 'KEY-K2-RGB-BRN', price: '2190000.00', stock: 16, attrs: { Layout: '75%', Switch: 'Brown', Backlight: 'RGB' }, specs: { Layout: '75%', Connection: 'Bluetooth / USB-C' } },
  { name: 'iPad Air 11 inch M3', slug: 'ipad-air-11-m3', category: 'may-tinh-bang', brand: 'apple', description: 'Máy tính bảng cho học tập và giải trí.', warrantyMonths: 12, sku: 'APL-IPADAIR-M3-128', price: '16990000.00', stock: 10, attrs: { Storage: '128GB', Connectivity: 'Wi-Fi' }, specs: { Chip: 'Apple M3', Display: '11 inch' } },
  { name: 'Chuột Logitech MX Master 3S', slug: 'logitech-mx-master-3s', category: 'phu-kien', brand: 'logitech', description: 'Chuột không dây tiện dụng cho công việc.', warrantyMonths: 12, sku: 'LOG-MXM3S-GRAPHITE', price: '2290000.00', stock: 25, attrs: { Color: 'Graphite', Connection: 'Bluetooth / USB' }, specs: { Sensor: '8000 DPI', Buttons: '7' } },
  { name: 'Màn hình LG UltraWide 29 inch', slug: 'lg-ultrawide-29', category: 'man-hinh', brand: 'lg', description: 'Màn hình rộng hỗ trợ đa nhiệm.', warrantyMonths: 24, sku: 'LG-UW29-WFHD', price: '5890000.00', stock: 7, attrs: { Size: '29 inch', Resolution: '2560 x 1080' }, specs: { Panel: 'IPS', RefreshRate: '75Hz' } },
  { name: 'Loa Bluetooth JBL Flip 6', slug: 'jbl-flip-6', category: 'am-thanh', brand: 'jbl', description: 'Loa Bluetooth di động.', warrantyMonths: 12, sku: 'JBL-FLIP6-BLK', price: '2490000.00', stock: 18, attrs: { Color: 'Black', Connection: 'Bluetooth' }, specs: { Battery: 'Up to 12 hours', WaterResistance: 'IP67' } },
];

async function seedCatalog() {
  const categories = [
    ['Laptop', 'laptop'], ['Điện thoại', 'dien-thoai'], ['Máy tính bảng', 'may-tinh-bang'],
    ['Âm thanh', 'am-thanh'], ['Phụ kiện', 'phu-kien'], ['Màn hình', 'man-hinh'],
  ] as const;
  for (const [name, slug] of categories) await prisma.category.upsert({ where: { slug }, create: { name, slug }, update: {} });
  const brands = ['Apple', 'Sony', 'Keychron', 'Logitech', 'LG', 'JBL'] as const;
  for (const name of brands) await prisma.brand.upsert({ where: { slug: name.toLowerCase() }, create: { name, slug: name.toLowerCase() }, update: {} });

  for (const item of catalog) {
    const category = await prisma.category.findUniqueOrThrow({ where: { slug: item.category } });
    const brand = await prisma.brand.findUniqueOrThrow({ where: { slug: item.brand } });
    const product = await prisma.product.upsert({
      where: { slug: item.slug },
      create: { name: item.name, slug: item.slug, categoryId: category.id, brandId: brand.id, description: item.description, warrantyMonths: item.warrantyMonths, specifications: item.specs },
      update: {},
    });
    const variant = await prisma.productVariant.upsert({
      where: { sku: item.sku },
      create: { productId: product.id, sku: item.sku, attributes: item.attrs, price: item.price, stockQuantity: item.stock },
      update: {},
    });
    const ledgerKey = `seed-initial-stock:${item.sku}`;
    const hasLedger = await prisma.inventoryTransaction.findUnique({ where: { idempotencyKey: ledgerKey } });
    if (!hasLedger && variant.stockQuantity > 0) {
      await prisma.inventoryTransaction.create({ data: { productVariantId: variant.id, transactionType: 'RESTOCK', quantityChange: variant.stockQuantity, quantityBefore: 0, quantityAfter: variant.stockQuantity, reservedChange: 0, reservedBefore: 0, reservedAfter: 0, idempotencyKey: ledgerKey, note: 'Tồn kho dữ liệu mẫu khởi tạo' } });
    }
  }
}

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPhone = process.env.ADMIN_PHONE?.trim();
  const adminName = process.env.ADMIN_NAME?.trim();
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminEmail && adminPhone && adminName && adminPassword) {
    const existing = await prisma.user.findUnique({ where: { email: adminEmail } });
    if (!existing) {
      const passwordHash = await argon2.hash(adminPassword, { type: argon2.argon2id });
      await prisma.user.create({ data: { fullName: adminName, email: adminEmail, phone: adminPhone, passwordHash, role: 'ADMIN', status: 'ACTIVE' } });
      console.info('Initial Admin account created.');
    } else console.info('Admin account already exists; seed did not overwrite credentials.');
  } else console.info('ADMIN_EMAIL/PHONE/NAME/PASSWORD not all supplied; skipping Admin account creation.');

  const shippingFee = await prisma.systemSetting.findUnique({ where: { settingKey: 'shipping_fee' } });
  if (!shippingFee) await prisma.systemSetting.create({ data: { settingKey: 'shipping_fee', settingValue: 30000, description: 'Phí vận chuyển mặc định, đơn vị VND; Admin có thể thay đổi trong Settings.' } });
  await seedCatalog();
  console.info('Seeded TechNest categories, brands, sample catalog and opening inventory.');
}

main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => { await prisma.$disconnect(); });
