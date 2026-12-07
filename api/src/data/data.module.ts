import { Global, Module } from '@nestjs/common';
import { DataStore } from './data-store.js';

// Global, so every feature module can inject DataStore without importing this module
@Global()
@Module({
  providers: [DataStore],
  exports: [DataStore],
})
export class DataModule {}
