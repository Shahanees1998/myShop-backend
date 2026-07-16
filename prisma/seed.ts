import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import argon2 from 'argon2';

const prisma = new PrismaClient();

type SeedProduct = [
  name: string,
  slug: string,
  priceCents: number,
  colors: string[],
  description: string,
  rating: number,
  reviewCount: number,
  photoId: string,
];

const catalog: { category: string; products: SeedProduct[] }[] = [
  {
    category: 'Electronics',
    products: [
      [
        'SoundWave Elite Headphones',
        'soundwave-elite-headphones',
        19999,
        ['#111827', '#D1D5DB', '#4A55E7'],
        'Premium wireless noise-cancelling headphones with immersive sound.',
        4.9,
        128,
        'photo-1505740420928-5e560c06d30e',
      ],
      [
        'Aura Smart Watch Series 5',
        'aura-smart-watch-series-5',
        34900,
        ['#171717', '#B76E79'],
        'Fitness, sleep and notification tracking in a slim water-resistant design.',
        4.8,
        256,
        'photo-1523275335684-37898b6baf30',
      ],
      [
        'Pocket Bluetooth Speaker',
        'pocket-bluetooth-speaker',
        5900,
        ['#2563EB', '#171717', '#DC2626'],
        'Compact waterproof speaker with clear sound and all-day playback.',
        4.6,
        92,
        'photo-1608043152269-423dbba4e7e1',
      ],
    ],
  },
  {
    category: 'Clothing',
    products: [
      [
        'Dusk Cotton Oversized Tee',
        'dusk-cotton-oversized-tee',
        4500,
        ['#171717', '#F8FAFC'],
        'Soft heavyweight cotton tee with a relaxed oversized fit.',
        4.7,
        84,
        'photo-1556821840-3a63f95609a7',
      ],
      [
        'Classic Denim Jacket',
        'classic-denim-jacket',
        8900,
        ['#334E8C', '#27272A'],
        'A timeless layer cut from durable, responsibly sourced denim.',
        4.5,
        61,
        'photo-1576995853123-5a10305d93c0',
      ],
      [
        'Performance Running Shoes',
        'performance-running-shoes',
        11450,
        ['#F8FAFC', '#171717', '#FB7185'],
        'Lightweight trainers with breathable mesh and responsive cushioning.',
        4.6,
        103,
        'photo-1542291026-7eec264c27ff',
      ],
    ],
  },
  {
    category: 'Jewelry',
    products: [
      [
        'Minimal Gold Necklace',
        'minimal-gold-necklace',
        7600,
        ['#D4AF37'],
        'Delicate gold vermeil chain designed for everyday layering.',
        4.8,
        47,
        'photo-1599643478518-a784e5dc4c8f',
      ],
      [
        'Sterling Silver Hoops',
        'sterling-silver-hoops',
        4800,
        ['#C0C0C0'],
        'Polished sterling silver hoops with a lightweight hinged closure.',
        4.7,
        39,
        'photo-1535632066927-ab7c9ab60908',
      ],
      [
        'Signature Leather Watch',
        'signature-leather-watch',
        14200,
        ['#7C4A2D', '#171717'],
        'Clean analog watch face paired with an Italian leather strap.',
        4.9,
        72,
        'photo-1524592094714-0f0654e20314',
      ],
    ],
  },
  {
    category: 'Home',
    products: [
      [
        'Nordic Ceramic Vase Set',
        'nordic-ceramic-vase-set',
        7500,
        ['#F8FAFC', '#D6C7AE'],
        'Minimal ceramic vases in three complementary silhouettes.',
        4.9,
        42,
        'photo-1584100936595-c0654b55a2e2',
      ],
      [
        'Stoneware Mug Set',
        'stoneware-mug-set',
        4200,
        ['#C2B280', '#9CAF88'],
        'Set of four hand-finished stoneware mugs for daily coffee rituals.',
        4.6,
        55,
        'photo-1514228742587-6b1558fcca3d',
      ],
      [
        'Ambient Table Lamp',
        'ambient-table-lamp',
        9800,
        ['#F8FAFC', '#171717'],
        'Warm dimmable LED lamp with a compact sculptural silhouette.',
        4.8,
        67,
        'photo-1507473885765-e6ed057f782c',
      ],
    ],
  },
];

async function main(): Promise<void> {
  for (const group of catalog) {
    const category = await prisma.category.upsert({
      where: { slug: group.category.toLowerCase() },
      update: { name: group.category },
      create: { name: group.category, slug: group.category.toLowerCase() },
    });

    for (const [name, slug, priceCents, colors, description, rating, reviewCount, photoId] of group.products) {
      await prisma.product.upsert({
        where: { slug },
        update: {
          name,
          description,
          priceCents,
          colors: [...colors],
          rating,
          reviewCount,
          stock: 25,
          categoryId: category.id,
          images: [
            `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=1200&q=80`,
          ],
        },
        create: {
          name,
          slug,
          description,
          priceCents,
          rating,
          reviewCount,
          stock: 25,
          colors: [...colors],
          images: [
            `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=1200&q=80`,
          ],
          categoryId: category.id,
        },
      });
    }
  }

  await prisma.user.upsert({
    where: { email: 'demo@shopnow.dev' },
    update: { name: 'Demo Shopper' },
    create: {
      name: 'Demo Shopper',
      email: 'demo@shopnow.dev',
      passwordHash: await argon2.hash('ShopNow123!'),
    },
  });
}

main()
  .then(() => console.log('Seeded 4 categories, 12 products, and demo user'))
  .finally(() => prisma.$disconnect());
