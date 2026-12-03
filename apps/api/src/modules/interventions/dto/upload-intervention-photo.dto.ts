import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class UploadInterventionPhotoDto {
  @ApiProperty({ enum: ['AVANT_INTERVENTION', 'APRES_INTERVENTION'], example: 'AVANT_INTERVENTION' })
  @IsString()
  @IsIn(['AVANT_INTERVENTION', 'APRES_INTERVENTION'])
  contextePhoto!: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}
