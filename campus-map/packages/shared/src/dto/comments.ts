import type { Timestamp, Uuid } from '../base';
import type { ContentStatus } from '../enums';
import type { UserBriefDto } from './users';

export interface CommentDto {
  id: Uuid;
  marker_id: Uuid;
  parent_id: Uuid | null;
  author: UserBriefDto;
  text: string;
  status: ContentStatus;
  mentions: UserBriefDto[];
  replies_count: number;
  created_at: Timestamp;
}

/** Тело POST /markers/{id}/comments. */
export interface CreateCommentRequest {
  text: string;
  parent_id?: Uuid;
}
