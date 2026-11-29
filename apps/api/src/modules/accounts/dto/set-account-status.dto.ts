import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class SetAccountStatusDto {
  @ApiProperty({ enum: ['ACTIF', 'SUSPENDU'] })
  @IsIn(['ACTIF', 'SUSPENDU'])
  etatCompte!: 'ACTIF' | 'SUSPENDU';
}
