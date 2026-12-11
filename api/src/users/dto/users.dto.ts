import { Transform } from 'class-transformer';
import { IsIn, IsOptional } from 'class-validator';
import { ROLES, type Role } from '../../common/enums.js';

// GET /users?role=AGENT&role=ADMIN. One ?role= arrives as a string, two as an array:
// the transform always makes it an array.
export class ListUsersQuery {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    Array.isArray(value) ? value : [value],
  )
  @IsIn(ROLES, {
    each: true,
    message: 'role must be REQUESTER, AGENT or ADMIN',
  })
  role?: Role[];
}

// PATCH /users/:id/role. ADMIN is not offered: admins come only from the seed (decision 12).
export class ChangeRoleDto {
  @IsIn(['REQUESTER', 'AGENT'], { message: 'role must be REQUESTER or AGENT' })
  role: 'REQUESTER' | 'AGENT';
}
