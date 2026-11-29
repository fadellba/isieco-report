import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiForbiddenResponse,
} from '@nestjs/swagger';
import { FUNCTIONAL_ROLE_CODES } from '@isieco/shared';
import { Roles } from '../../auth/roles.decorator.js';
import { RolesGuard } from '../../auth/roles.guard.js';
import { SupabaseAuthGuard } from '../../auth/supabase-auth.guard.js';
import { ReverseGeocodeQueryDto } from './dto/reverse-geocode-query.dto.js';
import { LocationsService } from './locations.service.js';

@ApiTags('locations')
@ApiBearerAuth()
@UseGuards(SupabaseAuthGuard, RolesGuard)
@Roles(...FUNCTIONAL_ROLE_CODES)
@Controller('locations')
export class LocationsController {
  constructor(private readonly locations: LocationsService) {}

  @Get('reverse')
  @ApiOperation({
    summary: 'Résout une localité à partir de coordonnées GPS',
    description: 'Résolution ponctuelle et mise en cache. Les coordonnées brutes restent la référence ; le libellé est une estimation issue d’OpenStreetMap.',
  })
  @ApiOkResponse({ description: 'Localité estimée et attribution cartographique.' })
  @ApiUnauthorizedResponse({ description: 'Jeton Supabase absent ou invalide.' })
  @ApiForbiddenResponse({ description: 'Un compte métier actif avec un rôle fonctionnel est requis.' })
  reverse(@Query() query: ReverseGeocodeQueryDto) {
    return this.locations.reverse(query.latitude, query.longitude);
  }
}
