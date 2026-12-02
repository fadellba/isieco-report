import assert from 'node:assert/strict';
import { ConflictException } from '@nestjs/common';
import test from 'node:test';
import { QualificationService } from '../dist/modules/qualification/qualification.service.js';

const authId = '11111111-1111-4111-8111-111111111111';
const actorId = '22222222-2222-4222-8222-222222222222';
const reportId = '33333333-3333-4333-8333-333333333333';
const typeId = '44444444-4444-4444-8444-444444444444';

function actorPrisma() {
  return {
    utilisateur: {
      findUnique: async () => ({ idUtilisateur: actorId, etatCompte: 'ACTIF' }),
    },
  };
}

test('listActiveWasteTypes returns only active catalogue entries', async () => {
  let captured;
  const expected = [{
    idTypeDechet: typeId,
    codeType: 'PLASTIQUE',
    libelle: 'Plastiques et emballages',
    description: 'Emballages polymères',
  }];
  const prisma = {
    typeDechet: {
      findMany: async (query) => {
        captured = query;
        return expected;
      },
    },
  };
  const service = new QualificationService(prisma, {});

  const result = await service.listActiveWasteTypes();

  assert.deepEqual(captured, {
    where: { actif: true },
    orderBy: [{ libelle: 'asc' }, { codeType: 'asc' }],
    select: {
      idTypeDechet: true,
      codeType: true,
      libelle: true,
      description: true,
    },
  });
  assert.deepEqual(result, expected);
});

test('qualification queue requests newest submissions first and puts missing dates last', async () => {
  let captured;
  const prisma = {
    $transaction: async (operations) => Promise.all(operations),
    signalement: {
      count: async () => 2,
      findMany: async (query) => {
        captured = query;
        return [];
      },
    },
  };
  const result = await new QualificationService(prisma, {}).listQueue({ page: 1, pageSize: 20 });

  assert.equal(result.total, 2);
  assert.deepEqual(captured.orderBy, [
    { dateSoumission: { sort: 'desc', nulls: 'last' } },
    { idSignalement: 'desc' },
  ]);
});

test('requestSupplement changes the report state and creates the inline request in one transaction', async () => {
  const calls = { created: null, reportUpdate: null, history: null, isolation: null, audit: 0 };
  const tx = {
    $executeRaw: async () => { calls.audit += 1; return 1; },
    signalement: {
      findUnique: async () => ({ idSignalement: reportId, statutSignalement: 'SOUMIS' }),
      update: async ({ data }) => { calls.reportUpdate = data; return data; },
    },
    demandeComplement: {
      findFirst: async () => null,
      create: async ({ data }) => { calls.created = data; return { idDemande: '55555555-5555-4555-8555-555555555555', ...data }; },
    },
    historiqueStatutSignalement: {
      create: async ({ data }) => { calls.history = data; return data; },
    },
  };
  const prisma = actorPrisma();
  prisma.$transaction = async (operation, options) => {
    calls.isolation = options.isolationLevel;
    return operation(tx);
  };
  const service = new QualificationService(prisma, {});

  const result = await service.requestSupplement(reportId, { motif: 'Merci de préciser le lieu exact du dépôt.' }, authId);
  assert.equal(calls.created.idSignalement, reportId);
  assert.equal(calls.created.demandePar, actorId);
  assert.equal(calls.reportUpdate.statutSignalement, 'EN_ATTENTE_COMPLEMENT');
  assert.equal(calls.history.nouveauStatut, 'EN_ATTENTE_COMPLEMENT');
  assert.equal(calls.isolation, 'Serializable');
  assert.equal(result.etatDemande, 'OUVERTE');
  assert.equal(calls.audit, 1);
});

test('acceptReport creates an agent-selected waste type when the report has no declared contents', async () => {
  const calls = { upserts: [], status: null, reportUpdate: null, audit: 0 };
  const tx = {
    $executeRaw: async () => { calls.audit += 1; return 1; },
    signalement: {
      findUnique: async () => ({ idSignalement: reportId, statutSignalement: 'SOUMIS' }),
      update: async ({ data }) => { calls.reportUpdate = data; return data; },
    },
    demandeComplement: { count: async () => 0 },
    typeDechet: { findMany: async () => [{ idTypeDechet: typeId }] },
    contenuSignalement: {
      findMany: async () => [],
      upsert: async ({ create, update }) => {
        calls.upserts.push({ create, update });
        return create;
      },
      updateMany: async () => ({ count: 0 }),
    },
    historiqueStatutSignalement: {
      create: async ({ data }) => { calls.status = data; return data; },
    },
  };
  const prisma = actorPrisma();
  prisma.$transaction = async (operation) => operation(tx);
  prisma.signalement = {
    findUnique: async () => ({ idSignalement: reportId, statutSignalement: 'QUALIFIE', dateDecision: new Date() }),
  };
  const service = new QualificationService(prisma, {});

  const result = await service.acceptReport(reportId, {
    contenus: [{ idTypeDechet: typeId, quantiteEstimee: 3, volumeEstime: 1.5, remarque: 'Quantité estimée' }],
  }, authId);

  assert.equal(calls.upserts.length, 1);
  assert.equal(calls.upserts[0].create.etatQualification, 'RETENU');
  assert.equal(calls.upserts[0].create.qualifiePar, actorId);
  assert.equal(calls.upserts[0].create.quantiteEstimee, 3);
  assert.equal(calls.reportUpdate.statutSignalement, 'QUALIFIE');
  assert.equal(calls.status.nouveauStatut, 'QUALIFIE');
  assert.equal(result.statutSignalement, 'QUALIFIE');
  assert.equal(calls.audit, 1);
});

test('rejectReport refuses to decide while an inline supplement request remains open', async () => {
  let reportUpdateCount = 0;
  const tx = {
    signalement: {
      findUnique: async () => ({ idSignalement: reportId, statutSignalement: 'EN_ATTENTE_COMPLEMENT' }),
      update: async () => { reportUpdateCount += 1; },
    },
    demandeComplement: { count: async () => 1 },
  };
  const prisma = actorPrisma();
  prisma.$transaction = async (operation) => operation(tx);
  const service = new QualificationService(prisma, {});

  await assert.rejects(
    service.rejectReport(reportId, { motif: 'Signalement hors périmètre.' }, authId),
    ConflictException,
  );
  assert.equal(reportUpdateCount, 0);
});
