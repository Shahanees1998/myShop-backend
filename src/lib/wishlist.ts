import { prisma } from './prisma.js';

export async function getWishlist(userId: string) {
  const items = await prisma.wishlistItem.findMany({
    where: { userId },
    include: {
      product: { include: { category: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  return {
    products: items.map((item) => item.product),
    count: items.length,
  };
}
