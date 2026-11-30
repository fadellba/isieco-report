import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class SetTeamLeaderDto {
  @ApiProperty({ format: 'uuid', description: 'Membre actif de l’équipe à désigner comme chef.' })
  @IsUUID()
  idUtilisateur!: string;
}
