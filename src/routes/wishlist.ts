import { Router } from 'express';
import { HttpError } from '../lib/http-error.js';
import { prisma } from '../lib/prisma.js';
import { getWishlist } from '../lib/wishlist.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { wishlistProductParamsSchema } from '../schemas/wishlist.js';

export const wishlistRouter = Router();
wishlistRouter.use(requireAuth);

wishlistRouter.get('/', async (req, res) => {
  res.json(await getWishlist(req.user!.id));
});

wishlistRouter.post(
  '/:productId',
  validate(wishlistProductParamsSchema, 'params'),
  async (req, res) => {
    const { productId } = wishlistProductParamsSchema.parse(req.params);
    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) throw new HttpError(404, 'Product not found');

    await prisma.wishlistItem.upsert({
      where: {
        userId_productId: {
          userId: req.user!.id,
          productId,
        },
      },
      update: {},
      create: {
        userId: req.user!.id,
        productId,
      },
    });

    res.status(201).json(await getWishlist(req.user!.id));
  },
);

wishlistRouter.delete(
  '/:productId',
  validate(wishlistProductParamsSchema, 'params'),
  async (req, res) => {
    const { productId } = wishlistProductParamsSchema.parse(req.params);
    await prisma.wishlistItem.deleteMany({
      where: {
        userId: req.user!.id,
        productId,
      },
    });

    res.json(await getWishlist(req.user!.id));
  },
);
