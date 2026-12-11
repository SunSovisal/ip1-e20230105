import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Min,
} from 'class-validator';
import { trim } from './transforms.js';

// Categories and tags are two trees with the same fields, the same bodies and the same answers.

export interface TreeNode {
  id: number;
  name: string;
  parentId: number | null; // null = a root node
  active: boolean;
}

// what GET /categories and GET /tags return for every node
export const treeSelect = {
  id: true,
  name: true,
  parentId: true,
  active: true,
} as const;

// POST /categories and POST /tags
export class CreateNodeDto {
  @Transform(trim)
  @IsString()
  @Length(2, 60)
  name: string;

  // set only here: a node cannot be moved later (decision 8)
  @IsOptional()
  @IsInt()
  @Min(1)
  parentId?: number | null;
}

// PATCH /categories/:id and PATCH /tags/:id: rename, deactivate or both. No parentId:
// forbidNonWhitelisted answers 400 "property parentId should not exist".
export class UpdateNodeDto {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 60)
  name?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

// "child category" / "child categories", "ticket" / "tickets"
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}
