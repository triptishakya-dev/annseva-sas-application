import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();
const ids = {
  user: '00000000-0000-4000-8000-000000000001',
  organiser: '00000000-0000-4000-8000-000000000002',
  event: '00000000-0000-4000-8000-000000000003',
};
async function seed() {
  if (
    process.env.NODE_ENV === 'production' &&
    process.env.ALLOW_DEMO_SEED !== 'true'
  )
    throw new Error('Demo seeding is disabled in production.');
  await db.$transaction(async (tx) => {
    for (const name of ['USER', 'ORGANISER', 'ADMIN'] as const)
      await tx.role.upsert({ where: { name }, create: { name }, update: {} });
    const categories = [
      { slug: 'bhandara', name: 'Bhandara' },
      { slug: 'langar', name: 'Gurudwara Langar' },
      { slug: 'community-kitchen', name: 'Community Kitchen' },
      { slug: 'ngo-distribution', name: 'NGO Food Distribution' },
    ];
    for (const category of categories)
      await tx.eventCategory.upsert({
        where: { slug: category.slug },
        create: category,
        update: { name: category.name },
      });
    await tx.user.upsert({
      where: { id: ids.user },
      create: {
        id: ids.user,
        email: 'demo-organiser@example.invalid',
        profile: {
          create: {
            displayName: 'Demo Community Organiser',
            city: 'New Delhi',
          },
        },
        preferences: { create: {} },
      },
      update: {},
    });
    const role = await tx.role.findUniqueOrThrow({
      where: { name: 'ORGANISER' },
    });
    await tx.userRole.upsert({
      where: { userId_roleId: { userId: ids.user, roleId: role.id } },
      create: { userId: ids.user, roleId: role.id },
      update: {},
    });
    await tx.organiserProfile.upsert({
      where: { id: ids.organiser },
      create: {
        id: ids.organiser,
        userId: ids.user,
        organisationName: 'Demo Community Kitchen (fictional)',
        description:
          'Development data only. No real food distribution is represented.',
      },
      update: {},
    });
    const category = await tx.eventCategory.findUniqueOrThrow({
      where: { slug: 'community-kitchen' },
    });
    // Geography is intentionally written through parameterized SQL: Prisma does not expose Unsupported fields in create().
    await tx.$executeRaw`INSERT INTO events (id, "organiserId", "categoryId", title, description, address, city, state, "postalCode", location, "startsAt", "endsAt", "estimatedServings", "remainingServings", availability, status, "isDemo", "updatedAt")
      VALUES (${ids.event}::uuid, ${ids.organiser}::uuid, ${category.id}::uuid, 'DEMO — Community lunch', 'Fictional seed event. Do not travel to this location for food.', 'Demo location — central New Delhi', 'New Delhi', 'Delhi', '110001', ST_SetSRID(ST_MakePoint(77.2090, 28.6139), 4326)::geography, '2025-01-01T06:30:00Z'::timestamptz, '2025-01-01T09:30:00Z'::timestamptz, 200, 0, 'COMPLETED', 'COMPLETED', true, NOW())
      ON CONFLICT (id) DO NOTHING`;
    for (const name of ['Dal', 'Rice', 'Roti']) {
      const food = await tx.foodItem.upsert({
        where: { name },
        create: { name },
        update: {},
      });
      await tx.eventFoodItem.upsert({
        where: {
          eventId_foodItemId: { eventId: ids.event, foodItemId: food.id },
        },
        create: { eventId: ids.event, foodItemId: food.id },
        update: {},
      });
    }
  });
  console.info(
    'Demo seed complete: 3 roles, 4 categories, 1 fictional organiser, 1 completed demo event, 3 food items. No login credentials created.',
  );
}
seed()
  .catch(() => {
    console.error(
      'Demo seed failed. Check database connectivity and migration state.',
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
