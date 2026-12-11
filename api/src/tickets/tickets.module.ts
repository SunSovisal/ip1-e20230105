import { Module } from '@nestjs/common';
import { TicketPresenter } from './ticket-presenter.js';
import { TicketsController } from './tickets.controller.js';
import { TicketsService } from './tickets.service.js';

@Module({
  controllers: [TicketsController],
  providers: [TicketsService, TicketPresenter],
  // CommentsModule imports this module and reuses findVisible and the comment shape
  exports: [TicketsService, TicketPresenter],
})
export class TicketsModule {}
