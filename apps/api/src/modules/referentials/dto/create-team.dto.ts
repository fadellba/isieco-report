import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateTeamDto {
  @ApiProperty({ format: 'uuid', description: 'Compte actif AGENT_TERRAIN désigné comme chef de cette équipe.' })
  @IsUUID()
  idChefEquipe!: string;

  @ApiProperty({ maxLength: 150 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nomEquipe!: string;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ default: 'ACTIVE' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  etatEquipe = 'ACTIVE';
}
