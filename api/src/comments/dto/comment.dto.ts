import { Transform } from 'class-transformer';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';
import {
  COMMENT_VISIBILITIES,
  type CommentVisibility,
} from '../../common/enums.js';
import { trim } from '../../common/transforms.js';

// PATCH /comments/:id: only the text changes. A comment never has a file.
export class UpdateCommentDto {
  @Transform(trim)
  @IsString()
  @Length(1, 2000)
  body: string;
}

// POST /tickets/:id/comments
export class CreateCommentDto extends UpdateCommentDto {
  // INTERNAL is for agents and admins (the service answers 403 to a requester)
  @IsOptional()
  @IsIn(COMMENT_VISIBILITIES, {
    message: 'visibility must be PUBLIC or INTERNAL',
  })
  visibility?: CommentVisibility;
}
