import { PrismaClient } from '@prisma/client';
import { DEFAULT_BADGES } from '../src/config/constants.js';

const prisma = new PrismaClient();

/**
 * Seed the database with initial badge data.
 * Badges are core game achievements that players can unlock.
 */
async function main(): Promise<void> {
  console.log('🌱 Seeding badges...');

  for (const badge of DEFAULT_BADGES) {
    await prisma.badge.upsert({
      where: { name: badge.name },
      update: {
        description: badge.description,
        icon: badge.icon,
      },
      create: {
        name: badge.name,
        description: badge.description,
        icon: badge.icon,
      },
    });

    console.log(`  ✅ Badge "${badge.name}" ${badge.icon}`);
  }

  console.log(`\n🎉 Seeded ${DEFAULT_BADGES.length} badges successfully!`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error('❌ Seed failed:', error);
    await prisma.$disconnect();
    process.exit(1);
  });
