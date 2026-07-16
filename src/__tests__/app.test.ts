import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { app } from '../app.js';

describe('application shell', () => {
  it('reports health without a database connection', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('returns a centralized 404 response', async () => {
    const response = await request(app).get('/api/not-a-route');
    expect(response.status).toBe(404);
    expect(response.body.error.message).toContain('not found');
  });

  it('rejects unauthenticated cart access before querying the database', async () => {
    const response = await request(app).get('/api/cart');
    expect(response.status).toBe(401);
    expect(response.body).toEqual({
      error: { message: 'Authentication required' },
    });
  });

  it('validates signup input before querying the database', async () => {
    const response = await request(app).post('/api/auth/signup').send({
      name: 'A',
      email: 'not-an-email',
      password: 'short',
    });
    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe('Validation failed');
  });

  it('handles malformed JSON through the central error handler', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: { message: 'Invalid JSON body' } });
  });
});
