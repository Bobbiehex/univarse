import { faker } from '@faker-js/faker';
import { ApiProperty } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Length,
  ValidateIf,
} from 'class-validator';

import { UserLoginDto } from './auth.login.dto';

export class UserCreateDto extends UserLoginDto {
  @ApiProperty({
    example: Role.STUDENT,
    enum: Role,
    required: true,
  })
  @IsEnum(Role)
  @IsNotEmpty()
  public role: Role;

  @ApiProperty({
    example: faker.person.firstName(),
    required: false,
  })
  @IsString()
  @IsOptional()
  @Length(1, 50)
  public firstName?: string;

  @ApiProperty({
    example: faker.person.lastName(),
    required: false,
  })
  @IsString()
  @IsOptional()
  @Length(1, 50)
  public lastName?: string;

  // Override validation from UserLoginDto
  @ApiProperty({
    required: false,
    description: 'Required for non-students',
  })
  @ValidateIf((o) => o.role !== Role.STUDENT)
  @IsEmail()
  @IsNotEmpty()
  public email?: string;

  @ApiProperty({
    required: false,
    description: 'Required for students',
  })
  @ValidateIf((o) => o.role === Role.STUDENT)
  @IsString()
  @IsNotEmpty()
  public matricNumber?: string;
}
