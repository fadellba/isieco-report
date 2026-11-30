import assert from 'node:assert/strict';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import test from 'node:test';
import { AssignmentsService } from '../dist/modules/assignments/assignments.service.js';

const authId = '11111111-1111-4111-8111-111111111111';
const actorId = '22222222-2222-4222-8222-222222222222';
const dossierId = '33333333-3333-4333-8333-333333333333';
const typeId = '44444444-4444-4444-8444-444444444444';
const teamId = '55555555-5555-4555-8555-555555555555';
const contentId = '66666666-6666-4666-8666-666666666666';
const skillId = '77777777-7777-4777-8777-777777777777';
const assignmentId = '88888888-8888-4888-8888-888888888888';
const storageStub = { createSignedUrl: async (path) => ({ signedUrl: `https://signed.test/${path}`, expiresInSeconds: 60 }) };

function assignmentRow() {
  return {
    idAffectation: assignmentId,
    idContenuDossier: contentId,
    idEquipe: teamId,
    idCompetenceEquipe: skillId,
    dateHeureAffectation: new Date('2026-11-01T10:00:00.000Z'),
    idDecideur: actorId,
    etatAffectation: 'ACTIVE',
    motif: null,
    observation: null,
    dateFinAffectation: null,
    decisionEquipe: 'EN_ATTENTE',
    reponduPar: null,
    dateReponseEquipe: null,
    motifRefusEquipe: null,
    referenceOperationUnique: 'operation-hash',
    equipe: { idEquipe: teamId, nomEquipe: 'Équipe collecte', etatEquipe: 'ACTIVE' },
    competence: { idCompetenceEquipe: skillId, actif: true, dateAttribution: new Date('2026-10-01T00:00:00.000Z') },
    contenuDossier: {
      idDossier: dossierId,
      idTypeDechet: typeId,
      etatContenuDossier: 'ACTIF',
      etatPriseEnCharge: 'EN_ATTENTE',
      dossier: { referenceDossier: 'DOS-001', statutDossier: 'OUVERT', priorite: 'NORMALE' },
      typeDechet: { idTypeDechet: typeId, codeType: 'PLASTIQUE', libelle: 'Plastique' },
    },
  };
}

function basePrisma() {
  return {
    utilisateur: {
      findUnique: async () => ({ idUtilisateur: actorId, etatCompte: 'ACTIF' }),
    },
  };
}

test('agent assignment brief returns estimated content and signed source photos only to active team members', async () => {
  const now = new Date();
  const calls = { reportWhere: null, membershipWhere: null, signedPaths: [] };
  const prisma = basePrisma();
  prisma.affectation = {
    findUnique: async ({ where }) => {
      assert.equal(where.idAffectation, assignmentId);
      return {
        idAffectation: assignmentId,
        idEquipe: teamId,
        dateFinAffectation: null,
        etatAffectation: 'ACTIVE',
        contenuDossier: {
          idDossier: dossierId,
          idTypeDechet: typeId,
          quantiteEstimee: '125.500',
          uniteQuantite: null,
          volumeEstime: '2.750',
          remarque: 'Déchets regroupés en sacs.',
          typeDechet: { idTypeDechet: typeId, codeType: 'PLASTIQUE', libelle: 'Plastique' },
          dossier: {
            referenceDossier: 'DOS-001',
            descriptionSynthese: 'Dépôt de déchets près du marché.',
            priorite: 'HAUTE',
          },
        },
      };
    },
  };
  prisma.appartenanceEquipe = {
    findFirst: async ({ where }) => {
      calls.membershipWhere = where;
      return { idEquipe: teamId };
    },
  };
  prisma.signalement = {
    findMany: async ({ where }) => {
      calls.reportWhere = where;
      return [{
        idSignalement: '99999999-9999-4999-8999-999999999999',
        dateConstat: now,
        dateSoumission: now,
        description: 'Des sacs et emballages sont visibles.',
        contenus: [{
          quantiteEstimee: '125.500',
          volumeEstime: '2.750',
          remarque: 'Principalement des bouteilles.',
          typeDechet: { idTypeDechet: typeId, codeType: 'PLASTIQUE', libelle: 'Plastique' },
        }],
        photos: [{
          idPhotoSignalement: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          referencePhoto: 'reports/source/photo.jpg',
          description: 'Vue générale',
          dateAjout: now,
        }],
      }];
    },
  };
  const storage = {
    createSignedUrl: async (path) => {
      calls.signedPaths.push(path);
      return { signedUrl: 'https://signed.test/photo.jpg', expiresInSeconds: 60 };
    },
  };
  const service = new AssignmentsService(prisma, storage);
  const brief = await service.getAgentAssignmentBrief(assignmentId, authId);

  assert.equal(calls.membershipWhere.idEquipe, teamId);
  assert.equal(calls.reportWhere.idDossier, dossierId);
  assert.deepEqual(calls.reportWhere.contenus, {
    some: { idTypeDechet: typeId, etatQualification: 'RETENU' },
  });
  assert.equal(brief.contenuDossier.quantiteEstimee, '125.500');
  assert.equal(brief.contenuDossier.volumeEstime, '2.750');
  assert.equal(brief.signalements[0].description, 'Des sacs et emballages sont visibles.');
  assert.equal(brief.signalements[0].photos[0].signedUrl, 'https://signed.test/photo.jpg');
  assert.deepEqual(calls.signedPaths, ['reports/source/photo.jpg']);
});

