import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import {
  COMMENT_LIMITS,
  PAGINATION,
  type CommentDto,
  type CreateCommentRequest,
  type Page,
  type Viewer,
} from '@campus-map/shared';
import { CurrentViewer } from '../../../common/auth/current-viewer.decorator';
import { ZodValidationPipe } from '../../../common/http/zod-validation.pipe';
import { CommentsService } from './comments.service';

const idSchema = z.string().uuid();

const paginationSchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(PAGINATION.minLimit)
    .max(PAGINATION.maxLimit)
    .default(PAGINATION.defaultLimit),
  cursor: z.string().min(1).max(1024).optional(),
});

const createCommentSchema = z.object({
  text: z
    .string()
    .min(COMMENT_LIMITS.textMinLength)
    .max(COMMENT_LIMITS.textMaxLength),
  parent_id: z.string().uuid().optional(),
});

@Controller()
export class CommentsController {
  constructor(@Inject(CommentsService) private readonly comments: CommentsService) {}

  @Get('markers/:id/comments')
  list(
    @Param('id', new ZodValidationPipe(idSchema)) id: string,
    @Query(new ZodValidationPipe(paginationSchema)) query: z.infer<typeof paginationSchema>,
    @CurrentViewer() viewer: Viewer,
  ): Promise<Page<CommentDto>> {
    return this.comments.list(id, query, viewer);
  }

  @Post('markers/:id/comments')
  create(
    @Param('id', new ZodValidationPipe(idSchema)) id: string,
    @Body(new ZodValidationPipe(createCommentSchema)) body: CreateCommentRequest,
    @CurrentViewer() viewer: Viewer,
  ): Promise<CommentDto> {
    return this.comments.create(id, body, viewer);
  }

  @Get('comments/:id')
  get(
    @Param('id', new ZodValidationPipe(idSchema)) id: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<CommentDto> {
    return this.comments.get(id, viewer);
  }

  @Get('comments/:id/replies')
  replies(
    @Param('id', new ZodValidationPipe(idSchema)) id: string,
    @Query(new ZodValidationPipe(paginationSchema)) query: z.infer<typeof paginationSchema>,
    @CurrentViewer() viewer: Viewer,
  ): Promise<Page<CommentDto>> {
    return this.comments.replies(id, query, viewer);
  }

  @Delete('comments/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('id', new ZodValidationPipe(idSchema)) id: string,
    @CurrentViewer() viewer: Viewer,
  ): Promise<void> {
    return this.comments.remove(id, viewer);
  }
}
