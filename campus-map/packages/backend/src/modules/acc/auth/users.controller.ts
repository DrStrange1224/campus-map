import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { z } from 'zod';
import {
  ROLES,
  type ChangePasswordRequest,
  type ChangeRoleRequest,
  type MeDto,
  type PublicProfileDto,
  type UpdateProfileInput,
  type UserBriefDto,
  type Viewer,
} from '@campus-map/shared';
import { CurrentViewer } from '../../../common/auth/current-viewer.decorator';
import { ZodValidationPipe } from '../../../common/http/zod-validation.pipe';
import { AuthService } from './auth.service';
import { changePasswordRequestSchema, updateProfileRequestSchema } from './auth.schemas';
import { UsersService } from '../users.service';

const userIdSchema = z.string().uuid();
const changeRoleSchema = z.object({ role: z.enum(ROLES) });

@Controller('users')
export class UsersController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(UsersService) private readonly users: UsersService,
  ) {}

  @Get('me')
  me(@CurrentViewer() viewer: Viewer): Promise<MeDto> {
    return this.users.me(viewer);
  }

  @Patch('me')
  updateMe(
    @CurrentViewer() viewer: Viewer,
    @Body(new ZodValidationPipe(updateProfileRequestSchema)) body: UpdateProfileInput,
  ): Promise<MeDto> {
    return this.users.updateMe(viewer, body);
  }

  @Post('me/password')
  @HttpCode(HttpStatus.NO_CONTENT)
  changePassword(
    @CurrentViewer() viewer: Viewer,
    @Body(new ZodValidationPipe(changePasswordRequestSchema)) body: ChangePasswordRequest,
  ): Promise<void> {
    return this.auth.changePassword(viewer, body);
  }

  @Get(':id')
  publicProfile(
    @Param('id', new ZodValidationPipe(userIdSchema)) id: string,
  ): Promise<PublicProfileDto> {
    return this.users.publicProfile(id);
  }

  @Patch(':id/role')
  changeRole(
    @CurrentViewer() viewer: Viewer,
    @Param('id', new ZodValidationPipe(userIdSchema)) id: string,
    @Body(new ZodValidationPipe(changeRoleSchema)) body: ChangeRoleRequest,
  ): Promise<UserBriefDto> {
    return this.users.changeRole(viewer, id, body.role);
  }
}
