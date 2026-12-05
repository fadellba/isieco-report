import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { User } from '@supabase/supabase-js';
import { FileInterceptor } from '@nestjs/platform-express';
import { MAX_IMAGE_SIZE_BYTES } from '../../infrastructure/storage/media-file.js';
import { InterventionPhotoUploadResponseDto, SignedMediaUrlResponseDto } from '../../infrastructure/storage/dto/media-response.dto.js';
import { ApiRateLimit } from '../../common/rate-limit/rate-limit.decorator.js';
import { ApiRateLimitGuard } from '../../common/rate-limit/api-rate-limit.guard.js';
import { CurrentAuthUser } from '../../auth/current-auth-user.decorator.js';
import { Roles } from '../../auth/roles.decorator.js';
import { RolesGuard } from '../../auth/roles.guard.js';
import { SupabaseAuthGuard } from '../../auth/supabase-auth.guard.js';
import { AgentTeamResponseDto, InterventionResponseDto } from './dto/intervention-response.dto.js';
import { SubmitInterventionDto } from './dto/submit-intervention.dto.js';
import { UploadInterventionPhotoDto } from './dto/upload-intervention-photo.dto.js';
import { InterventionsService } from './interventions.service.js';

@ApiTags('interventions')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard, ApiRateLimitGuard, RolesGuard)
@ApiRateLimit({ limit: 60, windowMs: 60_000 })
@Roles('AGENT_TERRAIN')
@Controller('interventions')
export class InterventionsController {
  constructor(private readonly interventions: InterventionsService) {}

  @Get('my-teams')
  @ApiOperation({
    summary: 'Liste les équipes actives auxquelles appartient l’agent connecté',
    description: 'Ne retourne que les appartenances courantes du compte métier actif. Aucun identifiant d’équipe transmis par le client n’est utilisé pour établir cette liste.',
  })
  @ApiOkResponse({ type: [AgentTeamResponseDto] })
  @ApiUnauthorizedResponse({ description: 'Jeton Supabase absent ou invalide.' })
  @ApiForbiddenResponse({ description: 'Un compte métier actif est requis.' })
  listMyTeams(@CurrentAuthUser() user: User) {
    return this.interventions.listMyTeams(user.id);
  }

  @Get('team/:idEquipe')
  @ApiOperation({ summary: 'Consulte les interventions des affectations actives de son équipe' })
  @ApiParam({ name: 'idEquipe', format: 'uuid' })
  @ApiOkResponse({ type: [InterventionResponseDto] })
  @ApiUnauthorizedResponse({ description: 'Jeton Supabase absent ou invalide.' })
  @ApiForbiddenResponse({ description: 'Une appartenance active à l’équipe est requise.' })
  @ApiNotFoundResponse({ description: 'Équipe introuvable.' })
  listTeam(
    @Param('idEquipe', ParseUUIDPipe) idEquipe: string,
    @CurrentAuthUser() user: User,
  ) {
    return this.interventions.listTeamInterventions(idEquipe, user.id);
  }

  @Post('assignments/:idAffectation/start')
  @ApiOperation({
    summary: 'Démarre une intervention sur une affectation acceptée',
    description: 'L’agent doit appartenir à l’équipe affectée. Une nouvelle intervention n’est autorisée qu’après une décision de reprise du vérificateur.',
  })
  @ApiParam({ name: 'idAffectation', format: 'uuid' })
  @ApiCreatedResponse({ type: InterventionResponseDto })
  @ApiConflictResponse({ description: 'Affectation non acceptée, contenu inactif, intervention déjà ouverte ou reprise non autorisée.' })
  @ApiNotFoundResponse({ description: 'Affectation introuvable.' })
  @ApiForbiddenResponse({ description: 'Rôle AGENT_TERRAIN et appartenance active à l’équipe requis.' })
  start(
    @Param('idAffectation', ParseUUIDPipe) idAffectation: string,
    @CurrentAuthUser() user: User,
  ) {
    return this.interventions.startIntervention(idAffectation, user.id);
  }

