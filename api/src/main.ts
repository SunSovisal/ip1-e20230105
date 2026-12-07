import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { createValidationPipe } from './common/validation.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  // the Vue dev server runs on another port, so the browser needs CORS
  app.enableCors({
    origin: config.get<string>('CORS_ORIGIN', 'http://localhost:5173'),
  });
  app.useGlobalPipes(createValidationPipe());

  // values from .env are strings: convert before use
  await app.listen(Number(config.get('PORT', 3000)));
}
await bootstrap();
