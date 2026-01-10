import { faker } from '@faker-js/faker';
import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  ValidateIf,
} from 'class-validator';

export class UserLoginDto {
  @ApiProperty({
    example: faker.internet.email(),
    required: false,
    description: 'Required if not logging in as a student',
  })
  @ValidateIf((o) => !o.matricNumber)
  @IsEmail()
  @IsNotEmpty()
  public email?: string;

  @ApiProperty({
    example: '12345678',
    required: false,
    description: 'Required if logging in as a student',
  })
  @ValidateIf((o) => !o.email)
  @IsString()
  @IsNotEmpty()
  public matricNumber?: string;

  @ApiProperty({
    example: `${faker.string.alphanumeric(5).toLowerCase()}${faker.string
      .alphanumeric(5)
      .toUpperCase()}@@!${faker.number.int(1000)}`,
    required: true,
  })
  @IsString()
  @IsNotEmpty()
  @Matches(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/,
  )
  public password: string;
}
