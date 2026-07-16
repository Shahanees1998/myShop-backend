import { Router } from 'express';
import { getCart } from '../lib/cart.js';
import { HttpError } from '../lib/http-error.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  addCartItemSchema,
  cartItemParamsSchema,
  updateCartItemSchema,
} from '../schemas/cart.js';

export const cartRouter = Router();
cartRouter.use(requireAuth);

cartRouter.get('/', async (req, res) => {
  res.json(await getCart(req.user!.id));
});

cartRouter.post('/', validate(addCartItemSchema), async (req, res) => {
  const { productId, selectedColor, quantity } = addCartItemSchema.parse(req.body);
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) throw new HttpError(404, 'Product not found');
  if (!product.colors.includes(selectedColor)) {
    throw new HttpError(400, 'Selected color is not available for this product');
  }

  const existing = await prisma.cartItem.findUnique({
    where: {
      userId_productId_selectedColor: {
        userId: req.user!.id,
        productId,
        selectedColor,
      },
    },
  });
  const nextQuantity = (existing?.quantity ?? 0) + quantity;
  if (nextQuantity > product.stock) {
    throw new HttpError(400, `Only ${product.stock} units are available`);
  }

  if (existing) {
    await prisma.cartItem.update({
      where: { id: existing.id },
      data: { quantity: nextQuantity },
    });
  } else {
    await prisma.cartItem.create({
      data: { userId: req.user!.id, productId, selectedColor, quantity },
    });
  }
  res.status(existing ? 200 : 201).json(await getCart(req.user!.id));
});

cartRouter.post('/checkout', async (req, res) => {
  const order = await prisma.$transaction(async (transaction) => {
    const items = await transaction.cartItem.findMany({
      where: { userId: req.user!.id },
      include: { product: true },
    });
    if (items.length === 0) throw new HttpError(400, 'Your cart is empty');

    const quantityByProduct = new Map<string, number>();
    for (const item of items) {
      quantityByProduct.set(
        item.productId,
        (quantityByProduct.get(item.productId) ?? 0) + item.quantity,
      );
    }

    for (const [productId, quantity] of quantityByProduct) {
      const result = await transaction.product.updateMany({
        where: {
          id: productId,
          stock: { gte: quantity },
        },
        data: { stock: { decrement: quantity } },
      });
      if (result.count !== 1) {
        throw new HttpError(409, 'Some products no longer have enough stock');
      }
    }

    const subtotalCents = items.reduce(
      (total, item) => total + item.product.priceCents * item.quantity,
      0,
    );
    const shippingCents = 0;
    const taxCents = Math.round(subtotalCents * 0.05);
    const createdOrder = await transaction.order.create({
      data: {
        userId: req.user!.id,
        subtotalCents,
        shippingCents,
        taxCents,
        totalCents: subtotalCents + shippingCents + taxCents,
        items: {
          create: items.map((item) => ({
            productId: item.productId,
            productName: item.product.name,
            productImage: item.product.images[0] ?? '',
            selectedColor: item.selectedColor,
            quantity: item.quantity,
            unitPriceCents: item.product.priceCents,
            lineTotalCents: item.product.priceCents * item.quantity,
          })),
        },
      },
      include: { items: true },
    });

    await transaction.cartItem.deleteMany({
      where: { userId: req.user!.id },
    });

    return createdOrder;
  });

  res.status(201).json({
    message: 'Checkout completed',
    order,
    cart: await getCart(req.user!.id),
  });
});

cartRouter.put(
  '/:itemId',
  validate(cartItemParamsSchema, 'params'),
  validate(updateCartItemSchema),
  async (req, res) => {
    const { itemId } = cartItemParamsSchema.parse(req.params);
    const { quantity } = updateCartItemSchema.parse(req.body);
    const item = await prisma.cartItem.findFirst({
      where: { id: itemId, userId: req.user!.id },
      include: { product: true },
    });
    if (!item) throw new HttpError(404, 'Cart item not found');

    if (quantity > item.product.stock) {
      throw new HttpError(400, `Only ${item.product.stock} units are available`);
    }

    await prisma.cartItem.update({
      where: { id: item.id },
      data: { quantity },
    });
    res.json(await getCart(req.user!.id));
  },
);

cartRouter.delete(
  '/:itemId',
  validate(cartItemParamsSchema, 'params'),
  async (req, res) => {
    const { itemId } = cartItemParamsSchema.parse(req.params);
    const result = await prisma.cartItem.deleteMany({
      where: { id: itemId, userId: req.user!.id },
    });
    if (result.count === 0) throw new HttpError(404, 'Cart item not found');
    res.json(await getCart(req.user!.id));
  },
);