test('agent assignment brief denies access when the requester is no longer an active team member', async () => {
  let reportsQueried = false;
  const prisma = basePrisma();
  prisma.affectation = { findUnique: async () => assignmentRow() };
  prisma.appartenanceEquipe = { findFirst: async () => null };
  prisma.signalement = {
    findMany: async () => {
      reportsQueried = true;
      return [];
    },
  };
  const service = new AssignmentsService(prisma, storageStub);

  await assert.rejects(
    service.getAgentAssignmentBrief(assignmentId, authId),
    ForbiddenException,
  );
  assert.equal(reportsQueried, false);
});

test('eligible teams are selected by active competence without availability dependencies', async () => {
  const prisma = basePrisma();
  prisma.equipe = {
    findMany: async ({ where }) => {
      assert.equal(where.etatEquipe, 'ACTIVE');
      assert.deepEqual(where.competences, { some: { idTypeDechet: typeId, actif: true } });
      return [{
        idEquipe: teamId,
        nomEquipe: 'Équipe collecte',
        etatEquipe: 'ACTIVE',
        competences: [{
          idCompetenceEquipe: skillId,
          actif: true,
          dateAttribution: new Date('2026-10-01T00:00:00.000Z'),
        }],
      }];
    },
  };
  const service = new AssignmentsService(prisma, storageStub);
  const teams = await service.listEligibleTeams(typeId);

  assert.equal(teams.length, 1);
  assert.equal(teams[0].idEquipe, teamId);
  assert.equal('disponibilite' in teams[0], false);
});

test('creates an assignment using the direct dossier content identifier and team skill', async () => {
  const calls = { created: null, isolation: null, audit: 0 };
  const row = assignmentRow();
  const tx = {
    $executeRaw: async () => { calls.audit += 1; return 1; },
    affectation: {
      findUnique: async ({ where }) => where.referenceOperationUnique ? null : row,
      findFirst: async () => null,
      create: async ({ data }) => {
        calls.created = data;
        return { idAffectation: assignmentId };
      },
      findUniqueOrThrow: async () => row,
    },
    contenuDossier: {
      findUnique: async () => ({
        idContenuDossier: contentId,
        idTypeDechet: typeId,
        etatContenuDossier: 'ACTIF',
        etatPriseEnCharge: 'EN_ATTENTE',
        dossier: { statutDossier: 'OUVERT' },
      }),
    },
    equipe: { findUnique: async () => ({ idEquipe: teamId, etatEquipe: 'ACTIVE' }) },
    appartenanceEquipe: { findFirst: async () => ({ idEquipe: teamId, idUtilisateur: actorId }) },
    utilisateur: {
      findUnique: async () => ({ etatCompte: 'ACTIF', roles: [{ idRole: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }] }),
    },
    competenceEquipe: { findFirst: async () => ({ idCompetenceEquipe: skillId }) },
  };
  const prisma = basePrisma();
  prisma.$transaction = async (operation, options) => {
    calls.isolation = options.isolationLevel;
    return operation(tx);
  };
  const service = new AssignmentsService(prisma, storageStub);

  const result = await service.createAssignment({
    idContenuDossier: contentId,
    idEquipe: teamId,
  }, authId, 'assignment-key-0001');

  assert.equal(calls.created.idContenuDossier, contentId);
  assert.equal(calls.created.idCompetenceEquipe, skillId);
  assert.equal(result.idAffectation, assignmentId);
  assert.equal(result.idDossier, dossierId);
  assert.equal(calls.isolation, 'Serializable');
  assert.equal(calls.audit, 1);
});

