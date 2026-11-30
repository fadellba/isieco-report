import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class AssignmentTeamResponseDto {
  @ApiProperty({ format: 'uuid' })
  idEquipe!: string;

  @ApiProperty()
  nomEquipe!: string;

  @ApiProperty()
  etatEquipe!: string;
}

export class AssignmentCompetenceResponseDto {
  @ApiProperty({ format: 'uuid' })
  idCompetenceEquipe!: string;

  @ApiProperty()
  actif!: boolean;

  @ApiProperty({ format: 'date-time' })
  dateAttribution!: Date;
}

export class AssignmentContentTypeDto {
  @ApiProperty({ format: 'uuid' })
  idTypeDechet!: string;

  @ApiProperty()
  codeType!: string;

  @ApiProperty()
  libelle!: string;
}

export class AssignmentCaseDto {
  @ApiProperty()
  referenceDossier!: string;

  @ApiProperty()
  statutDossier!: string;

  @ApiProperty()
  priorite!: string;

  @ApiProperty({ type: 'string', nullable: true })
  latitude!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  longitude!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  precisionLocalisation!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  descriptionLocalisation!: string | null;
}

export class AssignmentContentDto {
  @ApiProperty({ format: 'uuid' })
  idContenuDossier!: string;

  @ApiProperty({ format: 'uuid' })
  idDossier!: string;

  @ApiProperty({ format: 'uuid' })
  idTypeDechet!: string;

  @ApiProperty({ enum: ['ACTIF', 'RETIRE'] })
  etatContenuDossier!: string;

  @ApiProperty({ enum: ['EN_ATTENTE', 'EN_COURS', 'TERMINE'] })
  etatPriseEnCharge!: string;

  @ApiProperty({ type: AssignmentContentTypeDto })
  typeDechet!: AssignmentContentTypeDto;

  @ApiProperty({ type: AssignmentCaseDto })
  dossier!: AssignmentCaseDto;
}

export class AssignmentBriefPhotoResponseDto {
  @ApiProperty({ format: 'uuid' })
  idPhotoSignalement!: string;

  @ApiProperty({ type: 'string', nullable: true })
  description!: string | null;

  @ApiProperty({ format: 'date-time' })
  dateAjout!: Date;

  @ApiProperty({ format: 'uri' })
  signedUrl!: string;

  @ApiProperty({ minimum: 1 })
  expiresInSeconds!: number;
}

export class AssignmentBriefReportContentResponseDto {
  @ApiProperty({ type: 'string', nullable: true })
  quantiteEstimee!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  volumeEstime!: string | null;

  @ApiProperty({ type: 'string', nullable: true })
  remarque!: string | null;

  @ApiProperty({ type: AssignmentContentTypeDto })
  typeDechet!: AssignmentContentTypeDto;
}

export class AssignmentBriefReportResponseDto {
  @ApiProperty({ format: 'uuid' })
  idSignalement!: string;

  @ApiProperty({ type: 'string', format: 'date-time', nullable: true })
  dateConstat!: Date | null;

  @ApiProperty({ type: 'string', format: 'date-time', nullable: true })
  dateSoumission!: Date | null;

  @ApiProperty({ type: 'string', nullable: true })
  description!: string | null;

  @ApiProperty({ type: [AssignmentBriefReportContentResponseDto] })
  contenus!: AssignmentBriefReportContentResponseDto[];

  @ApiProperty({ type: [AssignmentBriefPhotoResponseDto] })
  photos!: AssignmentBriefPhotoResponseDto[];
}

export class AssignmentBriefResponseDto {
  @ApiProperty({ format: 'uuid' })
  idAffectation!: string;

  @ApiProperty({
    type: 'object',
    properties: {
      referenceDossier: { type: 'string' },
      descriptionSynthese: { type: 'string' },
      priorite: { type: 'string' },
    },
  })
  dossier!: {
    referenceDossier: string;
    descriptionSynthese: string;
    priorite: string;
  };

  @ApiProperty({
    type: 'object',
    properties: {
      idTypeDechet: { type: 'string', format: 'uuid' },
      quantiteEstimee: { type: 'string', nullable: true },
      uniteQuantite: { type: 'string', nullable: true },
      volumeEstime: { type: 'string', nullable: true },
      remarque: { type: 'string', nullable: true },
      typeDechet: {
        type: 'object',
        properties: {
          idTypeDechet: { type: 'string', format: 'uuid' },
          codeType: { type: 'string' },
          libelle: { type: 'string' },
        },
      },
    },
  })
  contenuDossier!: {
    idTypeDechet: string;
    quantiteEstimee: string | null;
    uniteQuantite: string | null;
    volumeEstime: string | null;
    remarque: string | null;
    typeDechet: AssignmentContentTypeDto;
  };

