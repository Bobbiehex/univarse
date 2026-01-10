import { getQueueToken } from '@nestjs/bull';
import { HttpException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { Role } from '@prisma/client';

import { APP_BULL_QUEUES } from 'src/app/enums/app.enum';
import { AuthService } from 'src/common/auth/services/auth.service';
import { DatabaseService } from 'src/common/database/services/database.service';
import { HelperEncryptionService } from 'src/common/helper/services/helper.encryption.service';

describe('AuthService', () => {
  let service: AuthService;

  const mockPrismaService = {
    user: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
  };

  const mockHelperEncryptionService = {
    match: jest.fn(),
    createHash: jest.fn(),
    createJwtTokens: jest.fn(),
  };

  const mockEmailQueue = {
    add: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: DatabaseService, useValue: mockPrismaService },
        {
          provide: HelperEncryptionService,
          useValue: mockHelperEncryptionService,
        },
        {
          provide: getQueueToken(APP_BULL_QUEUES.EMAIL),
          useValue: mockEmailQueue,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('login', () => {
    it('should throw an error if user is not found', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({
          email: 'test@example.com',
          password: 'password123',
        }),
      ).rejects.toThrow(HttpException);
    });

    it('should throw an error if password does not match', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: '123',
        password: 'hashed_password',
        role: Role.LECTURER,
      });
      mockHelperEncryptionService.match.mockResolvedValue(false);

      await expect(
        service.login({
          email: 'test@example.com',
          password: 'wrong_password',
        }),
      ).rejects.toThrow(HttpException);
    });

    it('should login STUDENT with matricNumber', async () => {
      const mockUser = {
        id: '123',
        password: 'hashed_password',
        role: Role.STUDENT,
        matricNumber: '123456',
      };
      const mockTokens = {
        accessToken: 'access_token',
        refreshToken: 'refresh_token',
      };

      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      mockHelperEncryptionService.match.mockResolvedValue(true);
      mockHelperEncryptionService.createJwtTokens.mockResolvedValue(mockTokens);

      const result = await service.login({
        matricNumber: '123456',
        password: 'password123',
      });

      expect(result).toEqual({ ...mockTokens, user: mockUser });
    });

    it('should login LECTURER with email', async () => {
      const mockUser = {
        id: '123',
        password: 'hashed_password',
        role: Role.LECTURER,
        email: 'lecturer@example.com',
      };
      const mockTokens = {
        accessToken: 'access_token',
        refreshToken: 'refresh_token',
      };

      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);
      mockHelperEncryptionService.match.mockResolvedValue(true);
      mockHelperEncryptionService.createJwtTokens.mockResolvedValue(mockTokens);

      const result = await service.login({
        email: 'lecturer@example.com',
        password: 'password123',
      });

      expect(result).toEqual({ ...mockTokens, user: mockUser });
    });

    it('should fail if STUDENT tries to login with email', async () => {
      const mockUser = {
        id: '123',
        password: 'hashed_password',
        role: Role.STUDENT,
        email: 'student@example.com',
      };

      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);

      await expect(
        service.login({
          email: 'student@example.com',
          password: 'password123',
        }),
      ).rejects.toThrow(HttpException);
    });

    it('should fail if LECTURER tries to login with matricNumber', async () => {
      // Technically if they don't have a matric number, findUniqueByMatric would return null or they shouldn't exist.
      // But if they somehow did, or we are testing the logic block:
      const mockUser = {
        id: '123',
        password: 'hashed_password',
        role: Role.LECTURER,
        matricNumber: '123456', // Assuming they could have one for some reason, or just mocking the return
      };

      mockPrismaService.user.findUnique.mockResolvedValue(mockUser);

      await expect(
        service.login({
          matricNumber: '123456',
          password: 'password123',
        }),
      ).rejects.toThrow(HttpException);
    });
  });

  describe('signup', () => {
    it('should throw an error if email already exists', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({ id: '123' });

      await expect(
        service.signup({
          email: 'existing@example.com',
          password: 'password123',
          role: Role.LECTURER,
        }),
      ).rejects.toThrow(HttpException);
    });

    it('should throw an error if matricNumber already exists', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({ id: '123' });

      await expect(
        service.signup({
          matricNumber: '123456',
          password: 'password123',
          role: Role.STUDENT,
        }),
      ).rejects.toThrow(HttpException);
    });

    it('should create a STUDENT user and return tokens', async () => {
      const newUser = {
        id: '123',
        matricNumber: '123456',
        userName: 'newstudent',
        role: Role.STUDENT,
      };
      const tokens = {
        accessToken: 'access_token',
        refreshToken: 'refresh_token',
      };

      mockPrismaService.user.findUnique.mockResolvedValue(null);
      mockHelperEncryptionService.createHash.mockResolvedValue(
        'hashed_password',
      );
      mockPrismaService.user.create.mockResolvedValue(newUser);
      mockHelperEncryptionService.createJwtTokens.mockResolvedValue(tokens);

      const result = await service.signup({
        matricNumber: '123456',
        password: 'password123',
        role: Role.STUDENT,
        firstName: 'Student',
      });

      expect(result).toEqual({ ...tokens, user: newUser });
      // Email queue should NOT be called if email is missing? Logic check.
      expect(mockEmailQueue.add).not.toHaveBeenCalled();
    });

    it('should create a LECTURER user and return tokens', async () => {
      const newUser = {
        id: '123',
        email: 'lect@example.com',
        userName: 'newlect',
        role: Role.LECTURER,
      };
      const tokens = {
        accessToken: 'access_token',
        refreshToken: 'refresh_token',
      };

      mockPrismaService.user.findUnique.mockResolvedValue(null);
      mockHelperEncryptionService.createHash.mockResolvedValue(
        'hashed_password',
      );
      mockPrismaService.user.create.mockResolvedValue(newUser);
      mockHelperEncryptionService.createJwtTokens.mockResolvedValue(tokens);

      const result = await service.signup({
        email: 'lect@example.com',
        password: 'password123',
        role: Role.LECTURER,
        firstName: 'Lecturer',
      });

      expect(result).toEqual({ ...tokens, user: newUser });
      expect(mockEmailQueue.add).toHaveBeenCalled();
    });
  });

  describe('refreshTokens', () => {
    it('should return new tokens when refreshTokens is called', async () => {
      const tokens = {
        accessToken: 'new_access_token',
        refreshToken: 'new_refresh_token',
      };

      mockHelperEncryptionService.createJwtTokens.mockResolvedValue(tokens);

      const result = await service.refreshTokens({
        userId: '123',
        role: Role.LECTURER,
      });

      expect(result).toEqual(tokens);
    });
  });
});
