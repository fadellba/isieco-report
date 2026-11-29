import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { FUNCTIONAL_ROLE_CODES } from '@isieco/shared';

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

  @ApiProperty({ minLength: 12, maxLength: 128, description: 'Mot de passe initial robuste, remis au titulaire par un canal sûr.' })
  @IsString()
  @MinLength(12)
  @MaxLength(128)
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/u, {
    message: 'Le mot de passe initial doit inclure une minuscule, une majuscule, un chiffre et un caractère spécial.',
  })
  password!: string;

  @ApiProperty({ enum: [...FUNCTIONAL_ROLE_CODES], example: 'AGENT_TERRAIN' })
  @IsIn([...FUNCTIONAL_ROLE_CODES])
  codeRole!: (typeof FUNCTIONAL_ROLE_CODES)[number];
}
