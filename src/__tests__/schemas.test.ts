import { describe, expect, it } from 'vitest';
import { addCartItemSchema } from '../schemas/cart.js';
import { productQuerySchema } from '../schemas/products.js';

describe('request schemas', () => {
  it('coerces product pagination and cent filters', () => {
    expect(
      productQuerySchema.parse({ page: '2', limit: '20', minPrice: '1000' }),
    ).toMatchObject({ page: 2, limit: 20, minPrice: 1000 });
  });

  it('rejects inverted price ranges', () => {
    expect(() =>
      productQuerySchema.parse({ minPrice: '5000', maxPrice: '1000' }),
    ).toThrow();
  });

  it('requires valid cart quantities and Mongo ids', () => {
    expect(
      addCartItemSchema.safeParse({
        productId: '507f1f77bcf86cd799439011',
        selectedColor: 'Black',
        quantity: 2,
      }).success,
    ).toBe(true);
    expect(
      addCartItemSchema.safeParse({
        productId: 'bad',
        selectedColor: 'Black',
        quantity: 0,
      }).success,
    ).toBe(false);
  });
});
