import { faker } from '@faker-js/faker';
import { InjectQueue } from '@nestjs/bull';
import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Role } from '@prisma/client';
import { Queue } from 'bull';

import { APP_BULL_QUEUES } from 'src/app/enums/app.enum';
import { AWS_SES_EMAIL_TEMPLATES } from 'src/common/aws/enums/aws.ses.enum';
import { DatabaseService } from 'src/common/database/services/database.service';
import {
  ISendEmailBasePayload,
  IWelcomeEmailDataPaylaod,
} from 'src/common/helper/interfaces/email.interface';

import { HelperEncryptionService } from '../../helper/services/helper.encryption.service';
import { IAuthUser } from '../../request/interfaces/request.interface';
import { UserLoginDto } from '../dtos/request/auth.login.dto';
import { UserCreateDto } from '../dtos/request/auth.signup.dto';
import {
  AuthRefreshResponseDto,
  AuthResponseDto,
} from '../dtos/response/auth.response.dto';
import { IAuthService } from '../interfaces/auth.service.interface';

@Injectable()
export class AuthService implements IAuthService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly helperEncryptionService: HelperEncryptionService,
    @InjectQueue(APP_BULL_QUEUES.EMAIL)
    private emailQueue: Queue,
  ) {}

  public async login(data: UserLoginDto): Promise<AuthResponseDto> {
    try {
      const { email, matricNumber, password } = data;

      let user;
      if (matricNumber) {
        user = await this.databaseService.user.findUnique({
          where: { matricNumber },
        });
      } else if (email) {
        user = await this.databaseService.user.findUnique({
          where: { email },
        });
      } else {
        throw new HttpException(
          'auth.error.missingCredentials',
          HttpStatus.BAD_REQUEST,
        );
      }

      if (!user) {
        throw new HttpException(
          'user.error.userNotFound',
          HttpStatus.NOT_FOUND,
        );
      }

      if (user.role === Role.STUDENT && !matricNumber) {
        throw new HttpException(
          'auth.error.studentMustUseMatricNumber',
          HttpStatus.FORBIDDEN,
        );
      }

      if (user.role !== Role.STUDENT && !email) {
        throw new HttpException(
          'auth.error.mustUseEmail',
          HttpStatus.FORBIDDEN,
        );
      }

      const passwordMatched = await this.helperEncryptionService.match(
        user.password,
        password,
      );

      if (!passwordMatched) {
        throw new HttpException(
          'auth.error.invalidPassword',
          HttpStatus.BAD_REQUEST,
        );
      }

      const tokens = await this.helperEncryptionService.createJwtTokens({
        role: user.role,
        userId: user.id,
      });

      return {
        ...tokens,
        user,
      };
    } catch (error) {
      throw error;
    }
  }

  public async signup(data: UserCreateDto): Promise<AuthResponseDto> {
    try {
      const { email, firstName, lastName, password, role, matricNumber } = data;

      if (email) {
        const existingUser = await this.databaseService.user.findUnique({
          where: { email },
        });

        if (existingUser) {
          throw new HttpException('user.error.userExists', HttpStatus.CONFLICT);
        }
      }

      if (matricNumber) {
        const existingUser = await this.databaseService.user.findUnique({
          where: { matricNumber },
        });

        if (existingUser) {
          throw new HttpException(
            'user.error.matricNumberExists',
            HttpStatus.CONFLICT,
          );
        }
      }

      const hashed = await this.helperEncryptionService.createHash(password);

      const createdUser = await this.databaseService.user.create({
        data: {
          email,
          matricNumber,
          password: hashed,
          firstName: firstName?.trim(),
          lastName: lastName?.trim(),
          role: role,
          userName: faker.internet.username(),
        },
      });

      const tokens = await this.helperEncryptionService.createJwtTokens({
        role: createdUser.role,
        userId: createdUser.id,
      });

      if (email) {
        this.emailQueue.add(
          AWS_SES_EMAIL_TEMPLATES.WELCOME_EMAIL,
          {
            data: {
              userName: createdUser.userName,
            },
            toEmails: [email],
          } as ISendEmailBasePayload<IWelcomeEmailDataPaylaod>,
          { delay: 15000 },
        );
      }

      return {
        ...tokens,
        user: createdUser,
      };
    } catch (error) {
      throw error;
    }
  }

  public async refreshTokens(
    payload: IAuthUser,
  ): Promise<AuthRefreshResponseDto> {
    return this.helperEncryptionService.createJwtTokens({
      userId: payload.userId,
      role: payload.role,
    });
  }
}
