import { Module } from '@nestjs/common';
import { TicketPresenter } from './ticket-presenter.js';
import { TicketsController } from './tickets.controller.js';
import { TicketsService } from './tickets.service.js';

@Module({
  controllers: [TicketsController],
  providers: [TicketsService, TicketPresenter],
})
export class TicketsModule {}
