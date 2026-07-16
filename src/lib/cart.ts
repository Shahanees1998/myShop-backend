import type { Prisma } from '@prisma/client';
import { prisma } from './prisma.js';

const cartItemWithProduct = {
  product: { include: { category: true } },
} satisfies Prisma.CartItemInclude;

export async function getCart(userId: string) {
  const items = await prisma.cartItem.findMany({
    where: { userId },
    include: cartItemWithProduct,
    orderBy: { createdAt: 'asc' },
  });

  const populatedItems = items.map((item) => ({
    ...item,
    unitPriceCents: item.product.priceCents,
    lineTotalCents: item.product.priceCents * item.quantity,
  }));
  const subtotalCents = populatedItems.reduce((sum, item) => sum + item.lineTotalCents, 0);
  const shippingCents = 0;
  const taxCents = Math.round(subtotalCents * 0.05);

  return {
    items: populatedItems,
    summary: {
      subtotalCents,
      shippingCents,
      taxCents,
      totalCents: subtotalCents + shippingCents + taxCents,
    },
  };
}
