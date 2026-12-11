import { ValidationPipe } from '@nestjs/common';

// One place for the pipe, so main.ts and the e2e tests validate the same way
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true, // drop fields that have no decorator...
    forbidNonWhitelisted: true, // ...or rather reject them with 400 (decision 1)
    transform: true, // the handler gets a real DTO instance, with query strings converted
  });
}
