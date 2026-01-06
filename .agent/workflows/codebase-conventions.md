---
description: Best practices and conventions followed in the univarse codebase
---

# Univarse NestJS Codebase Conventions

Reference this document when working on this codebase to maintain consistency.

## Project Structure

```
src/
├── app/                    # Root module, health checks, enums
├── common/                 # Shared infrastructure (reusable across modules)
│   ├── auth/              # JWT strategies, guards, auth service
│   ├── aws/               # S3, SES services
│   ├── config/            # Typed configuration (registerAs)
│   ├── database/          # Prisma DatabaseService
│   ├── doc/               # Swagger decorators (@DocResponse)
│   ├── file/              # File upload handling
│   ├── helper/            # Utility services
│   ├── logger/            # Pino logger setup
│   ├── message/           # i18n translation service
│   ├── request/           # Guards, decorators (@AuthUser), middleware
│   └── response/          # Interceptors, exception filters, DTOs
├── languages/             # Translation JSON files
├── migrations/            # Database seeders
├── modules/               # Feature modules (user, post)
└── workers/               # Bull queue processors
```

## Module Structure Pattern

Each feature module follows this structure:
```
modules/[feature]/
├── controllers/
│   ├── [feature].admin.controller.ts    # Admin-only routes
│   └── [feature].public.controller.ts   # Authenticated user routes
├── dtos/
│   ├── request/                         # Input validation
│   └── response/                        # Output serialization
├── interfaces/
│   └── [feature].service.interface.ts   # Service contract
├── services/
│   └── [feature].service.ts             # Business logic
└── [feature].module.ts                  # Module definition
```

## Configuration Pattern

Use `registerAs()` for typed, namespaced configuration:

```typescript
// src/common/config/app.config.ts
import { registerAs } from '@nestjs/config';

export default registerAs('app', (): Record<string, any> => ({
    env: process.env.APP_ENV ?? 'local',
    http: {
        host: process.env.HTTP_HOST ?? 'localhost',
        port: parseInt(process.env.HTTP_PORT) ?? 3000,
    },
}));
```

Access via: `configService.get('app.http.port')`

## DTO Patterns

### Request DTOs (Validation)
```typescript
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsOptional, IsString, MinLength, MaxLength } from 'class-validator';

export class UserUpdateDto {
    @ApiProperty({ example: 'user@example.com', required: false })
    @IsEmail()
    @IsOptional()
    @Transform(({ value }) => value?.toLowerCase().trim())
    email?: string;

    @ApiProperty({ example: 'John', required: false })
    @IsString()
    @IsOptional()
    @MinLength(2)
    @MaxLength(50)
    @Transform(({ value }) => value?.trim())
    firstName?: string;
}
```

### Response DTOs (Serialization)
```typescript
import { Expose } from 'class-transformer';

export class UserGetProfileResponseDto {
    @Expose()
    id: string;

    @Expose()
    email: string;

    @Expose()
    firstName: string;
}
```

## Controller Patterns

### API Documentation Decorators
```typescript
@ApiTags('public.user')
@Controller({ path: '/user', version: '1' })
export class UserPublicController {
    constructor(private readonly userService: UserService) {}

    @Get('profile')
    @ApiBearerAuth('accessToken')
    @ApiOperation({ summary: 'Get user profile' })
    @DocResponse({
        serialization: UserGetProfileResponseDto,
        httpStatus: HttpStatus.OK,
        messageKey: 'user.success.profile',
    })
    public async getProfile(
        @AuthUser() user: IAuthUser
    ): Promise<UserGetProfileResponseDto> {
        return this.userService.getProfile(user.userId);
    }
}
```

### Controller Separation
- `*.admin.controller.ts` - Admin-only endpoints (RBAC protected)
- `*.public.controller.ts` - Authenticated user endpoints

## Service Pattern

Always implement an interface for service contracts:

```typescript
// interfaces/user.service.interface.ts
export interface IUserService {
    updateUser(userId: string, data: UserUpdateDto): Promise<UserUpdateProfileResponseDto>;
    deleteUser(userId: string): Promise<ApiGenericResponseDto>;
    getProfile(userId: string): Promise<UserGetProfileResponseDto>;
}

// services/user.service.ts
@Injectable()
export class UserService implements IUserService {
    constructor(private readonly databaseService: DatabaseService) {}

    async getProfile(id: string): Promise<UserGetProfileResponseDto> {
        const user = await this.databaseService.user.findUnique({
            where: { id },
        });
        if (!user) {
            throw new HttpException('user.error.userNotFound', HttpStatus.NOT_FOUND);
        }
        return user;
    }
}
```

## Custom Decorators

### @AuthUser - Extract authenticated user
```typescript
// Usage: @AuthUser() user: IAuthUser
export const AuthUser = createParamDecorator(
    (_data: unknown, ctx: ExecutionContext) => {
        const request = ctx.switchToHttp().getRequest<IRequest>();
        return request.user;
    }
);
```

### @DocResponse - Swagger + serialization metadata
```typescript
// Combines Swagger docs, response serialization, and i18n message keys
@DocResponse({
    serialization: ResponseDto,
    httpStatus: HttpStatus.OK,
    messageKey: 'feature.success.action',
})
```

## Response Format

All API responses follow this structure:

```json
{
    "statusCode": 200,
    "message": "Translated message",
    "timestamp": "2026-01-06T20:00:00.000Z",
    "data": { ... }
}
```

Error responses:
```json
{
    "statusCode": 400,
    "message": "Validation failed",
    "timestamp": "2026-01-06T20:00:00.000Z",
    "error": ["Field must be a string"]  // Only in debug mode
}
```

## Database (Prisma)

### Schema Conventions
- Use `@map("snake_case")` for column names
- Use `@@map("table_name")` for table names
- Always include `createdAt`, `updatedAt`, `deletedAt` (soft delete)
- Use UUIDs for primary keys

```prisma
model User {
  id         String    @id @default(uuid())
  firstName  String?   @map("first_name")
  createdAt  DateTime  @default(now()) @map("created_at")
  updatedAt  DateTime  @updatedAt @map("updated_at")
  deletedAt  DateTime? @map("deleted_at")

  @@map("users")
}
```

### Soft Delete Pattern
```typescript
await this.databaseService.user.update({
    where: { id: userId },
    data: { deletedAt: new Date() },
});
```

## Error Handling

Use i18n keys for error messages:
```typescript
throw new HttpException('user.error.userNotFound', HttpStatus.NOT_FOUND);
```

## i18n Messages

Structure: `src/languages/{locale}/{module}.json`
```json
{
    "user": {
        "success": {
            "profile": "Profile retrieved successfully",
            "updated": "User updated successfully"
        },
        "error": {
            "userNotFound": "User not found"
        }
    }
}
```

## Testing

Test files mirror source structure:
```
test/
├── common/     # Tests for common/ module
├── modules/    # Tests for feature modules
├── mocks/      # Faker-based mock generators
└── workers/    # Tests for background processors
```

## Code Quality

- ESLint flat config (`eslint.config.mjs`)
- Prettier for formatting
- Husky pre-commit hooks
- Conventional commits (commitlint)
- Unused vars with `_` prefix ignored: `@typescript-eslint/no-unused-vars`
