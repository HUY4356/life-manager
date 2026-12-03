import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const STANDARD_CATEGORIES = [
  { name: 'Ăn uống',   type: 'EXPENSE', icon: '🍜', color: '#FF6B6B', sortOrder: 1 },
  { name: 'Di chuyển', type: 'EXPENSE', icon: '🚗', color: '#4ECDC4', sortOrder: 2 },
  { name: 'Nhà ở',     type: 'EXPENSE', icon: '🏠', color: '#45B7D1', sortOrder: 3 },
  { name: 'Hóa đơn',   type: 'EXPENSE', icon: '🧾', color: '#A29BFE', sortOrder: 4 },
  { name: 'Mua sắm',   type: 'EXPENSE', icon: '🛍️', color: '#96CEB4', sortOrder: 5 },
  { name: 'Giải trí',  type: 'EXPENSE', icon: '🎮', color: '#FFEAA7', sortOrder: 6 },
  { name: 'Sức khoẻ',  type: 'EXPENSE', icon: '💊', color: '#DDA0DD', sortOrder: 7 },
  { name: 'Học tập',   type: 'EXPENSE', icon: '📚', color: '#98D8C8', sortOrder: 8 },
  { name: 'Khác',      type: 'EXPENSE', icon: '📦', color: '#B0B0B0', sortOrder: 9 },
  { name: 'Lương',     type: 'INCOME',  icon: '💰', color: '#55EFC4', sortOrder: 10 },
  { name: 'Thưởng',    type: 'INCOME',  icon: '🎁', color: '#FDCB6E', sortOrder: 11 },
  { name: 'Đầu tư',    type: 'INCOME',  icon: '📈', color: '#6C5CE7', sortOrder: 12 },
  { name: 'Khác',      type: 'INCOME',  icon: '📥', color: '#B0B0B0', sortOrder: 13 },
];

const ICONS = [
  { code: 'food',       name: '🍜', category: 'EXPENSE' },
  { code: 'transport',  name: '🚗', category: 'EXPENSE' },
  { code: 'home',       name: '🏠', category: 'EXPENSE' },
  { code: 'shopping',   name: '🛍️', category: 'EXPENSE' },
  { code: 'health',     name: '💊', category: 'EXPENSE' },
  { code: 'education',  name: '📚', category: 'EXPENSE' },
  { code: 'salary',     name: '💰', category: 'INCOME' },
  { code: 'gift',       name: '🎁', category: 'INCOME' },
  { code: 'wallet',     name: '💵', category: 'WALLET' },
  { code: 'bank',       name: '🏦', category: 'WALLET' },
  { code: 'piggy',      name: '🐷', category: 'SAVINGS' },
  { code: 'calendar',   name: '📅', category: 'EVENT' },
];

const CURRENCIES = [
  { code: 'VND', name: 'Việt Nam Đồng', symbol: '₫', exchangeRate: 1,     isDefault: true },
  { code: 'USD', name: 'US Dollar',     symbol: '$', exchangeRate: 25400, isDefault: false },
  { code: 'EUR', name: 'Euro',          symbol: '€', exchangeRate: 27500, isDefault: false },
  { code: 'JPY', name: 'Japanese Yen',  symbol: '¥', exchangeRate: 168,   isDefault: false },
];

async function main() {
  for (const cat of STANDARD_CATEGORIES) {
    await prisma.standardCategory.upsert({
      where: { name_type: { name: cat.name, type: cat.type } },
      update: cat,
      create: cat,
    });
  }

  for (const icon of ICONS) {
    await prisma.iconLibrary.upsert({
      where: { code: icon.code },
      update: icon,
      create: icon,
    });
  }

  for (const cur of CURRENCIES) {
    await prisma.currency.upsert({
      where: { code: cur.code },
      update: cur,
      create: cur,
    });
  }

  // Tạo tài khoản Admin mặc định nếu chưa có
  const adminEmail = process.env.ADMIN_EMAIL ?? 'admin@lifemanager.local';
  const adminPass  = process.env.ADMIN_PASSWORD ?? 'Admin@123456';
  const existingAdmin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPass, 12);
    await prisma.user.create({
      data: {
        email: adminEmail,
        username: 'admin',
        passwordHash,
        name: 'Quản trị viên',
        role: 'ADMIN',
      },
    });
  }

  console.log('✅ Seed dữ liệu chuẩn & Admin hoàn tất');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
