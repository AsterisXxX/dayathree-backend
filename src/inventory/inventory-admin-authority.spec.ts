import { Prisma } from '@prisma/client';
import { assertInventoryAdministrator } from './inventory-admin-authority';

describe('BE004 Internal Administrative Authority', () => {
  const issuerId =
    '11111111-1111-4111-8111-111111111111';

  const makeTx = (
    rows: Array<{ id: string }> = [],
  ) => {
    const rawQuery = jest.fn().mockResolvedValue(rows);

    const tx = {
      $queryRaw: rawQuery,
    } as unknown as Prisma.TransactionClient;

    return { tx, rawQuery };
  };

  it('rejects missing administrator identity', async () => {
    const { tx, rawQuery } = makeTx();

    await expect(
      assertInventoryAdministrator(tx, ''),
    ).rejects.toThrow('INVENTORY_ADMIN_DENIED');

    expect(rawQuery).not.toHaveBeenCalled();
  });

  it('rejects malformed administrator identity', async () => {
    const { tx, rawQuery } = makeTx();

    await expect(
      assertInventoryAdministrator(tx, 'not-a-uuid'),
    ).rejects.toThrow('INVENTORY_ADMIN_DENIED');

    expect(rawQuery).not.toHaveBeenCalled();
  });

  it('denies users without eligible ADMIN role', async () => {
    const { tx, rawQuery } = makeTx([]);

    await expect(
      assertInventoryAdministrator(tx, issuerId),
    ).rejects.toThrow('INVENTORY_ADMIN_DENIED');

    expect(rawQuery).toHaveBeenCalledTimes(1);
  });

  it('allows an active administrator with role lock', async () => {
    const { tx, rawQuery } = makeTx([
      { id: issuerId },
    ]);

    await expect(
      assertInventoryAdministrator(tx, issuerId),
    ).resolves.toBeUndefined();

    expect(rawQuery).toHaveBeenCalledTimes(1);

    const template = rawQuery.mock.calls[0][0];

    const sql = Array.isArray(template)
      ? template.join(' ')
      : String(template);

    expect(sql).toMatch(/FROM\s+"users"/i);
    expect(sql).toMatch(/"user_roles"/i);
    expect(sql).toMatch(/"roles"/i);
    expect(sql).toMatch(/"is_active"\s*=\s*TRUE/i);
    expect(sql).toMatch(/"code"\s*=\s*'ADMIN'/i);
    expect(sql).toMatch(
      /FOR\s+SHARE\s+OF\s+u,\s*ur/i,
    );

    console.log('ADMIN_ROLE_ROW_LOCK=PASS');
  });

  it('fails closed on ambiguous administrative results', async () => {
    const { tx } = makeTx([
      { id: issuerId },
      { id: issuerId },
    ]);

    await expect(
      assertInventoryAdministrator(tx, issuerId),
    ).rejects.toThrow('INVENTORY_ADMIN_DENIED');
  });
});
