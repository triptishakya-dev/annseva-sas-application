import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
const db = new PrismaClient();
async function verify() {
  assert.equal(await db.role.count(), 3);
  const rows = await db.$queryRaw<
    { id: string; metres: number }[]
  >`SELECT id, ST_Distance(location, ST_SetSRID(ST_MakePoint(77.2090, 28.6139),4326)::geography) AS metres FROM events WHERE "isDemo" = true AND ST_DWithin(location, ST_SetSRID(ST_MakePoint(77.2090,28.6139),4326)::geography, 1000)`;
  assert.equal(rows.length, 1);
  assert.ok(rows[0]!.metres < 1);
  const indexes = await db.$queryRaw<
    { indexname: string }[]
  >`SELECT indexname FROM pg_indexes WHERE tablename='events' AND indexname='events_location_gist'`;
  assert.equal(indexes.length, 1);
  const event = await db.event.findUniqueOrThrow({
    where: { id: rows[0]!.id },
  });
  assert.equal(event.status, 'COMPLETED');
  assert.equal(event.remainingServings, 0);
  await assert.rejects(
    db.event.update({
      where: { id: event.id },
      data: { remainingServings: -1 },
    }),
  );
  await assert.rejects(
    db.event.update({
      where: { id: event.id },
      data: { endsAt: event.startsAt },
    }),
  );
  await assert.rejects(
    db.user.delete({ where: { id: '00000000-0000-4000-8000-000000000001' } }),
  );
  console.info(
    'Database verification passed: seed identity, PostGIS radius/distance, GiST index, time/serving constraints and historical deletion protection.',
  );
}
verify()
  .catch(() => {
    console.error(
      'Database verification failed. Check migrated demo database.',
    );
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
