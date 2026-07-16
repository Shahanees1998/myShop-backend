import type { Prisma } from '@prisma/client';
import { Router } from 'express';
import { HttpError } from '../lib/http-error.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  objectIdSchema,
  productQuerySchema,
  productRatingSchema,
} from '../schemas/products.js';

export const productsRouter = Router();

productsRouter.get('/', validate(productQuerySchema, 'query'), async (req, res) => {
  const { page, limit, category, search, minPrice, maxPrice } =
    productQuerySchema.parse(req.query);

  const where: Prisma.ProductWhereInput = {
    ...(category
      ? {
          category: {
            is: {
              OR: [
                { slug: { equals: category.toLowerCase() } },
                { name: { equals: category, mode: 'insensitive' } },
              ],
            },
          },
        }
      : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { description: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
    ...(minPrice !== undefined || maxPrice !== undefined
      ? {
          priceCents: {
            ...(minPrice !== undefined ? { gte: minPrice } : {}),
            ...(maxPrice !== undefined ? { lte: maxPrice } : {}),
          },
        }
      : {}),
  };

  const [products, total] = await prisma.$transaction([
    prisma.product.findMany({
      where,
      include: { category: true },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.product.count({ where }),
  ]);
  const totalPages = Math.ceil(total / limit);

  res.json({
    products,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  });
});

// Keep this static route before /:id.
productsRouter.get('/categories', async (_req, res) => {
  const categories = await prisma.category.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { products: true } } },
  });
  res.json({ categories });
});

productsRouter.get('/:id', validate(objectIdSchema, 'params'), async (req, res) => {
  const { id } = objectIdSchema.parse(req.params);
  const product = await prisma.product.findUnique({
    where: { id },
    include: { category: true },
  });
  if (!product) throw new HttpError(404, 'Product not found');
  res.json({ product });
});

productsRouter.get(
  '/:id/rating',
  requireAuth,
  validate(objectIdSchema, 'params'),
  async (req, res) => {
    const { id } = objectIdSchema.parse(req.params);
    const review = await prisma.review.findUnique({
      where: {
        userId_productId: {
          userId: req.user!.id,
          productId: id,
        },
      },
      select: { rating: true },
    });

    res.json({ rating: review?.rating ?? null });
  },
);

productsRouter.post(
  '/:id/rating',
  requireAuth,
  validate(objectIdSchema, 'params'),
  validate(productRatingSchema),
  async (req, res) => {
    const { id } = objectIdSchema.parse(req.params);
    const { rating } = productRatingSchema.parse(req.body);

    const product = await prisma.product.findUnique({ where: { id } });
    if (!product) throw new HttpError(404, 'Product not found');

    const existingReview = await prisma.review.findUnique({
      where: {
        userId_productId: {
          userId: req.user!.id,
          productId: id,
        },
      },
    });
    const nextReviewCount = existingReview
      ? product.reviewCount
      : product.reviewCount + 1;
    const nextRating =
      nextReviewCount === 0
        ? rating
        : (product.rating * product.reviewCount -
            (existingReview?.rating ?? 0) +
            rating) /
          nextReviewCount;

    const [, updatedProduct] = await prisma.$transaction([
      prisma.review.upsert({
        where: {
          userId_productId: {
            userId: req.user!.id,
            productId: id,
          },
        },
        update: { rating },
        create: {
          userId: req.user!.id,
          productId: id,
          rating,
        },
      }),
      prisma.product.update({
        where: { id },
        data: {
          rating: Number(nextRating.toFixed(1)),
          reviewCount: nextReviewCount,
        },
        include: { category: true },
      }),
    ]);

    res.status(existingReview ? 200 : 201).json({
      message: 'Rating submitted',
      product: updatedProduct,
      userRating: rating,
    });
  },
);
