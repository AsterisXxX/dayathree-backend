import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import argon2 from 'argon2';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Inventory HTTP MVP E2E', () => {
  const token = randomUUID().slice(0, 8);
  const adminEmail = `http-mvp-admin-${token}@example.invalid`;
  const checkerEmail = `http-mvp-checker-${token}@example.invalid`;
  const tempPassword = `Tmp-${randomUUID()}-!9`;

  let app: INestApplication;
  let prisma: PrismaService;
  let createdRoleIds: string[] = [];

  let adminUserId = '';
  let checkerUserId = '';
  let adminToken = '';
  let checkerToken = '';

  async function cleanupFixtures() {
    if (!prisma) return;

    const users = await prisma.user.findMany({
      where: { email: { in: [adminEmail, checkerEmail] } },
      select: { id: true },
    });
    const userIds = users.map((u) => u.id);

    const products = await prisma.product.findMany({
      where: { sku: { startsWith: `HTTP-MVP-${token}` } },
      select: { id: true },
    });
    const productIds = products.map((p) => p.id);

    const warehouses = await prisma.warehouse.findMany({
      where: { code: { startsWith: `HTTP-MVP-WH-${token}` } },
      select: { id: true },
    });
    const warehouseIds = warehouses.map((w) => w.id);

    const pushcarts = await prisma.pushcart.findMany({
      where: { code: { startsWith: `HTTP-MVP-PC-${token}` } },
      select: { id: true },
    });
    const pushcartIds = pushcarts.map((p) => p.id);

    const locations = await prisma.inventoryLocation.findMany({
      where: {
        OR: [
          { warehouseId: { in: warehouseIds } },
          { pushcartId: { in: pushcartIds } },
        ],
      },
      select: { id: true },
    });
    const locationIds = locations.map((l) => l.id);

    const batches = await prisma.inventoryBatch.findMany({
      where: { productId: { in: productIds } },
      select: { id: true },
    });
    const batchIds = batches.map((b) => b.id);

    const balances = await prisma.stockBalance.findMany({
      where: {
        OR: [
          { locationId: { in: locationIds } },
          { batchId: { in: batchIds } },
        ],
      },
      select: { id: true },
    });
    const balanceIds = balances.map((b) => b.id);

    if (balanceIds.length) {
      await prisma.stockMovement.deleteMany({
        where: { balanceId: { in: balanceIds } },
      });
    }
    if (userIds.length) {
      await prisma.inventoryOperation.deleteMany({
        where: { actorUserId: { in: userIds } },
      });
    }
    if (balanceIds.length) {
      await prisma.stockBalance.deleteMany({
        where: { id: { in: balanceIds } },
      });
    }
    if (batchIds.length) {
      await prisma.inventoryBatch.deleteMany({
        where: { id: { in: batchIds } },
      });
    }
    if (userIds.length || locationIds.length) {
      await prisma.inventoryPermissionGrant.deleteMany({
        where: {
          OR: [
            { userId: { in: userIds } },
            { grantedById: { in: userIds } },
            { locationId: { in: locationIds } },
          ],
        },
      });
    }
    if (userIds.length || warehouseIds.length) {
      await prisma.warehouseStaffAssignment.deleteMany({
        where: {
          OR: [
            { userId: { in: userIds } },
            { assignedById: { in: userIds } },
            { warehouseId: { in: warehouseIds } },
          ],
        },
      });
    }
    if (locationIds.length) {
      await prisma.inventoryLocation.deleteMany({
        where: { id: { in: locationIds } },
      });
    }
    if (pushcartIds.length) {
      await prisma.pushcart.deleteMany({
        where: { id: { in: pushcartIds } },
      });
    }
    if (warehouseIds.length) {
      await prisma.warehouse.deleteMany({
        where: { id: { in: warehouseIds } },
      });
    }
    if (productIds.length) {
      await prisma.product.deleteMany({
        where: { id: { in: productIds } },
      });
    }
    if (userIds.length) {
      await prisma.staffSession.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.userRole.deleteMany({
        where: { userId: { in: userIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: userIds } },
      });
    }
    if (createdRoleIds.length) {
      await prisma.role.deleteMany({
        where: { id: { in: createdRoleIds } },
      });
    }
  }

  beforeAll(async () => {
    const dbUrl = process.env.DATABASE_URL;
    if (!dbUrl) throw new Error('DATABASE_URL_MISSING');
    const parsed = new URL(dbUrl);
    if (parsed.pathname !== '/dayathree_be004_test') {
      throw new Error(
        `Refusing HTTP E2E against ${parsed.pathname}; expected /dayathree_be004_test`,
      );
    }

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        forbidUnknownValues: true,
      }),
    );
    await app.init();

    prisma = app.get(PrismaService);
    const activeDb = await prisma.$queryRaw<Array<{ database: string }>>`
      SELECT current_database() AS database
    `;
    if (activeDb[0]?.database !== 'dayathree_be004_test') {
      throw new Error(
        `SAFETY_ABORT: connected to ${activeDb[0]?.database ?? 'unknown'}`,
      );
    }

    let adminRole = await prisma.role.findUnique({ where: { code: 'ADMIN' } });
    if (!adminRole) {
      adminRole = await prisma.role.create({
        data: { code: 'ADMIN', name: 'HTTP E2E Temp Admin' },
      });
      createdRoleIds.push(adminRole.id);
    }

    let checkerRole = await prisma.role.findUnique({
      where: { code: 'CHECKER' },
    });
    if (!checkerRole) {
      checkerRole = await prisma.role.create({
        data: { code: 'CHECKER', name: 'HTTP E2E Temp Checker' },
      });
      createdRoleIds.push(checkerRole.id);
    }

    const passwordHash = await argon2.hash(tempPassword, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
      raw: false,
    });

    const admin = await prisma.user.create({
      data: {
        email: adminEmail,
        fullName: 'HTTP MVP Test Admin',
        passwordHash,
        roles: { create: { roleId: adminRole.id } },
      },
    });
    adminUserId = admin.id;

    const checker = await prisma.user.create({
      data: {
        email: checkerEmail,
        fullName: 'HTTP MVP Test Checker',
        passwordHash,
        roles: { create: { roleId: checkerRole.id } },
      },
    });
    checkerUserId = checker.id;

    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: adminEmail, password: tempPassword })
      .expect(201);
    adminToken = adminLogin.body.data.token;

    const checkerLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: checkerEmail, password: tempPassword })
      .expect(201);
    checkerToken = checkerLogin.body.data.token;
  });

  afterAll(async () => {
    try {
      await cleanupFixtures();
      console.log('HTTP_MVP_TEST_FIXTURE=CLEANED');
    } finally {
      await app?.close();
    }
  });

  it('rejects unauthenticated requests', async () => {
    await request(app.getHttpServer()).get('/api/v1/inventory/products').expect(401);
    await request(app.getHttpServer()).post('/api/v1/inventory/adjustments').expect(401);
    await request(app.getHttpServer()).post('/api/v1/inventory/grants').expect(401);
  });

  it('enforces admin RBAC, grant+assignment provisioning, adjustment, idempotency, and revoke', async () => {
    const server = app.getHttpServer();

    await request(server)
      .post('/api/v1/inventory/products')
      .set('Authorization', `Bearer ${checkerToken}`)
      .send({ sku: `HTTP-MVP-${token}-DENY`, name: 'Denied', baseUnit: 'cup' })
      .expect(403);

    const productRes = await request(server)
      .post('/api/v1/inventory/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: `HTTP-MVP-${token}-SKU`,
        name: 'Kopi Susu MVP',
        baseUnit: 'cup',
      })
      .expect(201);
    const productId: string = productRes.body.data.id;

    await request(server)
      .post('/api/v1/inventory/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        sku: `HTTP-MVP-${token}-SKU`,
        name: 'Duplicate SKU',
        baseUnit: 'cup',
      })
      .expect(409);

    const warehouseRes = await request(server)
      .post('/api/v1/inventory/warehouses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: `HTTP-MVP-WH-${token}`,
        name: 'Warehouse MVP',
      })
      .expect(201);
    const warehouseId: string = warehouseRes.body.data.id;
    const warehouseLocationId: string = warehouseRes.body.data.inventoryLocation.id;

    await request(server)
      .post('/api/v1/inventory/pushcarts')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: `HTTP-MVP-PC-${token}`,
        name: 'Pushcart MVP',
      })
      .expect(201);

    const batchRes = await request(server)
      .post('/api/v1/inventory/batches')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        productId,
        batchCode: `BATCH-${token}`,
      })
      .expect(201);
    const batchId: string = batchRes.body.data.id;

    const balanceRes = await request(server)
      .post('/api/v1/inventory/balances')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        locationId: warehouseLocationId,
        batchId,
      })
      .expect(201);
    const balanceId: string = balanceRes.body.data.id;

    const opKey = `HTTP-MVP-ADJ-${token}`;
    const startsAt = new Date(Date.now() - 60_000).toISOString();
    const endsAt = new Date(Date.now() + 3_600_000).toISOString();

    await request(server)
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', `Bearer ${checkerToken}`)
      .send({ operationKey: opKey, balanceId, deltaOnHand: 10, deltaHeld: 0, reason: 'Initial' })
      .expect(403);

    await request(server)
      .post('/api/v1/inventory/grants')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        subjectUserId: adminUserId,
        locationId: warehouseLocationId,
        startsAt,
        endsAt,
        reason: 'Self-grant must fail',
      })
      .expect(403);

    const grantRes = await request(server)
      .post('/api/v1/inventory/grants')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        subjectUserId: checkerUserId,
        locationId: warehouseLocationId,
        startsAt,
        endsAt,
        reason: 'MVP HTTP E2E grant',
      })
      .expect(201);
    const grantId: string = grantRes.body.data.id;

    await request(server)
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', `Bearer ${checkerToken}`)
      .send({ operationKey: opKey, balanceId, deltaOnHand: 10, deltaHeld: 0, reason: 'No assignment' })
      .expect(403);

    const assignmentRes = await request(server)
      .post('/api/v1/inventory/warehouse-assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        subjectUserId: checkerUserId,
        warehouseId,
        startsAt,
        endsAt,
      })
      .expect(201);
    const assignmentId: string = assignmentRes.body.data.id;

    await request(server)
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', `Bearer ${checkerToken}`)
      .send({ operationKey: opKey, balanceId, deltaOnHand: 10, deltaHeld: 0, reason: 'Opening stock' })
      .expect(201);

    await request(server)
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', `Bearer ${checkerToken}`)
      .send({ operationKey: opKey, balanceId, deltaOnHand: 10, deltaHeld: 0, reason: 'Opening stock' })
      .expect(201);

    await request(server)
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', `Bearer ${checkerToken}`)
      .send({ operationKey: opKey, balanceId, deltaOnHand: 5, deltaHeld: 0, reason: 'Opening stock' })
      .expect(409);

    const balancesList = await request(server)
      .get(`/api/v1/inventory/balances?locationId=${warehouseLocationId}`)
      .set('Authorization', `Bearer ${checkerToken}`)
      .expect(200);
    expect(balancesList.body.data).toHaveLength(1);
    expect(balancesList.body.data[0].quantityOnHand).toBe(10);

    const movementsList = await request(server)
      .get(`/api/v1/inventory/movements?balanceId=${balanceId}`)
      .set('Authorization', `Bearer ${checkerToken}`)
      .expect(200);
    expect(movementsList.body.data).toHaveLength(1);

    await request(server)
      .post(`/api/v1/inventory/grants/${grantId}/revoke`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);

    await request(server)
      .post(`/api/v1/inventory/grants/${grantId}/revoke`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(409);

    await request(server)
      .post('/api/v1/inventory/adjustments')
      .set('Authorization', `Bearer ${checkerToken}`)
      .send({
        operationKey: `${opKey}-AFTER`,
        balanceId,
        deltaOnHand: 1,
        deltaHeld: 0,
        reason: 'After revoke',
      })
      .expect(403);

    await request(server)
      .post(`/api/v1/inventory/warehouse-assignments/${assignmentId}/revoke`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
  });
});
