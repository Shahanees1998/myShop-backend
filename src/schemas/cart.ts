import { z } from 'zod';
import { objectIdString } from './common.js';

export const addCartItemSchema = z.object({
  productId: objectIdString,
  selectedColor: z.string().trim().min(1).max(50),
  quantity: z.number().int().min(1).max(99),
});

export const updateCartItemSchema = z.object({
  quantity: z.number().int().min(1).max(99),
});

export const cartItemParamsSchema = z.object({
  itemId: objectIdString,
});