  @Post(':idIntervention/photos')
  @ApiRateLimit({ limit: 5, windowMs: 60_000 })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_SIZE_BYTES, files: 1 } }))
  @ApiOperation({
    summary: 'Ajoute une preuve photo à une intervention en cours',
    description: 'Seul l’agent ayant démarré l’intervention peut joindre une photo, avant la soumission du compte rendu.',
  })
  @ApiParam({ name: 'idIntervention', format: 'uuid' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        contextePhoto: { type: 'string', enum: ['APRES_INTERVENTION'] },
        description: { type: 'string', maxLength: 500 },
      },
      required: ['file', 'contextePhoto'],
    },
  })
  @ApiCreatedResponse({ type: InterventionPhotoUploadResponseDto })
  @ApiBadRequestResponse({ description: 'Fichier ou contexte invalide.' })
  @ApiConflictResponse({ description: 'L’intervention ou la mission n’est plus ouverte.' })
  @ApiNotFoundResponse({ description: 'Intervention introuvable.' })
  @ApiForbiddenResponse({ description: 'Seul l’agent auteur et membre actif de l’équipe peut joindre une photo.' })
  addPhoto(
    @Param('idIntervention', ParseUUIDPipe) idIntervention: string,
    @Body() dto: UploadInterventionPhotoDto,
    @UploadedFile() file: unknown,
    @CurrentAuthUser() user: User,
  ) {
    return this.interventions.addPhoto(idIntervention, dto, file, user.id);
  }

  @Get(':idIntervention/photos/:photoId/url')
  @ApiOperation({
    summary: 'Obtient une URL temporaire pour consulter une preuve photo de son équipe',
    description: 'Une appartenance active à l’équipe de l’intervention est vérifiée avant de créer une URL signée valable 60 secondes.',
  })
  @ApiParam({ name: 'idIntervention', format: 'uuid' })
  @ApiParam({ name: 'photoId', format: 'uuid' })
  @ApiOkResponse({ type: SignedMediaUrlResponseDto })
  @ApiNotFoundResponse({ description: 'Preuve photo introuvable.' })
  @ApiForbiddenResponse({ description: 'Une appartenance active à l’équipe est requise.' })
  createPhotoUrl(
    @Param('idIntervention', ParseUUIDPipe) idIntervention: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
    @CurrentAuthUser() user: User,
  ) {
    return this.interventions.createPhotoUrl(idIntervention, photoId, user.id);
  }

  @Post(':idIntervention/submit')
  @ApiOperation({
    summary: 'Soumet le compte rendu et le résultat d’une intervention',
    description: 'Pour un résultat TERMINEE ou PARTIELLE, au moins une photo APRES_INTERVENTION est obligatoire. L’agent terrain ne transmet pas de photo avant intervention : les photos initiales proviennent du signalement citoyen. Un résultat IMPOSSIBLE exige un motif d’exception. Seul l’agent qui a démarré l’intervention peut soumettre son compte rendu.',
  })
  @ApiParam({ name: 'idIntervention', format: 'uuid' })
  @ApiOkResponse({ type: InterventionResponseDto })
  @ApiBadRequestResponse({ description: 'Compte rendu ou motif d’exception invalide.' })
  @ApiConflictResponse({ description: 'Intervention ou affectation non ouverte, ou preuves photo requises absentes.' })
  @ApiNotFoundResponse({ description: 'Intervention introuvable.' })
  @ApiForbiddenResponse({ description: 'Rôle AGENT_TERRAIN, auteur initial et appartenance active à l’équipe requis.' })
  submit(
    @Param('idIntervention', ParseUUIDPipe) idIntervention: string,
    @Body() dto: SubmitInterventionDto,
    @CurrentAuthUser() user: User,
  ) {
    return this.interventions.submitIntervention(idIntervention, dto, user.id);
  }
}