test('refuses to create an assignment when the team has no active competence', async () => {
  const tx = {
    affectation: {
      findUnique: async () => null,
    },
    contenuDossier: {
      findUnique: async () => ({
        idContenuDossier: contentId,
        etatContenuDossier: 'ACTIF',
        etatPriseEnCharge: 'EN_ATTENTE',
        dossier: { statutDossier: 'OUVERT' },
      }),
    },
    equipe: { findUnique: async () => ({ idEquipe: teamId, etatEquipe: 'ACTIVE' }) },
    appartenanceEquipe: { findFirst: async () => ({ idEquipe: teamId, idUtilisateur: actorId }) },
    utilisateur: {
      findUnique: async () => ({ etatCompte: 'ACTIF', roles: [{ idRole: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' }] }),
    },
    competenceEquipe: { findFirst: async () => null },
  };
  const prisma = basePrisma();
  prisma.$transaction = async (operation) => operation(tx);
  const service = new AssignmentsService(prisma, storageStub);

  await assert.rejects(
    service.createAssignment({ idContenuDossier: contentId, idEquipe: teamId }, authId, 'assignment-key-0002'),
    ConflictException,
  );
});

test('only an active team member can view the team assignment queue', async () => {
  const prisma = basePrisma();
  prisma.equipe = { findUnique: async () => ({ idEquipe: teamId }) };
  prisma.appartenanceEquipe = { findFirst: async () => null };
  const service = new AssignmentsService(prisma, storageStub);

  await assert.rejects(service.listTeamAssignments(teamId, authId), ForbiddenException);
});

test('filters pending contents by dossier when a dossier ID is supplied', async () => {
  const calls = { countWhere: null, findManyWhere: null };
  const prisma = basePrisma();
  prisma.contenuDossier = {
    count: async ({ where }) => {
      calls.countWhere = where;
      return 1;
    },
    findMany: async ({ where }) => {
      calls.findManyWhere = where;
      return [];
    },
  };
  prisma.$transaction = async (operations) => Promise.all(operations);

  const service = new AssignmentsService(prisma, storageStub);
  const result = await service.listPendingContents({ idDossier: dossierId, page: 1, pageSize: 20 });

  assert.equal(result.total, 1);
  assert.deepEqual(calls.countWhere, {
    idDossier: dossierId,
    etatContenuDossier: 'ACTIF',
    etatPriseEnCharge: 'EN_ATTENTE',
    dossier: { statutDossier: { not: 'CLOTURE' } },
    affectations: { none: { dateFinAffectation: null } },
  });
  assert.deepEqual(calls.findManyWhere, calls.countWhere);
});



test('ordinary team members cannot accept or refuse an assignment', async () => {
  const calls = { leadershipWhere: null, responseUpdate: 0 };
  const current = {
    idAffectation: assignmentId,
    idEquipe: teamId,
    idContenuDossier: contentId,
    dateFinAffectation: null,
    etatAffectation: 'ACTIVE',
    decisionEquipe: 'EN_ATTENTE',
    observation: null,
    contenuDossier: {
      idDossier: dossierId,
      etatContenuDossier: 'ACTIF',
      dossier: { statutDossier: 'OUVERT' },
    },
  };
  const tx = {
    affectation: {
      findUnique: async () => current,
      updateMany: async () => { calls.responseUpdate += 1; return { count: 1 }; },
    },
    appartenanceEquipe: {
      findFirst: async ({ where }) => {
        calls.leadershipWhere = where;
        return null;
      },
    },
  };
  const prisma = basePrisma();
  prisma.$transaction = async (operation) => operation(tx);
  const service = new AssignmentsService(prisma, storageStub);

  await assert.rejects(
    service.respondToAssignment(assignmentId, { decisionEquipe: 'ACCEPTEE' }, authId),
    ForbiddenException,
  );
  assert.equal(calls.leadershipWhere.fonction, 'CHEF_EQUIPE');
  assert.equal(calls.responseUpdate, 0);
});

test('the active team leader can accept an assignment', async () => {
  const calls = { leadershipWhere: null, responseUpdate: null, contentUpdate: null, audit: 0 };
  const current = {
    idAffectation: assignmentId,
    idEquipe: teamId,
    idContenuDossier: contentId,
    dateFinAffectation: null,
    etatAffectation: 'ACTIVE',
    decisionEquipe: 'EN_ATTENTE',
    observation: null,
    contenuDossier: {
      idDossier: dossierId,
      etatContenuDossier: 'ACTIF',
      dossier: { statutDossier: 'OUVERT' },
    },
  };
  const tx = {
    $executeRaw: async () => { calls.audit += 1; return 1; },
    affectation: {
      findUnique: async () => current,
      updateMany: async ({ where, data }) => {
        calls.responseUpdate = { where, data };
        return { count: 1 };
      },
      findUniqueOrThrow: async () => assignmentRow(),
    },
    appartenanceEquipe: {
      findFirst: async ({ where }) => {
        calls.leadershipWhere = where;
        return { idEquipe: teamId };
      },
    },
    contenuDossier: {
      updateMany: async ({ where, data }) => {
        calls.contentUpdate = { where, data };
        return { count: 1 };
      },
    },
  };
  const prisma = basePrisma();
  prisma.$transaction = async (operation) => operation(tx);
  const result = await new AssignmentsService(prisma, storageStub).respondToAssignment(
    assignmentId,
    { decisionEquipe: 'ACCEPTEE' },
    authId,
  );

  assert.equal(calls.leadershipWhere.fonction, 'CHEF_EQUIPE');
  assert.equal(calls.responseUpdate.data.decisionEquipe, 'ACCEPTEE');
  assert.equal(calls.contentUpdate.data.etatPriseEnCharge, 'EN_COURS');
  assert.equal(calls.audit, 1);
  assert.equal(result.idAffectation, assignmentId);
});

test('does not assign new work to an active team without a current chief', async () => {
  let competenceLookup = false;
  const tx = {
    affectation: { findUnique: async () => null },
    contenuDossier: {
      findUnique: async () => ({
        idContenuDossier: contentId,
        idTypeDechet: typeId,
        etatContenuDossier: 'ACTIF',
        etatPriseEnCharge: 'EN_ATTENTE',
        dossier: { statutDossier: 'OUVERT' },
      }),
    },
    equipe: { findUnique: async () => ({ idEquipe: teamId, etatEquipe: 'ACTIVE' }) },
    appartenanceEquipe: { findFirst: async () => null },
    competenceEquipe: {
      findFirst: async () => {
        competenceLookup = true;
        return { idCompetenceEquipe: skillId };
      },
    },
  };
  const prisma = basePrisma();
  prisma.$transaction = async (operation) => operation(tx);
  const service = new AssignmentsService(prisma, storageStub);

  await assert.rejects(
    service.createAssignment(
      { idContenuDossier: contentId, idEquipe: teamId },
      authId,
      'assignment-key-0003',
    ),
    ConflictException,
  );
  assert.equal(competenceLookup, false);
});
