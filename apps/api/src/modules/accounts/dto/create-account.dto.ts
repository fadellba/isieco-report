import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateAccountDto {
  @ApiProperty({ format: 'email' })
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ minLength: 2, maxLength: 100 })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  nom!: string;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  prenom?: string;

  @ApiPropertyOptional({ maxLength: 30 })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  telephone?: string;

  @ApiProperty({ enum: ['CITOYEN', 'AGENT_TERRAIN'], example: 'AGENT_TERRAIN' })
  @IsIn(['CITOYEN', 'AGENT_TERRAIN'])
  codeRole!: 'CITOYEN' | 'AGENT_TERRAIN';

  @ApiPropertyOptional({
    minLength: 12,
    maxLength: 128,
    description: 'Requis uniquement si AUTH_EMAIL_INVITATIONS_ENABLED=false sur un staging isolé.',
  })
  @IsOptional()
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  motDePasseInitial?: string;
}
