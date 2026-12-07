import { OmitType, PartialType } from '@nestjs/mapped-types';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { TICKET_STATUSES, type TicketStatus } from '../../common/enums.js';
import { CreateTicketDto } from './create-ticket.dto.js';

// PATCH /tickets/:id body: every field optional. Content fields come from the create DTO;
// status and assigneeId are staff only
export class UpdateTicketDto extends PartialType(
  OmitType(CreateTicketDto, ['priority'] as const),
) {
  @IsOptional()
  @IsIn(TICKET_STATUSES, {
    message: 'status must be one of OPEN, IN_PROGRESS, RESOLVED, CLOSED',
  })
  status?: TicketStatus;

  // null unassigns, a number assigns, missing keeps the assignee
  @IsOptional()
  @IsInt()
  @Min(1)
  assigneeId?: number | null;
}
