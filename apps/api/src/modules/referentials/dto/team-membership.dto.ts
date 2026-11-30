import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsIn, IsUUID } from 'class-validator';

export class CreateTeamMembershipDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  idUtilisateur!: string;

  @ApiProperty({ format: 'date-time' })
  @IsDateString()
  dateDebut!: string;

  @ApiProperty({ enum: ['MEMBRE'], default: 'MEMBRE' })
  @IsIn(['MEMBRE'])
  fonction: 'MEMBRE' = 'MEMBRE';
}

export class EndTeamMembershipDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  idUtilisateur!: string;

  @ApiProperty({ format: 'date-time' })
  @IsDateString()
  dateDebut!: string;

  @ApiProperty({ format: 'date-time' })
  @IsDateString()
  dateFin!: string;
}
