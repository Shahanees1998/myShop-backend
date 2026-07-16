import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const prismaMock = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  product: {
    findMany: vi.fn(),
    count: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  category: {
    findMany: vi.fn(),
  },
  cartItem: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
    update: vi.fn(),
    deleteMany: vi.fn(),
  },
  order: {
    create: vi.fn(),
    findMany: vi.fn(),
  },
  review: {
    findUnique: vi.fn(),
    upsert: vi.fn(),
  },
  wishlistItem: {
    findMany: vi.fn(),
    upsert: vi.fn(),
    deleteMany: vi.fn(),
  },
  $runCommandRaw: vi.fn(),
  $transaction: vi.fn(),
}));

vi.mock('../lib/prisma.js', () => ({ prisma: prismaMock }));

import { app } from '../app.js';
import { signAccessToken } from '../lib/jwt.js';

describe('API route behavior', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation(
      (input: Promise<unknown>[] | ((client: typeof prismaMock) => Promise<unknown>)) =>
        typeof input === 'function' ? input(prismaMock) : Promise.all(input),
    );
  });

  it('returns a conflict for a duplicate signup without exposing a password', async () => {
    prismaMock.user.findUnique.mockResolvedValue({
      id: '507f1f77bcf86cd799439011',
      email: 'existing@example.com',
    });

    const response = await request(app).post('/api/auth/signup').send({
      name: 'Existing User',
      email: 'existing@example.com',
      password: 'StrongPassword123!',
    });

    expect(response.status).toBe(409);
    expect(response.body.error.message).toMatch(/already exists/i);
    expect(JSON.stringify(response.body)).not.toContain('passwordHash');
  });

  it('returns the same safe response for an unknown login', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);

    const response = await request(app).post('/api/auth/login').send({
      email: 'unknown@example.com',
      password: 'StrongPassword123!',
    });

    expect(response.status).toBe(401);
    expect(response.body.error.message).toBe('Invalid email or password');
  });

  it('does not reveal whether a forgot-password email exists', async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);

    const response = await request(app)
      .post('/api/auth/forgot-password')
      .send({ email: 'unknown@example.com' });

    expect(response.status).toBe(200);
    expect(response.body.message).toMatch(/if an account exists/i);
    expect(response.body.debugOtp).toBeUndefined();
  });

  it('passes category, search, and price filters to Prisma', async () => {
    prismaMock.product.findMany.mockResolvedValue([]);
    prismaMock.product.count.mockResolvedValue(0);

    const response = await request(app).get(
      '/api/products?category=Electronics&search=headphones&minPrice=1000&maxPrice=20000',
    );

    expect(response.status).toBe(200);
    expect(prismaMock.product.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          category: expect.any(Object),
          OR: expect.any(Array),
          priceCents: { gte: 1000, lte: 20000 },
        }),
      }),
    );
  });

  it('scopes a cart item lookup to the user in the verified token', async () => {
    const userId = '507f1f77bcf86cd799439011';
    const itemId = '507f191e810c19729de860ea';
    prismaMock.cartItem.findFirst.mockResolvedValue(null);
    const token = signAccessToken({ sub: userId, email: 'owner@example.com' });

    const response = await request(app)
      .put(`/api/cart/${itemId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 2 });

    expect(response.status).toBe(404);
    expect(prismaMock.cartItem.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: itemId, userId } }),
    );
  });

  it('creates an order, decrements stock, and clears the user cart on checkout', async () => {
    const userId = '507f1f77bcf86cd799439011';
    const token = signAccessToken({ sub: userId, email: 'owner@example.com' });
    prismaMock.cartItem.findMany
      .mockResolvedValueOnce([
        {
          id: '507f1f77bcf86cd799439013',
          userId,
          productId: '507f1f77bcf86cd799439012',
          selectedColor: '#111827',
          quantity: 2,
          product: {
            id: '507f1f77bcf86cd799439012',
            name: 'Headphones',
            images: ['https://example.com/headphones.png'],
            priceCents: 10000,
            stock: 5,
          },
        },
      ])
      .mockResolvedValueOnce([]);
    prismaMock.product.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.order.create.mockResolvedValue({
      id: '507f1f77bcf86cd799439014',
      userId,
      status: 'PLACED',
      subtotalCents: 20000,
      shippingCents: 0,
      taxCents: 1000,
      totalCents: 21000,
      items: [],
    });
    prismaMock.cartItem.deleteMany.mockResolvedValue({ count: 2 });

    const response = await request(app)
      .post('/api/cart/checkout')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(201);
    expect(prismaMock.product.updateMany).toHaveBeenCalledWith({
      where: {
        id: '507f1f77bcf86cd799439012',
        stock: { gte: 2 },
      },
      data: { stock: { decrement: 2 } },
    });
    expect(prismaMock.order.create).toHaveBeenCalled();
    expect(prismaMock.cartItem.deleteMany).toHaveBeenCalledWith({
      where: { userId },
    });
    expect(response.body.cart.items).toEqual([]);
    expect(response.body.cart.summary.totalCents).toBe(0);
  });

  it('rejects checkout when the cart is empty', async () => {
    const userId = '507f1f77bcf86cd799439011';
    const token = signAccessToken({ sub: userId, email: 'owner@example.com' });
    prismaMock.cartItem.findMany.mockResolvedValue([]);

    const response = await request(app)
      .post('/api/cart/checkout')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.error.message).toMatch(/cart is empty/i);
    expect(prismaMock.order.create).not.toHaveBeenCalled();
  });

  it('does not create an order when checkout stock is insufficient', async () => {
    const userId = '507f1f77bcf86cd799439011';
    const token = signAccessToken({ sub: userId, email: 'owner@example.com' });
    prismaMock.cartItem.findMany.mockResolvedValue([
      {
        productId: '507f1f77bcf86cd799439012',
        selectedColor: '#111827',
        quantity: 3,
        product: {
          id: '507f1f77bcf86cd799439012',
          name: 'Headphones',
          images: [],
          priceCents: 10000,
          stock: 1,
        },
      },
    ]);
    prismaMock.product.updateMany.mockResolvedValue({ count: 0 });

    const response = await request(app)
      .post('/api/cart/checkout')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(409);
    expect(response.body.error.message).toMatch(/enough stock/i);
    expect(prismaMock.order.create).not.toHaveBeenCalled();
    expect(prismaMock.cartItem.deleteMany).not.toHaveBeenCalled();
  });

  it('adds a product to only the authenticated user wishlist', async () => {
    const userId = '507f1f77bcf86cd799439011';
    const productId = '507f1f77bcf86cd799439012';
    const token = signAccessToken({ sub: userId, email: 'owner@example.com' });
    prismaMock.product.findUnique.mockResolvedValue({ id: productId });
    prismaMock.wishlistItem.upsert.mockResolvedValue({ userId, productId });
    prismaMock.wishlistItem.findMany.mockResolvedValue([
      { product: { id: productId, category: { name: 'Electronics' } } },
    ]);

    const response = await request(app)
      .post(`/api/wishlist/${productId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(201);
    expect(prismaMock.wishlistItem.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: { userId, productId },
      }),
    );
    expect(response.body.count).toBe(1);
  });

  it('updates the product rating average and review count', async () => {
    const userId = '507f1f77bcf86cd799439011';
    const token = signAccessToken({ sub: userId, email: 'owner@example.com' });
    prismaMock.product.findUnique.mockResolvedValue({
      id: '507f1f77bcf86cd799439012',
      rating: 4.8,
      reviewCount: 10,
    });
    prismaMock.product.update.mockResolvedValue({
      id: '507f1f77bcf86cd799439012',
      rating: 4.7,
      reviewCount: 11,
      category: { name: 'Electronics' },
    });
    prismaMock.review.findUnique.mockResolvedValue(null);
    prismaMock.review.upsert.mockResolvedValue({
      id: '507f1f77bcf86cd799439015',
      userId,
      productId: '507f1f77bcf86cd799439012',
      rating: 4,
    });

    const response = await request(app)
      .post('/api/products/507f1f77bcf86cd799439012/rating')
      .set('Authorization', `Bearer ${token}`)
      .send({ rating: 4 });

    expect(response.status).toBe(201);
    expect(prismaMock.product.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: '507f1f77bcf86cd799439012' },
        data: { rating: 4.7, reviewCount: 11 },
      }),
    );
  });
});