  @ApiProperty({ type: [AssignmentBriefReportResponseDto] })
  signalements!: AssignmentBriefReportResponseDto[];
}

export class AssignmentResponseDto {
  @ApiProperty({ format: 'uuid' })
  idAffectation!: string;

  @ApiProperty({ format: 'uuid' })
  idContenuDossier!: string;

  @ApiProperty({ format: 'uuid' })
  idDossier!: string;

  @ApiProperty({ format: 'uuid' })
  idTypeDechet!: string;

  @ApiProperty({ format: 'uuid' })
  idEquipe!: string;

  @ApiProperty({ format: 'uuid' })
  idCompetenceEquipe!: string;

  @ApiProperty({ type: AssignmentTeamResponseDto })
  equipe!: AssignmentTeamResponseDto;

  @ApiProperty({ type: AssignmentCompetenceResponseDto })
  competence!: AssignmentCompetenceResponseDto;

  @ApiProperty({ type: AssignmentContentDto })
  contenuDossier!: AssignmentContentDto;

  @ApiProperty({ format: 'date-time' })
  dateHeureAffectation!: Date;

  @ApiProperty({ format: 'uuid' })
  idDecideur!: string;

  @ApiProperty()
  etatAffectation!: string;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  motif!: string | null;

  @ApiPropertyOptional({ type: 'string', nullable: true })
  observation!: string | null;

  @ApiProperty({ type: 'string', format: 'date-time', nullable: true })
  dateFinAffectation!: Date | null;

  @ApiProperty()
  decisionEquipe!: string;

  @ApiProperty({ format: 'uuid', nullable: true })
  reponduPar!: string | null;

  @ApiProperty({ type: 'string', format: 'date-time', nullable: true })
  dateReponseEquipe!: Date | null;

  @ApiProperty({ type: 'string', nullable: true })
  motifRefusEquipe!: string | null;
}

export class EligibleTeamResponseDto {
  @ApiProperty({ format: 'uuid' })
  idEquipe!: string;

  @ApiProperty()
  nomEquipe!: string;

  @ApiProperty()
  etatEquipe!: string;
}

export class AssignmentListResponseDto {
  @ApiProperty({ type: [AssignmentResponseDto] })
  items!: AssignmentResponseDto[];

  @ApiProperty({ minimum: 1 })
  page!: number;

  @ApiProperty({ minimum: 1, maximum: 100 })
  pageSize!: number;

  @ApiProperty({ minimum: 0 })
  total!: number;
}

export class PendingAssignmentContentDto {
  @ApiProperty({ format: 'uuid' })
  idContenuDossier!: string;

  @ApiProperty({ format: 'uuid' })
  idDossier!: string;

  @ApiProperty({ format: 'uuid' })
  idTypeDechet!: string;

  @ApiProperty({ enum: ['ACTIF', 'RETIRE'] })
  etatContenuDossier!: string;

  @ApiProperty({ enum: ['EN_ATTENTE', 'EN_COURS', 'TERMINE'] })
  etatPriseEnCharge!: string;

  @ApiProperty({
    type: 'object',
    properties: {
      idDossier: { type: 'string', format: 'uuid' },
      referenceDossier: { type: 'string' },
      statutDossier: { type: 'string' },
      priorite: { type: 'string' },
    },
  })
  dossier!: {
    idDossier: string;
    referenceDossier: string;
    statutDossier: string;
    priorite: string;
  };

  @ApiProperty({
    type: 'object',
    properties: {
      idTypeDechet: { type: 'string', format: 'uuid' },
      codeType: { type: 'string' },
      libelle: { type: 'string' },
    },
  })
  typeDechet!: { idTypeDechet: string; codeType: string; libelle: string };
}

export class PendingAssignmentContentListResponseDto {
  @ApiProperty({ type: [PendingAssignmentContentDto] })
  items!: PendingAssignmentContentDto[];

  @ApiProperty({ minimum: 1 })
  page!: number;

  @ApiProperty({ minimum: 1, maximum: 100 })
  pageSize!: number;

  @ApiProperty({ minimum: 0 })
  total!: number;
}
