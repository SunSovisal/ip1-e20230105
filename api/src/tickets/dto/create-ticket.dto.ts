import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Min,
  MinLength,
} from 'class-validator';
import { trim, trimOrNull } from '../../common/transforms.js';
import { TICKET_PRIORITIES, type TicketPriority } from '../../common/enums.js';

// POST /tickets body
export class CreateTicketDto {
  @Transform(trim)
  @IsString()
  @Length(3, 120)
  title: string;

  @Transform(trim)
  @IsString()
  @MinLength(10)
  description: string;

  @IsIn(TICKET_PRIORITIES, {
    message: 'priority must be one of LOW, MEDIUM, HIGH',
  })
  priority: TicketPriority;

  // must be an active category: checked in the service, which can see the tree
  @IsInt()
  @Min(1)
  categoryId: number;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsInt({ each: true })
  @Min(1, { each: true })
  tagIds?: number[];

  // "" or missing → null (no place given)
  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @Length(2, 80)
  area?: string | null;
}
